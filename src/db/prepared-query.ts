import type { Knex } from 'knex';

type Binding = string | number;

interface Statement<Row> {
    readonly reader: boolean;
    all(...bindings: Array<Binding>): Array<Row>;
    run(...bindings: Array<Binding>): void;
}

interface Connection {
    prepare<Row>(sql: string): Statement<Row>;
}

interface ConnectionProvider {
    acquireConnection(): Promise<Connection>;
    releaseConnection(connection: Connection): Promise<void>;
}

function isConnectionProvider(value: unknown): value is ConnectionProvider {
    return (
        value != null &&
        Object(value) === value &&
        'acquireConnection' in Object(value) &&
        'releaseConnection' in Object(value)
    );
}

// A prepared statement belongs to its SQLite connection. Knex can retire idle connections.
export function prepareQuery<Row>(db: Knex, sql: string) {
    const statements = new WeakMap<Connection, Statement<Row>>();

    return async (...bindings: Array<Binding>): Promise<Array<Row>> => {
        const client: unknown = db.client;

        if (!isConnectionProvider(client)) {
            throw new Error('Database client does not provide connections');
        }

        const connection = await client.acquireConnection();

        try {
            let statement = statements.get(connection);

            if (!statement) {
                statement = connection.prepare<Row>(sql);
                statements.set(connection, statement);
            }

            if (statement.reader) {
                return statement.all(...bindings);
            }

            statement.run(...bindings);

            return [];
        } finally {
            await client.releaseConnection(connection);
        }
    };
}
