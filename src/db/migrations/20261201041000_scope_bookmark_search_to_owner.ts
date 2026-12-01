import type { Knex } from 'knex';

async function rebuildBookmarkIndex(knex: Knex, scoped: boolean) {
    const ownerColumn = scoped ? ', owner' : '';
    const ownerValue = scoped ? ", char(0xe000) || replace(user_id, '-', 'n')" : '';
    const newOwnerValue = scoped ? ", char(0xe000) || replace(new.user_id, '-', 'n')" : '';

    const insertEntry = `
        INSERT INTO bookmarks_fts(rowid, title, url${ownerColumn})
        VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.url, '')${newOwnerValue});
    `;

    await knex.raw('DROP TRIGGER IF EXISTS bookmarks_fts_ai');
    await knex.raw('DROP TRIGGER IF EXISTS bookmarks_fts_ad');
    await knex.raw('DROP TRIGGER IF EXISTS bookmarks_fts_au');
    await knex.raw('DROP TABLE IF EXISTS bookmarks_fts');
    await knex.raw(`
        CREATE VIRTUAL TABLE bookmarks_fts USING fts5(
            title, url${ownerColumn}, tokenize='unicode61 remove_diacritics 2', prefix='2 3'
        )
    `);
    await knex.raw(`
        INSERT INTO bookmarks_fts(rowid, title, url${ownerColumn})
        SELECT id, COALESCE(title, ''), COALESCE(url, '')${ownerValue} FROM bookmarks
    `);
    await knex.raw(`
        CREATE TRIGGER bookmarks_fts_ai AFTER INSERT ON bookmarks
        BEGIN
            ${insertEntry}
        END
    `);
    await knex.raw(`
        CREATE TRIGGER bookmarks_fts_ad AFTER DELETE ON bookmarks
        BEGIN
            DELETE FROM bookmarks_fts WHERE rowid = old.id;
        END
    `);
    await knex.raw(`
        CREATE TRIGGER bookmarks_fts_au AFTER UPDATE ON bookmarks
        BEGIN
            DELETE FROM bookmarks_fts WHERE rowid = old.id;
            ${insertEntry}
        END
    `);
}

export async function up(knex: Knex) {
    await rebuildBookmarkIndex(knex, true);
}

export async function down(knex: Knex) {
    await rebuildBookmarkIndex(knex, false);
}
