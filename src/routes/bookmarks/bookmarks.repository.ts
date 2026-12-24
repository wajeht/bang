import { filterCollection, pickUpdateFields } from '../../db/collection-query.js';
import type { Knex } from 'knex';
import type { Bookmark, Bookmarks, BookmarksQueryParams, AppContext } from '../../type.js';

export function createBookmarksRepository(ctx: AppContext): Bookmarks {
    const ALLOWED_UPDATE_FIELDS = new Set(['title', 'url', 'pinned', 'hidden']);
    const ALLOWED_SORT_KEYS = new Set(['title', 'url', 'created_at', 'pinned', 'hidden']);

    return {
        all: async ({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            excludeHidden = false,
            isLengthAware = true,
        }: BookmarksQueryParams) => {
            const query = ctx.db.select(
                'id',
                'user_id',
                'pinned',
                'created_at',
                'updated_at',
                'hidden',
                'title',
                'url',
            );

            query.from('bookmarks').where('user_id', user.id);

            if (excludeHidden) {
                query.where((q: Knex.QueryBuilder) => {
                    q.where('hidden', false).orWhereNull('hidden');
                });
            }

            if (search) {
                filterCollection(ctx, query, search, 'bookmarks', ['title', 'url']);
            }

            // Always sort by pinned first (pinned bookmarks at top), then by the requested sort
            query.orderBy('pinned', 'desc');

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(sortKey, direction);
            } else {
                query.orderBy('created_at', 'desc');
            }

            return ctx.database.paginate(query, { perPage, currentPage: page, isLengthAware });
        },

        create: async (bookmark: Bookmark) => {
            if (!bookmark.title || !bookmark.url || !bookmark.user_id) {
                throw new Error('Missing required fields to create a bookmark');
            }

            const [createdBookmark] = await ctx.db('bookmarks').insert(bookmark).returning('*');

            if (!createdBookmark) {
                throw new Error('Bookmark creation failed');
            }

            return createdBookmark;
        },

        read: async (id: number, userId: number) => {
            const bookmark = await ctx.db
                .select('*')
                .from('bookmarks')
                .where({ id, user_id: userId })
                .first();

            return bookmark ?? null;
        },

        update: async (id: number, userId: number, updates: Partial<Bookmark>) => {
            const updateData = pickUpdateFields(updates, ALLOWED_UPDATE_FIELDS);

            const [updatedBookmark] = await ctx
                .db('bookmarks')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            return updatedBookmark ?? null;
        },

        delete: async (ids: Array<number>, userId: number) => {
            return ctx.db('bookmarks').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
