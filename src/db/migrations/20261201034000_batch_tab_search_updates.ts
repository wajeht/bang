import type { Knex } from 'knex';

function rebuildTabIndex(tabId: string, condition = '') {
    return `
        DELETE FROM tabs_fts WHERE rowid = ${tabId} ${condition};
        INSERT INTO tabs_fts(rowid, title, trigger_text, items)
        SELECT tabs.id, COALESCE(tabs.title, ''), COALESCE(tabs.trigger, ''), COALESCE((
            SELECT group_concat(COALESCE(tab_items.title, '') || ' ' || COALESCE(tab_items.url, ''), ' ')
            FROM tab_items
            WHERE tab_items.tab_id = tabs.id
        ), '')
        FROM tabs WHERE tabs.id = ${tabId} ${condition};
    `;
}

async function replaceTabItemInsertTrigger(knex: Knex, deferImports: boolean) {
    const condition = deferImports
        ? 'AND NOT EXISTS (SELECT 1 FROM tab_item_imports WHERE tab_id = new.tab_id)'
        : '';

    await knex.raw('DROP TRIGGER IF EXISTS tab_items_fts_ai');
    await knex.raw(`
        CREATE TRIGGER tab_items_fts_ai AFTER INSERT ON tab_items
        BEGIN
            INSERT INTO tab_items_fts(rowid, title, url)
            VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.url, ''));
            ${rebuildTabIndex('new.tab_id', condition)}
        END
    `);
}

export async function up(knex: Knex) {
    await knex.schema.createTable('tab_item_imports', (table) => {
        table.integer('tab_id').primary();
    });
    await replaceTabItemInsertTrigger(knex, true);
    await knex.raw(`
        CREATE TRIGGER tab_item_imports_ad AFTER DELETE ON tab_item_imports
        BEGIN
            ${rebuildTabIndex('old.tab_id')}
        END
    `);
}

export async function down(knex: Knex) {
    await replaceTabItemInsertTrigger(knex, false);
    await knex.schema.dropTable('tab_item_imports');
}
