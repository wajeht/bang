import type { Knex } from 'knex';

export async function rebuildSearchIndex(
    knex: Knex,
    table: 'bookmarks' | 'notes',
    scoped: boolean,
) {
    const index = `${table}_fts`;
    const sourceColumn = table === 'notes' ? 'content' : 'url';
    const indexColumn = table === 'notes' ? 'body' : 'url';
    const ownerColumn = scoped ? ', owner' : '';
    const ownerValue = scoped ? ", char(0xe000) || replace(user_id, '-', 'n')" : '';
    const newOwnerValue = scoped ? ", char(0xe000) || replace(new.user_id, '-', 'n')" : '';

    const insertEntry = `
        INSERT INTO ${index}(rowid, title, ${indexColumn}${ownerColumn})
        VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.${sourceColumn}, '')${newOwnerValue});
    `;

    // Keep note pins and visibility changes from rewriting the indexed body.
    const ownerUpdate = scoped ? ', user_id' : '';
    const ownerChanged = scoped ? ' OR old.user_id IS NOT new.user_id' : '';

    const update =
        table === 'notes'
            ? `UPDATE OF id, rowid, _rowid_, oid, title, content${ownerUpdate}`
            : 'UPDATE';

    const when =
        table === 'notes'
            ? `WHEN old.id IS NOT new.id OR old.title IS NOT new.title OR old.content IS NOT new.content${ownerChanged}`
            : '';

    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_ai`);
    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_ad`);
    await knex.raw(`DROP TRIGGER IF EXISTS ${index}_au`);
    await knex.raw(`DROP TABLE IF EXISTS ${index}`);
    await knex.raw(`
        CREATE VIRTUAL TABLE ${index} USING fts5(
            title, ${indexColumn}${ownerColumn}, tokenize='unicode61 remove_diacritics 2', prefix='2 3'
        )
    `);
    await knex.raw(`
        INSERT INTO ${index}(rowid, title, ${indexColumn}${ownerColumn})
        SELECT id, COALESCE(title, ''), COALESCE(${sourceColumn}, '')${ownerValue} FROM ${table}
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
