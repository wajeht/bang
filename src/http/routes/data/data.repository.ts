import { asc, eq, inArray } from 'drizzle-orm';
import type { DataFile, RemovableSection } from '../../../contracts/data.ts';
import type { Database } from '../../db/index.ts';
import {
    actions,
    apiKeys,
    bookmarks,
    notes,
    reminders,
    tabItems,
    tabs,
    users,
} from '../../db/schema.ts';

const tables = { actions, tabs, bookmarks, notes, reminders, apiKeys };

/** Tells things apart that may share a title. */
const key = (...values: (string | number)[]) => JSON.stringify(values);

export function createDataRepository(db: Database) {
    const all = {
        bookmarks: (userId: number) =>
            db
                .select()
                .from(bookmarks)
                .where(eq(bookmarks.userId, userId))
                .orderBy(asc(bookmarks.id))
                .all(),
        actions: (userId: number) =>
            db
                .select()
                .from(actions)
                .where(eq(actions.userId, userId))
                .orderBy(asc(actions.id))
                .all(),
        notes: (userId: number) =>
            db.select().from(notes).where(eq(notes.userId, userId)).orderBy(asc(notes.id)).all(),
        reminders: (userId: number) =>
            db
                .select()
                .from(reminders)
                .where(eq(reminders.userId, userId))
                .orderBy(asc(reminders.id))
                .all(),
        tabs(userId: number) {
            const groups = db
                .select()
                .from(tabs)
                .where(eq(tabs.userId, userId))
                .orderBy(asc(tabs.id))
                .all();
            const items = db
                .select()
                .from(tabItems)
                .where(
                    inArray(
                        tabItems.tabId,
                        groups.map((group) => group.id),
                    ),
                )
                .orderBy(asc(tabItems.id))
                .all();
            return groups.map((group) => ({
                ...group,
                items: items.filter((item) => item.tabId === group.id),
            }));
        },
    };

    return {
        ...all,
        /** Adds what isn't there yet, all of it or nothing, and counts it. */
        add: (userId: number, data: DataFile, isReserved: (trigger: string) => boolean) =>
            db.transaction((tx) => {
                const added = { bookmarks: 0, actions: 0, notes: 0, tabs: 0, reminders: 0 };
                /** Skips rows that exist already or appear twice in the file. */
                function addNew<T>(
                    section: keyof typeof added,
                    rows: readonly T[],
                    known: Set<string>,
                    keyOf: (row: T) => string,
                    insert: (row: T) => void,
                ) {
                    for (const row of rows) {
                        if (known.has(keyOf(row))) continue;
                        known.add(keyOf(row));
                        insert(row);
                        added[section] += 1;
                    }
                }

                const bookmarkKey = (row: { url: string; title: string }) =>
                    key(row.url, row.title);
                addNew(
                    'bookmarks',
                    data.bookmarks ?? [],
                    new Set(all.bookmarks(userId).map(bookmarkKey)),
                    bookmarkKey,
                    (row) =>
                        tx
                            .insert(bookmarks)
                            .values({ ...row, userId })
                            .run(),
                );
                const noteKey = (row: { title: string; content: string }) =>
                    key(row.title, row.content);
                addNew(
                    'notes',
                    data.notes ?? [],
                    new Set(all.notes(userId).map(noteKey)),
                    noteKey,
                    (row) =>
                        tx
                            .insert(notes)
                            .values({ ...row, userId })
                            .run(),
                );
                const reminderKey = (row: { title: string; dueAt: number }) =>
                    key(row.title, row.dueAt);
                addNew(
                    'reminders',
                    data.reminders ?? [],
                    new Set(all.reminders(userId).map(reminderKey)),
                    reminderKey,
                    (row) =>
                        tx
                            .insert(reminders)
                            .values({ ...row, userId })
                            .run(),
                );
                const triggers = new Set(
                    [...all.actions(userId), ...all.tabs(userId)].map((row) => row.trigger),
                );
                addNew(
                    'actions',
                    (data.actions ?? []).filter((row) => !isReserved(row.trigger)),
                    triggers,
                    (row) => row.trigger,
                    (row) =>
                        tx
                            .insert(actions)
                            .values({ ...row, userId })
                            .run(),
                );
                addNew(
                    'tabs',
                    (data.tabs ?? []).filter((row) => !isReserved(row.trigger)),
                    triggers,
                    (row) => row.trigger,
                    ({ items, ...row }) => {
                        const { id } = tx
                            .insert(tabs)
                            .values({ ...row, userId })
                            .returning()
                            .get();
                        for (const item of items) {
                            tx.insert(tabItems)
                                .values({ ...item, tabId: id })
                                .run();
                        }
                    },
                );
                if (data.preferences) {
                    const { username, lists, ...rest } = data.preferences;
                    const isTaken = tx
                        .select()
                        .from(users)
                        .where(eq(users.username, username))
                        .get();
                    tx.update(users)
                        .set({ ...rest, preferences: lists, ...(!isTaken && { username }) })
                        .where(eq(users.id, userId))
                        .run();
                }
                return added;
            }),
        remove: (userId: number, sections: readonly RemovableSection[]) =>
            db.transaction((tx) => {
                for (const section of sections) {
                    const table = tables[section];
                    tx.delete(table).where(eq(table.userId, userId)).run();
                }
            }),
        removeAccount: (userId: number) => db.delete(users).where(eq(users.id, userId)).run(),
    };
}
