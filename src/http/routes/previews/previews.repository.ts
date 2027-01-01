import { eq } from 'drizzle-orm';
import { isWebUrl } from '../../../contracts/fields.ts';
import type { Database } from '../../db/index.ts';
import { actions, bookmarks, reminders, tabItems, tabs } from '../../db/schema.ts';

const limit = 500;

/** The pages someone saved, by the list they are in. */
export function createPreviewsRepository(db: Database) {
    const urls = (rows: { url: string }[]) => rows.map(({ url }) => url);
    return {
        actions: (userId: number) =>
            urls(
                db
                    .select({ url: actions.url })
                    .from(actions)
                    .where(eq(actions.userId, userId))
                    .limit(limit)
                    .all(),
            ),
        bookmarks: (userId: number) =>
            urls(
                db
                    .select({ url: bookmarks.url })
                    .from(bookmarks)
                    .where(eq(bookmarks.userId, userId))
                    .limit(limit)
                    .all(),
            ),
        tabs: (userId: number) =>
            urls(
                db
                    .select({ url: tabItems.url })
                    .from(tabItems)
                    .innerJoin(tabs, eq(tabs.id, tabItems.tabId))
                    .where(eq(tabs.userId, userId))
                    .limit(limit)
                    .all(),
            ),
        reminders: (userId: number) =>
            db
                .select({ title: reminders.title, content: reminders.content })
                .from(reminders)
                .where(eq(reminders.userId, userId))
                .limit(limit)
                .all()
                .flatMap(({ title, content }) => [title, content].filter(isWebUrl)),
    };
}
