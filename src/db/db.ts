import path from 'node:path';
import type { Knex } from 'knex';
import { knexConfig } from './knexfile.js';
import type { Libs } from '../libs.js';
import type { Config, Logger } from '../type.js';

export interface PaginationOptions {
    perPage?: number;
    currentPage?: number;
    isLengthAware?: boolean;
}

export interface PaginationResult<T = unknown> {
    data: Array<T>;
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

async function paginateQuery<TRecord extends object, TResult extends Array<object>>(
    query: Knex.QueryBuilder<TRecord, TResult>,
    { perPage = 10, currentPage = 1, isLengthAware = false }: PaginationOptions = {},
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
        // A short page reveals the total, except when its offset is past the end.
        let total = offset + data.length;

        if (!Number.isFinite(offset) || data.length === perPage || (offset > 0 && !data.length)) {
            const count = await query
                .clone()
                .clearSelect()
                .clearOrder()
                .count('* as total')
                .first();

            total = Number(count?.total ?? 0);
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

    return _db;
}

export function createDatabase(ctx: { config: Config; logger: Logger; libs: Libs }) {
    const db: Knex = _createKnexInstance(ctx.libs);
    const logger = ctx.logger.tag('service', 'db');

    async function optimizeDatabase() {
        try {
            await db.raw('ANALYZE');
            await db.raw('PRAGMA optimize');

            if (ctx.config.app.env !== 'production') {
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
            await optimizeDatabase();
            await runProductionMigration();
            logger.info('Database migrations completed successfully');
        } catch (error) {
            logger.error('Error while initializing database', { error });
        }
    }

    async function checkDatabaseHealth() {
        try {
            const walResult: unknown = await db.raw('PRAGMA journal_mode');
            const cacheResult: unknown = await db.raw('PRAGMA cache_size');
            const timeoutResult: unknown = await db.raw('PRAGMA busy_timeout');
            const threadsResult: unknown = await db.raw('PRAGMA threads');
            const mmapResult: unknown = await db.raw('PRAGMA mmap_size');
            const syncResult: unknown = await db.raw('PRAGMA synchronous');

            const rowsSchema = ctx.libs.z
                .array(
                    ctx.libs.z.record(
                        ctx.libs.z.string(),
                        ctx.libs.z.union([ctx.libs.z.string(), ctx.libs.z.number()]),
                    ),
                )
                .catch([]);

            const walRow: Record<string, string | number> = rowsSchema.parse(walResult)[0] ?? {};

            const cacheRow: Record<string, string | number> =
                rowsSchema.parse(cacheResult)[0] ?? {};

            const timeoutRow: Record<string, string | number> =
                rowsSchema.parse(timeoutResult)[0] ?? {};

            const threadsRow: Record<string, string | number> =
                rowsSchema.parse(threadsResult)[0] ?? {};

            const mmapRow: Record<string, string | number> = rowsSchema.parse(mmapResult)[0] ?? {};
            const syncRow: Record<string, string | number> = rowsSchema.parse(syncResult)[0] ?? {};

            const journalMode = ctx.libs.z.string().catch('unknown').parse(walRow['journal_mode']);
            const cacheSize = ctx.libs.z.number().catch(0).parse(cacheRow['cache_size']);
            const busyTimeout = ctx.libs.z.number().catch(0).parse(timeoutRow['timeout']);
            const threads = ctx.libs.z.number().catch(0).parse(threadsRow['threads']);
            const mmapSize = ctx.libs.z.number().catch(0).parse(mmapRow['mmap_size']);
            const syncMode = ctx.libs.z.number().catch(-1).parse(syncRow['synchronous']);

            const healthInfo = {
                journalMode,
                cacheSize,
                busyTimeout,
                threads,
                mmapSize: `${Math.round(mmapSize / 1024 / 1024)}MB`,
                synchronous: syncMode === 1 ? 'NORMAL' : syncMode === 0 ? 'OFF' : 'FULL',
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

            const latestResult: unknown = await db.migrate.latest(dbConfig);

            const [batchNo, migrations] = ctx.libs.z
                .tuple([ctx.libs.z.number(), ctx.libs.z.array(ctx.libs.z.string())])
                .catch([0, []])
                .parse(latestResult);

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

    return {
        instance: db,
        paginate: paginateQuery,
        optimizeDatabase,
        inittializeDatabase,
        checkDatabaseHealth,
        runProductionMigration,
    };
}
