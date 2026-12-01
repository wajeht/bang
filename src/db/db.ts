import path from 'node:path';
import type { Knex } from 'knex';
import { knexConfig } from './knexfile.js';
import { reuseSqliteStatements } from './reuse-sqlite-statements.js';
import type { Libs } from '../libs.js';
import type { Config, Logger } from '../type.js';

const REGEX_SCOPED_PREFIX =
    /^owner:"(\uE000n?[0-9]+)" AND -owner:\(("[A-Za-z0-9]{2,64}"\*(?: AND "[A-Za-z0-9]{2,64}"\*){0,3})\)$/;

const SEARCH_FIELDS = {
    bookmarks: [
        ['title', 'title'],
        ['url', 'url'],
    ],
    bangs: [
        ['name', 'name'],
        ['trigger', 'trigger_text'],
        ['url', 'url'],
    ],
    notes: [
        ['title', 'title'],
        ['content', 'body'],
    ],
    reminders: [
        ['title', 'title'],
        ['content', 'body'],
        ['frequency', 'frequency'],
    ],
};

export interface PaginationOptions {
    perPage?: number;
    currentPage?: number;
    isLengthAware?: boolean;
    countTotal?: () => Promise<number>;
}

export interface PaginationResult<T = unknown> {
    data: T[];
    pagination: {
        perPage: number;
        currentPage: number;
        from: number;
        to: number;
        total?: number;
        lastPage?: number;
        hasNext?: boolean;
        hasPrev?: boolean;
    };
}

let _db: Knex | null = null;

async function paginateQuery<T extends {}>(
    query: Knex.QueryBuilder<T, T[]>,
    { perPage = 10, currentPage = 1, isLengthAware = false, countTotal }: PaginationOptions = {},
) {
    perPage = Math.max(1, Math.floor(perPage));
    currentPage = Math.max(1, Math.floor(currentPage));

    const offset = (currentPage - 1) * perPage;

    const data = await query.clone().offset(offset).limit(perPage);

    const pagination: PaginationResult['pagination'] = {
        perPage,
        currentPage,
        from: offset + 1,
        to: offset + data.length,
        hasNext: data.length === perPage,
        hasPrev: currentPage > 1,
    };

    if (isLengthAware) {
        let total = offset + data.length;

        // Only a full page or an empty page past the first leaves the total unknown.
        if (data.length === perPage || (offset > 0 && data.length === 0)) {
            if (countTotal) {
                total = await countTotal();
            } else {
                const countResult = await query
                    .clone()
                    .clearSelect()
                    .clearOrder()
                    .count('* as total')
                    .first();

                total = +(countResult?.total ?? 0);
            }
        }

        pagination.total = total;
        pagination.lastPage = Math.ceil(total / perPage);
        pagination.hasNext = currentPage < pagination.lastPage;
    }

    return { data, pagination };
}

function _createKnexInstance(libs: Libs): Knex {
    if (_db) {
        return _db;
    }

    _db = libs.knex(knexConfig);
    reuseSqliteStatements(_db.client);

    return _db;
}

