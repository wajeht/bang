import { expect, it } from 'vite-plus/test';
import { libs } from '../libs.js';
import { knexConfig } from './knexfile.js';

it('preserves existing settings when adopting a database and retains them on rollback', async () => {
    const db = libs.knex({ ...knexConfig, connection: { filename: ':memory:' } });

    try {
        await db.schema.createTable('knex_migrations', (table) => {
            table.increments('id');
            table.text('name');
        });
        await db('knex_migrations').insert({ name: '20251227171114_create_settings_table.js' });
        await db.schema.createTable('settings', (table) => {
            table.string('key').primary();
            table.text('value').notNullable();
        });
        const branding = { key: 'branding.app_name', value: 'Personal' };
        await db('settings').insert(branding);

        await db.migrate.latest();
        expect((await db.migrate.latest())[1]).toEqual([]);
        await db.migrate.rollback();
        expect(await db.schema.hasTable('bangs_fts')).toBe(false);
        expect(await db.schema.hasColumn('users', 'theme')).toBe(false);
        expect(await db('settings').select('key', 'value')).toEqual([branding]);
    } finally {
        await db.destroy();
    }
});
