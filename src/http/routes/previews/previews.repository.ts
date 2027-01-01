import { eq, gt, type SQL } from 'drizzle-orm';
import { isWebUrl } from '../../../contracts/fields.ts';
import type { Database } from '../../db/index.ts';
import { actions, bookmarks, reminders, tabItems, tabs } from '../../db/schema.ts';

/** The pages people saved, by the list they are in. */
export function createPreviewsRepository(db: Database) {
    const urls = (rows: { url: string }[]) => rows.map(({ url }) => url);
    const read = {
        actions: (where: SQL) =>
            urls(db.select({ url: actions.url }).from(actions).where(where).all()),
        bookmarks: (where: SQL) =>
            urls(db.select({ url: bookmarks.url }).from(bookmarks).where(where).all()),
        tabs: (where: SQL) =>
            urls(
                db
                    .select({ url: tabItems.url })
                    .from(tabItems)
                    .innerJoin(tabs, eq(tabs.id, tabItems.tabId))
                    .where(where)
                    .all(),
            ),
        reminders: (where: SQL) =>
            db
                .select({ title: reminders.title, content: reminders.content })
                .from(reminders)
                .where(where)
                .all()
                .flatMap(({ title, content }) => [title, content].filter(isWebUrl)),
    };
    return {
        actions: (userId: number) => read.actions(eq(actions.userId, userId)),
        bookmarks: (userId: number) => read.bookmarks(eq(bookmarks.userId, userId)),
        tabs: (userId: number) => read.tabs(eq(tabs.userId, userId)),
        reminders: (userId: number) => read.reminders(eq(reminders.userId, userId)),
        /** Everyone's pages that were added or changed since then. */
        changedSince: (time: number) =>
            Array.from(
                new Set([
                    ...read.bookmarks(gt(bookmarks.updatedAt, time)),
                    ...read.actions(gt(actions.updatedAt, time)),
                    ...read.tabs(gt(tabItems.updatedAt, time)),
                    ...read.reminders(gt(reminders.updatedAt, time)),
                ]),
            ),
    };
}