export function createDatabase(ctx: { config: Config; logger: Logger; libs: Libs }) {
    const db: Knex = _createKnexInstance(ctx.libs);
    const logger = ctx.logger.tag('service', 'db');

    async function optimizeDatabase() {
        try {
            if (ctx.config.app.env === 'production') {
                // Check all tables on startup, including those this connection has yet to query.
                await db.raw('PRAGMA optimize=0x10002');
            } else {
                await db.raw('ANALYZE');
                await db.raw('PRAGMA optimize');
                await db.raw('VACUUM');
            }

            logger.info('Database optimization completed');
        } catch (error) {
            logger.error('Error optimizing database', { error });
        }
    }

    async function inittializeDatabase() {
        try {
            await checkDatabaseHealth();
            await runProductionMigration();
            await optimizeDatabase();

            const sizes = [];

            for (const table of Object.keys(SEARCH_FIELDS)) {
                sizes.push(refreshCollectionSize(table, false));
            }

            await Promise.all(sizes);
            logger.info('Database migrations completed successfully');
        } catch (error) {
            logger.error('Error while initializing database', { error });
        }
    }

    async function checkDatabaseHealth() {
        try {
            const [walMode] = await db.raw('PRAGMA journal_mode');
            const [cacheSize] = await db.raw('PRAGMA cache_size');
            const [busyTimeout] = await db.raw('PRAGMA busy_timeout');
            const [threads] = await db.raw('PRAGMA threads');
            const [mmapSize] = await db.raw('PRAGMA mmap_size');
            const [syncMode] = await db.raw('PRAGMA synchronous');

            const healthInfo = {
                journalMode: walMode.journal_mode || walMode,
                cacheSize: cacheSize.cache_size || cacheSize,
                busyTimeout: busyTimeout.timeout || busyTimeout,
                threads: threads.threads || threads,
                mmapSize: `${Math.round((mmapSize.mmap_size || mmapSize) / 1024 / 1024)}MB`,
                synchronous:
                    (syncMode.synchronous || syncMode) === 1
                        ? 'NORMAL'
                        : (syncMode.synchronous || syncMode) === 0
                          ? 'OFF'
                          : 'FULL',
            };

            logger.table(healthInfo);

            return true;
        } catch (error) {
            logger.error('Database health check failed', { error });

            return false;
        }
    }

    async function runProductionMigration(force: boolean = false) {
        try {
            if (ctx.config.app.env !== 'production' && force !== true) {
                logger.info('cannot run auto database migration on non production');

                return;
            }

            const dbConfig = {
                directory: path.resolve(
                    path.join(process.cwd(), 'dist', 'src', 'db', 'migrations'),
                ),
            };

            if (ctx.config.app.env !== 'production') {
                dbConfig.directory = path.resolve(
                    path.join(process.cwd(), 'src', 'db', 'migrations'),
                );
            }

            const version = await db.migrate.currentVersion();
            logger.info('Current database version', { version });

            logger.info('Checking for database upgrades');
            logger.info('Looking for migrations', { directory: dbConfig.directory });

            const [batchNo, migrations] = await db.migrate.latest(dbConfig);

            if (migrations.length === 0) {
                logger.info('Database upgrade not required');

                return;
            }

            for (const migration of migrations) {
                logger.info('Running migration file', { migration });
            }

            const migrationList = migrations
                .map((migration: string) => migration.split('_')[1]?.split('.')[0] ?? '')
                .join(', ');

            logger.info('Database upgrades completed', { schema: migrationList });
            logger.info('Migrations completed', { batchNo, count: migrations.length });
        } catch (error) {
            logger.error('Error running migrations', { error });
            throw error;
        }
    }

    async function countVisibleRows(table: 'bookmarks' | 'notes', userId: number) {
        // Count the two disjoint index ranges without deduplicating their row IDs.
        const [row] = await db.raw<Array<{ total: number }>>(
            `SELECT (SELECT COUNT(*) FROM ?? WHERE user_id = ? AND hidden = 0)
                  + (SELECT COUNT(*) FROM ?? WHERE user_id = ? AND hidden IS NULL) AS total`,
            [table, userId, table, userId],
        );

        return row?.total ?? 0;
    }

    const collectionSizes = new Map<string, { checkedAt: number; large: boolean }>();

    async function refreshCollectionSize(table: string, large: boolean) {
        collectionSizes.set(table, { checkedAt: Date.now(), large });

        try {
            const [row] = await db.raw<Array<{ maximum: number | null }>>(
                'select max(id) as maximum from ??',
                [table],
            );

            collectionSizes.set(table, {
                checkedAt: Date.now(),
                large: (row?.maximum ?? 0) >= 8192,
            });
        } catch (error) {
            logger.debug('Failed to sample search collection size', { table, error });
        }
    }

    function hasLargeIndex(table: keyof typeof SEARCH_FIELDS) {
        const previous = collectionSizes.get(table);
        const large = previous?.large ?? false;

        if (!previous || Date.now() - previous.checkedAt >= 60_000) {
            // The estimate only chooses a search plan and can lag behind inserts or deletes.
            void refreshCollectionSize(table, large);
        }

        return large;
    }

    function findIndexedIds(table: keyof typeof SEARCH_FIELDS, userId: number, match: string) {
        const index = `${table}_fts`;
        const prefix = REGEX_SCOPED_PREFIX.exec(match);
        const owner = prefix?.[1];
        const terms = prefix?.[2]?.slice(1, -2).split('"* AND "');

        if (owner && terms?.some((term) => term.length >= 4) && hasLargeIndex(table)) {
            const fields = SEARCH_FIELDS[table];
            const lengths: string[] = [];
            const document: string[] = [];

            for (const [source, indexed] of fields) {
                lengths.push(`COALESCE(octet_length(doc.${source}), 0)`);
                document.push(`COALESCE(f.${indexed}, '')`);
            }

            const tokens = `SELECT 1 FROM temp.search_tokens WHERE input = ${document.join(" || ' ' || ")}`;
            const compound = terms.length > 1;

            const matches = compound
                ? `NOT EXISTS (
    SELECT 1 FROM json_each(:prefix) AS word
    WHERE NOT EXISTS (${tokens} AND token GLOB word.value)
)`
                : `EXISTS (${tokens} AND token GLOB :prefix)`;

            const globs: string[] = [];
            const shorter: string[] = [];

            for (const term of terms) {
                const lower = term.toLowerCase();
                globs.push(`${lower}*`);
                shorter.push(`"${lower.slice(0, 3)}"*`);
            }

            const glob = compound ? JSON.stringify(globs) : (globs[0] ?? '');
            const shortlist = `owner:"${owner}" AND -owner:(${shorter.join(' AND ')})`;

            // Keep the small collection on the outside of each primary-key join.
            return db.select('rowid').from(
                db.raw(
                    `
(WITH owned(id) AS MATERIALIZED (
    SELECT candidate.rowid
    FROM (SELECT 1 FROM :table: WHERE user_id = :userId LIMIT 1)
    CROSS JOIN :index: AS candidate
    WHERE :index: MATCH :shortlist LIMIT 513
), scope(row_count, total_bytes) AS MATERIALIZED (
    SELECT count(*), sum(${lengths.join(' + ')})
    FROM owned CROSS JOIN :table: AS doc USING (id)
)
SELECT owned.id AS rowid FROM scope CROSS JOIN owned
CROSS JOIN :index: AS f ON f.rowid = owned.id
WHERE scope.row_count BETWEEN 1 AND 512 AND scope.total_bytes <= 65536
    AND f.owner = :owner AND ${matches}
UNION ALL
SELECT f.rowid FROM scope CROSS JOIN :index: AS f
WHERE scope.row_count > 0 AND (scope.row_count > 512 OR scope.total_bytes > 65536)
    AND :index: MATCH :match)
                `,
                    { table, index, userId, owner, prefix: glob, shortlist, match },
                ),
            );
        }

        // Check for an owned row before SQLite expands the full-text prefixes.
        return db
            .select(`${index}.rowid`)
            .from(
                db.raw('(SELECT 1 FROM ?? WHERE user_id = ? LIMIT 1) CROSS JOIN ??', [
                    table,
                    userId,
                    index,
                ]),
            )
            .whereRaw('?? MATCH ?', [index, match]);
    }

    return {
        instance: db,
        paginate: paginateQuery,
        countVisibleRows,
        findIndexedIds,
        optimizeDatabase,
        inittializeDatabase,
        checkDatabaseHealth,
        runProductionMigration,
    };
}
