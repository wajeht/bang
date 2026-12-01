import { ConnectSessionKnexStore } from 'connect-session-knex';
import type { SessionData } from 'express-session';
import type { Knex } from 'knex';

export function createSqliteSessionStore(db: Knex) {
    const store = new ConnectSessionKnexStore({
        knex: db,
        tableName: 'sessions',
        createTable: true,
        cleanupInterval: 3600000,
    });

    // Keep SQLite's date comparison for both current and legacy session rows.
    store.get = async function readSession(sid, callback) {
        try {
            await store.ready;

            const [row] = await db.raw<Array<{ sess: SessionData | string }>>(
                'select `sess` from `sessions` where `sid` = ? and datetime(?) <= datetime(expired)',
                [sid, new Date().toISOString()],
            );

            const stored = row?.sess ?? null;

            const session: SessionData | null =
                // oxlint-disable-next-line anti-slop/no-runtime-typeof -- SQLite stores sessions as JSON strings.
                typeof stored === 'string' ? JSON.parse(stored) : stored;

            callback?.(null, session);

            return session;
        } catch (error) {
            callback?.(error);
            throw error;
        }
    };

    store.touch = async function touchSession(sid, session, callback) {
        await store.ready;

        const expires = session?.cookie?.expires;

        if (expires) {
            const now = new Date().toISOString();

            await db.raw(
                'update `sessions` set `expired` = ? where `sid` = ? and datetime(?) <= datetime(expired)',
                [new Date(expires).toISOString(), sid, now],
            );
        }

        callback?.();
    };

    return store;
}
