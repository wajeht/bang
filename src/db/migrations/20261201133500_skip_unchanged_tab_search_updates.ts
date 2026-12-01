import type { Knex } from 'knex';
import { tabsFtsSelect, tabsFtsSelectIn } from './20260515120000_add_fts_search_indexes.js';

async function replaceTabUpdateTriggers(knex: Knex, skipUnchanged: boolean) {
    // Link edits also touch their group's timestamp.
    const groupUpdate = skipUnchanged
        ? 'UPDATE OF id, rowid, _rowid_, oid, title, trigger'
        : 'UPDATE';

    const itemUpdate = skipUnchanged
        ? 'UPDATE OF id, rowid, _rowid_, oid, tab_id, title, url'
        : 'UPDATE';

    const groupChanged = skipUnchanged
        ? 'WHEN old.id IS NOT new.id OR old.title IS NOT new.title OR old.trigger IS NOT new.trigger'
        : '';

    const itemChanged = skipUnchanged
        ? `WHEN old.id IS NOT new.id OR old.tab_id IS NOT new.tab_id
            OR old.title IS NOT new.title OR old.url IS NOT new.url`
        : '';

    await knex.raw('DROP TRIGGER IF EXISTS tabs_fts_au');
    await knex.raw(`
        CREATE TRIGGER tabs_fts_au AFTER ${groupUpdate} ON tabs
        ${groupChanged}
        BEGIN
            DELETE FROM tabs_fts WHERE rowid = old.id;
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('new.id')};
        END
    `);

    await knex.raw('DROP TRIGGER IF EXISTS tab_items_fts_au');
    await knex.raw(`
        CREATE TRIGGER tab_items_fts_au AFTER ${itemUpdate} ON tab_items
        ${itemChanged}
        BEGIN
            DELETE FROM tab_items_fts WHERE rowid = old.id;
            INSERT INTO tab_items_fts(rowid, title, url)
            VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.url, ''));

            DELETE FROM tabs_fts WHERE rowid IN (old.tab_id, new.tab_id);
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelectIn('old.tab_id, new.tab_id')};
        END
    `);
}

export async function up(knex: Knex) {
    await replaceTabUpdateTriggers(knex, true);
}

export async function down(knex: Knex) {
    await replaceTabUpdateTriggers(knex, false);
}
