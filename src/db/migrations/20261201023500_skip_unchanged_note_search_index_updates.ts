import type { Knex } from 'knex';

async function replaceNotesFtsTrigger(knex: Knex, skipUnchanged: boolean): Promise<void> {
    // Include SQLite's rowid aliases so changing a note's ID still moves its index entry.
    const update = skipUnchanged ? 'UPDATE OF id, rowid, _rowid_, oid, title, content' : 'UPDATE';

    const when = skipUnchanged
        ? 'WHEN old.id IS NOT new.id OR old.title IS NOT new.title OR old.content IS NOT new.content'
        : '';

    await knex.raw('DROP TRIGGER IF EXISTS notes_fts_au');
    await knex.raw(`
        CREATE TRIGGER notes_fts_au
        AFTER ${update} ON notes
        ${when}
        BEGIN
            DELETE FROM notes_fts WHERE rowid = old.id;
            INSERT INTO notes_fts(rowid, title, body)
            VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.content, ''));
        END
    `);
}

export async function up(knex: Knex): Promise<void> {
    await replaceNotesFtsTrigger(knex, true);
}

export async function down(knex: Knex): Promise<void> {
    await replaceNotesFtsTrigger(knex, false);
}
