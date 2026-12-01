import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.raw('CREATE INDEX IF NOT EXISTS users_created_at_asc_idx ON users (created_at ASC)');
    await knex.raw(
        'CREATE INDEX IF NOT EXISTS users_created_at_desc_idx ON users (created_at DESC)',
    );
    await knex.raw(`
        CREATE INDEX IF NOT EXISTS users_unverified_created_at_idx
        ON users (created_at)
        WHERE email_verified_at IS NULL
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.raw('DROP INDEX IF EXISTS users_unverified_created_at_idx');
    await knex.raw('DROP INDEX IF EXISTS users_created_at_desc_idx');
    await knex.raw('DROP INDEX IF EXISTS users_created_at_asc_idx');
}
