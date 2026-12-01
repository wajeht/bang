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

    const TOUCH_SQL =
        'update `sessions` set `expired` = ? where `sid` = ? and datetime(?) <= datetime(expired)';

    const TOUCH_BATCH_SQL = `
        WITH pending AS (
            SELECT json_extract(value, '$[0]') AS expiry,
                json_extract(value, '$[1]') AS sid, json_extract(value, '$[2]') AS checked
            FROM json_each(?)
        )
        UPDATE sessions SET expired = pending.expiry FROM pending
        WHERE sessions.sid = pending.sid AND datetime(pending.checked) <= datetime(sessions.expired)
    `;

    const TOUCH_BATCH_LIMIT = 32;

    type Touch = [expiry: string, sid: string, checked: string];

    interface TouchAcknowledgment {
        resolve(): void;
        reject(error: Error): void;
    }

    let pending = new Map<string, Touch>();
    let acknowledgments: TouchAcknowledgment[] = [];

    function flushTouches() {
        const first = pending.values().next().value;

        if (!first) return;

        const batch = pending;
        const waiting = acknowledgments;
        pending = new Map();
        acknowledgments = [];

        const write =
            batch.size === 1
                ? db.raw(TOUCH_SQL, first)
                : db.raw(TOUCH_BATCH_SQL, [JSON.stringify([...batch.values()])]);

        void write.then(
            () => {
                for (const job of waiting) job.resolve();
            },
            (error: Error) => {
                for (const job of waiting) job.reject(error);
            },
        );
    }

    store.touch = async function touchSession(sid, session, callback) {
        await store.ready;

        const expires = session?.cookie?.expires;

        if (expires) {
            const now = new Date().toISOString();
            const expiry = new Date(expires).toISOString();
            const previous = pending.get(sid);

            if (
                previous &&
                (previous[2].slice(0, 19) !== now.slice(0, 19) ||
                    previous[0].length !== 24 ||
                    previous[0].slice(0, 19) < now.slice(0, 19))
            ) {
                // An earlier write can change whether the later touch is allowed.
                flushTouches();
            }

            await new Promise<void>((resolve, reject) => {
                pending.set(sid, [expiry, sid, now]);
                acknowledgments.push({ resolve, reject });

                if (acknowledgments.length === TOUCH_BATCH_LIMIT) flushTouches();
                else if (acknowledgments.length === 1) setImmediate(flushTouches);
            });
        }

        callback?.();
    };

    return store;
}
