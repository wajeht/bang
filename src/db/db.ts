import path from 'node:path';
import type { Knex } from 'knex';
import { knexConfig } from './knexfile.js';
import { reuseSqliteStatements } from './reuse-sqlite-statements.js';
import type { Libs } from '../libs.js';
import type { Config, Logger } from '../type.js';

const REGEX_SCOPED_PREFIX = /^owner:"(\uE000n?[0-9]+)" AND -owner:\("([a-z0-9]{4,64})"\*\)$/i;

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

    const collectionSizes = new Map<
        keyof typeof SEARCH_FIELDS,
        { checkedAt: number; large: boolean }
    >();

    function hasLargeIndex(table: keyof typeof SEARCH_FIELDS) {
        const now = Date.now();
        const previous = collectionSizes.get(table);
        const large = previous?.large ?? false;

        if (!previous || now - previous.checkedAt >= 60_000) {
            // The estimate only chooses a search plan and can lag behind inserts or deletes.
            collectionSizes.set(table, { checkedAt: now, large });

            void db
                .raw<Array<{ maximum: number | null }>>('select max(id) as maximum from ??', [
                    table,
                ])
                .then(
                    ([row]) => {
                        collectionSizes.set(table, {
                            checkedAt: now,
                            large: (row?.maximum ?? 0) >= 8192,
                        });
                    },
                    (error: Error) => {
                        logger.debug('Failed to sample search collection size', { table, error });
                    },
                );
        }

        return large;
    }

    function findIndexedIds(table: keyof typeof SEARCH_FIELDS, userId: number, match: string) {
        const index = `${table}_fts`;
        const prefix = REGEX_SCOPED_PREFIX.exec(match);
        const owner = prefix?.[1];
        const term = prefix?.[2]?.toLowerCase();

        if (owner && term && hasLargeIndex(table)) {
            const fields = SEARCH_FIELDS[table];
            const lengths: string[] = [];
            const document: string[] = [];

            for (const [source, indexed] of fields) {
                lengths.push(`COALESCE(octet_length(doc.${source}), 0)`);
                document.push(`COALESCE(f.${indexed}, '')`);
            }

            // Keep the small collection on the outside of each primary-key join.
            return db.select('rowid').from(
                db.raw(
                    `
(WITH owned(id) AS MATERIALIZED (
    SELECT id FROM :table: WHERE user_id = :userId LIMIT 33
), scope(eligible) AS MATERIALIZED (
    SELECT CASE WHEN (SELECT count(*) FROM owned) BETWEEN 1 AND 32 THEN (
            SELECT sum(${lengths.join(' + ')}) <= 32768 FROM owned CROSS JOIN :table: AS doc USING (id)
        ) ELSE 0 END
)
SELECT owned.id AS rowid FROM scope CROSS JOIN owned
CROSS JOIN :index: AS f ON f.rowid = owned.id
WHERE scope.eligible AND f.owner = :owner AND EXISTS (
    SELECT 1 FROM temp.search_tokens WHERE input = ${document.join(" || ' ' || ")}
        AND token GLOB :prefix
)
UNION ALL
SELECT f.rowid FROM scope CROSS JOIN :index: AS f
WHERE NOT scope.eligible AND EXISTS (SELECT 1 FROM owned)
    AND :index: MATCH :match)
                `,
                    { table, index, userId, owner, prefix: `${term}*`, match },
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
        findIndexedIds,
        optimizeDatabase,
        inittializeDatabase,
        checkDatabaseHealth,
        runProductionMigration,
    };
}
