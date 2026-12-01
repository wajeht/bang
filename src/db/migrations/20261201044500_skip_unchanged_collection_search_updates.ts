import type { Knex } from 'knex';

const INDEXES = [
    {
        table: 'bangs',
        fields: ['name', 'trigger', 'url'],
        columns: 'name, trigger_text, url',
        values: "COALESCE(new.name, ''), COALESCE(new.trigger, ''), COALESCE(new.url, '')",
    },
    {
        table: 'bookmarks',
        fields: ['title', 'url', 'user_id'],
        columns: 'title, url, owner',
        values: "COALESCE(new.title, ''), COALESCE(new.url, ''), char(0xe000) || replace(new.user_id, '-', 'n')",
    },
    {
        table: 'reminders',
        fields: ['title', 'content', 'frequency'],
        columns: 'title, body, frequency',
        values: "COALESCE(new.title, ''), COALESCE(new.content, ''), COALESCE(new.frequency, '')",
    },
];

async function replaceUpdateTriggers(knex: Knex, skipUnchanged: boolean): Promise<void> {
    for (const { table, fields, columns, values } of INDEXES) {
        const index = `${table}_fts`;

        // An indexed row's ID can also change through any SQLite rowid alias.
        const update = skipUnchanged
            ? `UPDATE OF id, rowid, _rowid_, oid, ${fields.join(', ')}`
            : 'UPDATE';

        const when = skipUnchanged
            ? `WHEN ${['id', ...fields].map((field) => `old.${field} IS NOT new.${field}`).join(' OR ')}`
            : '';

        await knex.raw(`DROP TRIGGER IF EXISTS ${index}_au`);
        await knex.raw(`
            CREATE TRIGGER ${index}_au AFTER ${update} ON ${table}
            ${when}
            BEGIN
                DELETE FROM ${index} WHERE rowid = old.id;
                INSERT INTO ${index}(rowid, ${columns}) VALUES (new.id, ${values});
            END
        `);
    }
}

export async function up(knex: Knex): Promise<void> {
    await replaceUpdateTriggers(knex, true);
}

export async function down(knex: Knex): Promise<void> {
    await replaceUpdateTriggers(knex, false);
}
