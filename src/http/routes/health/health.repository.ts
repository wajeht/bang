import type { Database } from '../../db/index.ts';

export function createHealthRepository(db: Database) {
    const check = db.$client.query('SELECT schema_version FROM pragma_schema_version');
    return { check: () => check.get() };
}
