import { and, asc, count, eq, inArray } from 'drizzle-orm';
import type { BookmarkChange, bookmarkSorts } from '../../../contracts/bookmarks.ts';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { bookmarks } from '../../db/schema.ts';

export type Bookmark = typeof bookmarks.$inferSelect;

export function createBookmarksRepository(db: Database) {
    const owned = (userId: number, id: number) =>
        and(eq(bookmarks.id, id), eq(bookmarks.userId, userId));

    return {
        /** Pinned ones always come first. */
        list(userId: number, query: ListQuery<(typeof bookmarkSorts)[number]>) {
            const where = and(
                eq(bookmarks.userId, userId),
                query.hidden ? undefined : eq(bookmarks.hidden, false),
                matches(query.q, [bookmarks.title, bookmarks.url]),
            );
            const rows = db
                .select()
                .from(bookmarks)
                .where(where)
                .orderBy(
                    ...order('desc', bookmarks.pinned),
                    ...order(query.direction, bookmarks[query.sort], bookmarks.id),
                )
                .limit(query.perPage)
                .offset(offset(query))
                .all();
            const total = db.select({ total: count() }).from(bookmarks).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        all: (userId: number) =>
            db
                .select()
                .from(bookmarks)
                .where(eq(bookmarks.userId, userId))
                .orderBy(asc(bookmarks.id))
                .all(),
        get: (userId: number, id: number) =>
            db.select().from(bookmarks).where(owned(userId, id)).get(),
        findByUrl: (userId: number, url: string, title?: string) =>
            db
                .select()
                .from(bookmarks)
                .where(
                    and(
                        eq(bookmarks.userId, userId),
                        eq(bookmarks.url, url),
                        title ? eq(bookmarks.title, title) : undefined,
                    ),
                )
                .get(),
        create: (value: typeof bookmarks.$inferInsert) =>
            db.insert(bookmarks).values(value).returning().get(),
        update: (userId: number, id: number, value: BookmarkChange) =>
            db.update(bookmarks).set(value).where(owned(userId, id)).returning().get(),
        remove: (userId: number, ids: number[]) =>
            db
                .delete(bookmarks)
                .where(and(eq(bookmarks.userId, userId), inArray(bookmarks.id, ids)))
                .returning({ id: bookmarks.id })
                .all().length,
    };
}

export type BookmarksRepository = ReturnType<typeof createBookmarksRepository>;
