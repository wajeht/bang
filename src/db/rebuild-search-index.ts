import type { Knex } from 'knex';

const INDEX_COLUMNS = {
    bangs: { name: 'name', trigger_text: 'trigger', url: 'url' },
    bookmarks: { title: 'title', url: 'url' },
    notes: { title: 'title', body: 'content' },
    reminders: { title: 'title', body: 'content', frequency: 'frequency' },
};

interface SearchIndexOptions {
    scoped: boolean;
    skipUnchanged?: boolean;
}

export async function rebuildSearchIndex(
    knex: Knex,
    table: keyof typeof INDEX_COLUMNS,
    { scoped, skipUnchanged = true }: SearchIndexOptions,
) {
    const index = `${table}_fts`;
    const columns = Object.keys(INDEX_COLUMNS[table]);
    const fields = Object.values(INDEX_COLUMNS[table]);
    const values: string[] = [];
    const newValues: string[] = [];

    for (const field of fields) {
        values.push(`COALESCE(${field}, '')`);
        newValues.push(`COALESCE(new.${field}, '')`);
    }

    if (scoped) {
        columns.push('owner');
        fields.push('user_id');
        values.push("char(0xe000) || replace(user_id, '-', 'n')");
        newValues.push("char(0xe000) || replace(new.user_id, '-', 'n')");
    }

    const indexedColumns = columns.join(', ');

    const insertEntry = `
        INSERT INTO ${index}(rowid, ${indexedColumns})
        VALUES (new.id, ${newValues.join(', ')});
    `;

    const update = skipUnchanged
        ? `UPDATE OF id, rowid, _rowid_, oid, ${fields.join(', ')}`
        : 'UPDATE';

    const changed = ['old.id IS NOT new.id'];

    for (const field of fields) {
        changed.push(`old.${field} IS NOT new.${field}`);
    }

    const when = skipUnchanged ? `WHEN ${changed.join(' OR ')}` : '';

    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_ai`);
    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_ad`);
    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_au`);
    await knex.raw(`DROP TABLE IF EXISTS ${index}`);
    await knex.raw(`
        CREATE VIRTUAL TABLE ${index} USING fts5(
            ${indexedColumns}, tokenize='unicode61 remove_diacritics 2', prefix='2 3'
        )
    `);
    await knex.raw(`
        INSERT INTO ${index}(rowid, ${indexedColumns})
        SELECT id, ${values.join(', ')} FROM ${table}
    `);
    await knex.raw(`
        CREATE TRIGGER ${index}_ai AFTER INSERT ON ${table}
        BEGIN
            ${insertEntry}
        END
    `);
    await knex.raw(`
        CREATE TRIGGER ${index}_ad AFTER DELETE ON ${table}
        BEGIN
            DELETE FROM ${index} WHERE rowid = old.id;
        END
    `);
    await knex.raw(`
        CREATE TRIGGER ${index}_au AFTER ${update} ON ${table}
        ${when}
        BEGIN
            DELETE FROM ${index} WHERE rowid = old.id;
            ${insertEntry}
        END
    `);
}
