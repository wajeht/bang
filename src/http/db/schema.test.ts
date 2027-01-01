import { expect, onTestFinished, test } from 'bun:test';
import { getTableName, is } from 'drizzle-orm';
import { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { defaultPreferences, preferences } from '../../contracts/preferences.ts';
import { openDatabase } from './index.ts';
import * as schema from './schema.ts';

function openTestDatabase() {
    const db = openDatabase(':memory:');
    onTestFinished(() => db.$client.close());
    return db;
}

const tables = Object.values(schema).filter((table) => is(table, SQLiteTable));
const user = { email: 'a@example.com', username: 'a' };

test('the migrations create every table', () => {
    const db = openTestDatabase();
    for (const table of tables) expect(db.select().from(table).all()).toEqual([]);
});

test('new users start with valid preferences', () => {
    const row = openTestDatabase().insert(schema.users).values(user).returning().get();
    expect(row.preferences).toEqual(defaultPreferences);
    expect(preferences.parse(row.preferences)).toEqual(defaultPreferences);
});

test('deleting a user deletes everything they own', () => {
    const db = openTestDatabase();
    const row = { userId: 1, title: 'x' };
    db.insert(schema.users).values(user).run();
    db.insert(schema.loginLinks)
        .values({ tokenHash: 'x', userId: 1, next: '/', expiresAt: 1 })
        .run();
    db.insert(schema.logins).values({ tokenHash: 'x', userId: 1, expiresAt: 1 }).run();
    db.insert(schema.apiKeys).values({ userId: 1, name: 'x', keyHash: 'x', ending: 'x' }).run();
    db.insert(schema.actions)
        .values({ userId: 1, name: 'x', trigger: '!x', url: 'x', type: 'search' })
        .run();
    db.insert(schema.bookmarks)
        .values({ ...row, url: 'x' })
        .run();
    db.insert(schema.notes)
        .values({ ...row, content: 'x' })
        .run();
    db.insert(schema.tabs)
        .values({ ...row, trigger: '!t' })
        .run();
    db.insert(schema.tabItems).values({ tabId: 1, title: 'x', url: 'x' }).run();
    db.insert(schema.reminders)
        .values({ ...row, dueAt: 1 })
        .run();

    const owned = tables.filter((table) => table !== schema.site && table !== schema.users);
    for (const table of owned) {
        expect(db.select().from(table).all(), getTableName(table)).toHaveLength(1);
    }
    db.$client.run('DELETE FROM users');
    for (const table of owned) {
        expect(db.select().from(table).all(), getTableName(table)).toEqual([]);
    }
});
