import type { Knex } from 'knex';
import { FTS_OPTIONS, tabsFtsSelect } from './20260515120000_add_fts_search_indexes.js';

async function replaceTabSearchIndex(knex: Knex, contentless: boolean) {
    const options = contentless ? `${FTS_OPTIONS}, content='', contentless_delete=1` : FTS_OPTIONS;

    // Rebuild the derived index from the original tab and link rows.
    await knex.raw('DROP TABLE tabs_fts');
    await knex.raw(
        `CREATE VIRTUAL TABLE tabs_fts USING fts5(title, trigger_text, items, ${options})`,
    );
    await knex.raw(`
        INSERT INTO tabs_fts(rowid, title, trigger_text, items)
        ${tabsFtsSelect('tabs.id')}
    `);
}

export async function up(knex: Knex) {
    await replaceTabSearchIndex(knex, true);
}

export async function down(knex: Knex) {
    await replaceTabSearchIndex(knex, false);
}
