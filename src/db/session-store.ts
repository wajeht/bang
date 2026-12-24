import { ConnectSessionKnexStore } from 'connect-session-knex';
import type { SessionData } from 'express-session';
import type { Knex } from 'knex';
import { prepareQuery } from './prepared-query.js';

function isSessionData(value: unknown): value is SessionData {
    return value != null && Object(value) === value && !Array.isArray(value);
}

export class SqliteSessionStore extends ConnectSessionKnexStore {
    private readonly read = prepareQuery<{ sess: string }>(
        this.options.knex,
        'SELECT sess FROM sessions WHERE sid = ? AND datetime(expired) >= CURRENT_TIMESTAMP',
    );
    private readonly extend = prepareQuery(
        this.options.knex,
        'UPDATE sessions SET expired = ? WHERE sid = ? AND datetime(expired) >= CURRENT_TIMESTAMP',
    );

    constructor(knex: Knex) {
        super({ knex, tableName: 'sessions', createTable: true, cleanupInterval: 3_600_000 });
    }

    override async get(sid: string, callback?: Parameters<ConnectSessionKnexStore['get']>[1]) {
        let session: SessionData | null = null;

        try {
            await this.ready;

            const [row] = await this.read(sid);

            if (row) {
                const parsed: unknown = JSON.parse(row.sess);

                if (isSessionData(parsed)) {
                    session = parsed;
                }
            }
        } catch (error) {
            if (!callback) {
                throw error;
            }

            callback(error);

            return null;
        }

        callback?.(null, session);

        return session;
    }

    override async touch(sid: string, session: SessionData, callback?: (error?: Error) => void) {
        try {
            if (session.cookie?.expires) {
                await this.ready;
                await this.extend(new Date(session.cookie.expires).toISOString(), sid);
            }
        } catch (error) {
            if (!callback) {
                throw error;
            }

            callback(error instanceof Error ? error : new Error(String(error)));

            return;
        }

        callback?.();
    }
}
