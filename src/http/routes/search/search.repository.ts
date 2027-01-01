import { and, desc, eq, sql, type AnyColumn } from 'drizzle-orm';
import type { Database } from '../../db/index.ts';
import { matches } from '../../db/list.ts';
import { actions, bookmarks, notes, reminders, tabs } from '../../db/schema.ts';

/** More than anyone reads while typing. */
export const suggestionLimit = 50;

export function createSearchRepository(db: Database) {
    /** The closest titles of each kind come first, like in the list they end up in. */
    const closest = (title: AnyColumn, q: string) => [
        desc(sql`instr(lower(${title}), ${q.toLowerCase()}) = 1`),
        sql`length(${title})`,
    ];

    return {
        actions: (userId: number, q: string) =>
            db
                .select({
                    id: actions.id,
                    title: actions.name,
                    detail: actions.url,
                    trigger: actions.trigger,
                })
                .from(actions)
                .where(
                    and(
                        eq(actions.userId, userId),
                        eq(actions.hidden, false),
                        matches(q, [actions.name]),
                    ),
                )
                .orderBy(...closest(actions.name, q))
                .limit(suggestionLimit)
                .all(),
        /** What someone may be about to type. */
        triggers: (userId: number, start: string) =>
            db
                .select({
                    id: actions.id,
                    title: actions.trigger,
                    detail: actions.name,
                    trigger: actions.trigger,
                })
                .from(actions)
                .where(
                    and(
                        eq(actions.userId, userId),
                        eq(actions.hidden, false),
                        sql`instr(${actions.trigger}, ${start.toLowerCase()}) = 1`,
                    ),
                )
                .orderBy(sql`length(${actions.trigger})`, actions.trigger)
                .limit(suggestionLimit)
                .all(),
        bookmarks: (userId: number, q: string) =>
            db
                .select({
                    id: bookmarks.id,
                    title: bookmarks.title,
                    detail: bookmarks.url,
                    pinned: bookmarks.pinned,
                })
                .from(bookmarks)
                .where(
                    and(
                        eq(bookmarks.userId, userId),
                        eq(bookmarks.hidden, false),
                        matches(q, [bookmarks.title]),
                    ),
                )
                .orderBy(desc(bookmarks.pinned), ...closest(bookmarks.title, q))
                .limit(suggestionLimit)
                .all(),
        notes: (userId: number, q: string) =>
            db
                .select({
                    id: notes.id,
                    title: notes.title,
                    detail: sql<string>`substr(${notes.content}, 1, 500)`,
                    pinned: notes.pinned,
                })
                .from(notes)
                .where(
                    and(
                        eq(notes.userId, userId),
                        eq(notes.hidden, false),
                        matches(q, [notes.title, notes.content]),
                    ),
                )
                .orderBy(desc(notes.pinned), ...closest(notes.title, q))
                .limit(suggestionLimit)
                .all(),
        tabs: (userId: number, q: string) =>
            db
                .select({
                    id: tabs.id,
                    title: tabs.title,
                    detail: tabs.trigger,
                    trigger: tabs.trigger,
                })
                .from(tabs)
                .where(and(eq(tabs.userId, userId), matches(q, [tabs.title, tabs.trigger])))
                .orderBy(...closest(tabs.title, q))
                .limit(suggestionLimit)
                .all(),
        reminders: (userId: number, q: string) =>
            db
                .select({
                    id: reminders.id,
                    title: reminders.title,
                    detail: reminders.content,
                })
                .from(reminders)
                .where(
                    and(
                        eq(reminders.userId, userId),
                        matches(q, [reminders.title, reminders.content]),
                    ),
                )
                .orderBy(...closest(reminders.title, q))
                .limit(suggestionLimit)
                .all(),
    };
}
