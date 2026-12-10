import type { Knex } from 'knex';

async function replaceUpdateTrigger(knex: Knex, condition: string) {
    await knex.raw('DROP TRIGGER bangs_fts_au');
    await knex.raw(`CREATE TRIGGER bangs_fts_au AFTER UPDATE ON bangs ${condition}
        BEGIN
            DELETE FROM bangs_fts WHERE rowid = old.id;
            INSERT INTO bangs_fts(rowid, name, trigger_text, url)
            VALUES (new.id, COALESCE(new.name, ''), COALESCE(new.trigger, ''), COALESCE(new.url, ''));
        END`);
}

export async function up(knex: Knex): Promise<void> {
    await replaceUpdateTrigger(
        knex,
        'WHEN old.id IS NOT new.id OR old.name IS NOT new.name OR old.trigger IS NOT new.trigger OR old.url IS NOT new.url',
    );
}

export async function down(knex: Knex): Promise<void> {
    await replaceUpdateTrigger(knex, '');
}
