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

// A prepared statement belongs to its SQLite connection. Knex can retire idle connections.
export function prepareQuery<Row>(db: Knex, sql: string) {
    const statements = new WeakMap<Connection, Statement<Row>>();

    return async (...bindings: Array<Binding>): Promise<Array<Row>> => {
        const connection: Connection = await db.client.acquireConnection();

        try {
            let statement = statements.get(connection);

            if (!statement) {
                statement = connection.prepare<Row>(sql);
                statements.set(connection, statement);
            }

            if (statement.reader) {return statement.all(...bindings);}

            statement.run(...bindings);

            return [];
        } finally {
            await db.client.releaseConnection(connection);
        }
    };
}
