import { mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { Database as Client } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrate } from 'drizzle-orm/bun-sqlite/migrator';
import * as schema from './schema.ts';

export function openDatabase(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const client = new Client(file);
    try {
        client.run('PRAGMA busy_timeout = 5000');
        client.run('PRAGMA foreign_keys = ON');
        client.run('PRAGMA journal_mode = WAL');
        const db = drizzle(client, { schema });
        migrate(db, { migrationsFolder: join(import.meta.dirname, 'migrations') });
        return db;
    } catch (error) {
        client.close();
        throw error;
    }
}

export type Database = ReturnType<typeof openDatabase>;
