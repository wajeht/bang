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

    const READ_BATCH_LIMIT = 32;

    type StoredSession = SessionData | string;

    interface ReadRequest {
        readonly sid: string;
        resolve(session: StoredSession | null): void;
        reject(error: Error): void;
    }

    let queuedReads: ReadRequest[] = [];
    let checkedAt = '';
    let readInThisTick = false;

    async function selectSession(sid: string, checked: string) {
        const [row] = await db.raw<Array<{ sess: StoredSession }>>(
            'select `sess` from `sessions` where `sid` = ? and datetime(?) <= datetime(expired)',
            [sid, checked],
        );

        return row?.sess ?? null;
    }

    async function flushReads() {
        const reads = queuedReads;
        const first = reads[0];

        if (!first) return;

        const checked = checkedAt;
        queuedReads = [];

        try {
            if (reads.length === 1) {
                first.resolve(await selectSession(first.sid, checked));

                return;
            }

            const ids = new Set<string>();

            for (const read of reads) ids.add(read.sid);

            const rows = await db.raw<Array<{ sid: string; sess: StoredSession }>>(
                `SELECT sessions.sid, sessions.sess FROM json_each(?) AS ids
                 CROSS JOIN sessions WHERE sessions.sid = ids.value AND datetime(?) <= datetime(sessions.expired)`,
                [JSON.stringify([...ids]), checked],
            );

            const sessions = new Map<string, StoredSession>();

            for (const row of rows) sessions.set(row.sid, row.sess);

            for (const read of reads) read.resolve(sessions.get(read.sid) ?? null);
        } catch (error) {
            const reason = error instanceof Error ? error : new Error(String(error));

            for (const read of reads) read.reject(reason);
        }
    }

    function readSessionRow(sid: string, now: string) {
        // Start the first read immediately to avoid waiting for a batch.
        if (!readInThisTick) {
            readInThisTick = true;
            setImmediate(() => {
                readInThisTick = false;
                void flushReads();
            });

            return selectSession(sid, now);
        }

        // SQLite compares expiry at whole-second precision.
        if (queuedReads.length && now.slice(0, 19) !== checkedAt.slice(0, 19)) void flushReads();

        return new Promise<StoredSession | null>((resolve, reject) => {
            checkedAt = now;
            queuedReads.push({ sid, resolve, reject });

            if (queuedReads.length >= READ_BATCH_LIMIT) void flushReads();
        });
    }

    // Keep SQLite's date comparison for both current and legacy session rows.
    store.get = async function readSession(sid, callback) {
        try {
            await store.ready;

            const stored = await readSessionRow(sid, new Date().toISOString());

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

    const TOUCH_BATCH_VALUES = `
        WITH pending AS (
            SELECT json_extract(value, '$[0]') AS expiry,
                json_extract(value, '$[1]') AS sid, json_extract(value, '$[2]') AS checked
            FROM json_each(?)
        )
    `;

    const TOUCH_BATCH_SQL = `
        ${TOUCH_BATCH_VALUES}
        UPDATE sessions SET expired = pending.expiry FROM pending
        WHERE sessions.sid = pending.sid AND datetime(pending.checked) <= datetime(sessions.expired)
    `;

    // Session reads and cleanup compare whole seconds. Keep updating legacy timestamp formats.
    const TOUCH_BATCH_NEEDED = `
        ${TOUCH_BATCH_VALUES}
        SELECT 1 FROM pending
        CROSS JOIN sessions ON sessions.sid = pending.sid
        WHERE datetime(pending.checked) <= datetime(sessions.expired)
          AND (
            substr(sessions.expired, 1, 19) IS NOT substr(pending.expiry, 1, 19)
            OR substr(sessions.expired, 20) NOT GLOB '.[0-9][0-9][0-9]Z'
          )
        LIMIT 1
    `;

    const TOUCH_BATCH_LIMIT = 32;

    type Touch = [expiry: string, sid: string, checked: string];

    interface TouchAcknowledgment {
        resolve(): void;
        reject(error: Error): void;
    }

    let pending = new Map<string, Touch>();
    let acknowledgments: TouchAcknowledgment[] = [];
    let previousWrite = Promise.resolve();

    async function writeTouches(batch: Map<string, Touch>, first: Touch) {
        if (batch.size === 1) {
            await db.raw(TOUCH_SQL, first);

            return;
        }

        const bindings = [JSON.stringify([...batch.values()])];
        const [needed] = await db.raw(TOUCH_BATCH_NEEDED, bindings);

        if (!needed) return;

        await db.raw(TOUCH_BATCH_SQL, bindings);
    }

    function flushTouches() {
        const first = pending.values().next().value;

        if (!first) return;

        const batch = pending;
        const waiting = acknowledgments;
        pending = new Map();
        acknowledgments = [];

        // A later batch must wait for both the expiry check and any write it requires.
        const write = previousWrite.then(() => writeTouches(batch, first));

        previousWrite = write.catch(() => undefined);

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
