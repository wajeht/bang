import type { Knex } from 'knex';

const STATEMENT_LIMIT = 128;

const CACHEABLE_SQL = /^(?:select|insert|update|delete|with)\b/i;

interface SQLiteStatement {
    readonly reader: boolean;
}

interface SQLiteConnection {
    prepare(sql: string): SQLiteStatement;
}

interface SQLiteQuery {
    sql?: string;
    options?: object;
}

export function reuseSqliteStatements(client: Knex.Client) {
    if (!('_query' in client) || !(client._query instanceof Function)) return;

    const query = client._query;
    const connections = new WeakMap<SQLiteConnection, SQLiteConnection>();

    client._query = function (
        this: Knex.Client,
        connection: SQLiteConnection | undefined,
        request: SQLiteQuery,
    ) {
        if (
            !connection ||
            !request.sql ||
            request.sql.length > 2048 ||
            !CACHEABLE_SQL.test(request.sql) ||
            (request.options && Object.keys(request.options).length > 0)
        ) {
            return query.call(this, connection, request);
        }

        let cached = connections.get(connection);

        if (!cached) {
            const statements = new Map<string, SQLiteStatement>();

            cached = {
                prepare(sql) {
                    const previous = statements.get(sql);

                    if (previous) return previous;

                    const statement = connection.prepare(sql);

                    if (statements.size >= STATEMENT_LIMIT) {
                        const oldest = statements.keys().next().value;

                        if (oldest !== undefined) statements.delete(oldest);
                    }

                    statements.set(sql, statement);

                    return statement;
                },
            };

            connections.set(connection, cached);
        }

        // Knex still binds each statement and handles its result. Queries with options use fresh statements.
        return query.call(this, cached, request);
    };
}
