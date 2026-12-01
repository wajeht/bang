import { escapeLikePattern } from '../../utils/sql-like.js';
import type { Bookmark, Bookmarks, BookmarksQueryParams, AppContext } from '../../type.js';

export function createBookmarksRepository(ctx: AppContext): Bookmarks {
    const REGEX_WHITESPACE = /\s+/;
    const ALLOWED_UPDATE_FIELDS = new Set(['title', 'url', 'pinned', 'hidden']);
    const ALLOWED_SORT_KEYS = new Set(['title', 'url', 'created_at', 'pinned', 'hidden']);

    async function countVisibleBookmarks(userId: number) {
        // The two disjoint index ranges avoid the row-ID deduplication in an OR count.
        const [row] = await ctx.db.raw<Array<{ total: number }>>(
            `SELECT (SELECT COUNT(*) FROM bookmarks WHERE user_id = ? AND hidden = 0)
                  + (SELECT COUNT(*) FROM bookmarks WHERE user_id = ? AND hidden IS NULL) AS total`,
            [userId, userId],
        );

        return row?.total ?? 0;
    }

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
                query.where((q: any) => {
                    q.where('hidden', false).orWhereNull('hidden');
                });
            }

            if (search) {
                const ftsQuery = ctx.utils.util.buildFtsQuery(search, user.id);

                if (ftsQuery) {
                    query.whereIn(
                        'id',
                        ctx.db
                            .select('rowid')
                            .from('bookmarks_fts')
                            .whereRaw('bookmarks_fts MATCH ?', [ftsQuery]),
                    );
                } else {
                    // Split search into terms and escape SQL wildcards
                    const rawTerms = search.toLowerCase().trim().split(REGEX_WHITESPACE);
                    const searchTerms: string[] = [];

                    for (let i = 0; i < rawTerms.length; i++) {
                        const term = rawTerms[i];

                        if (term && term.length > 0) {
                            searchTerms.push(escapeLikePattern(term));
                        }
                    }

                    // Each term must match either title or url
                    query.where((q: any) => {
                        for (let i = 0; i < searchTerms.length; i++) {
                            const term = searchTerms[i]!;
                            q.andWhere((subQ: any) => {
                                subQ.whereRaw("CAST(title AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ]).orWhereRaw("CAST(url AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ]);
                            });
                        }
                    });
                }
            }

            // Always sort by pinned first (pinned bookmarks at top), then by the requested sort
            query.orderBy('pinned', 'desc');

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(sortKey, direction);
            } else {
                query.orderBy('created_at', 'desc');
            }

            return ctx.database.paginate(query, {
                perPage,
                currentPage: page,
                isLengthAware,
                countTotal:
                    isLengthAware && excludeHidden && !search
                        ? () => countVisibleBookmarks(user.id)
                        : undefined,
            });
        },

        create: async (bookmark: Bookmark) => {
            if (!bookmark.title || !bookmark.url || !bookmark.user_id) {
                throw new Error('Missing required fields to create a bookmark');
            }

            const [createdBookmark] = await ctx.db('bookmarks').insert(bookmark).returning('*');

            return createdBookmark;
        },

        read: async (id: number, userId: number) => {
            const bookmark = await ctx.db
                .select('*')
                .from('bookmarks')
                .where({ id, user_id: userId })
                .first();

            if (!bookmark) {
                return null;
            }

            return bookmark;
        },

        update: async (id: number, userId: number, updates: Partial<Bookmark>) => {
            // Filter to only allowed update fields
            const updateData: Partial<Bookmark> = {};
            const entries = Object.entries(updates);

            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];

                if (!entry) continue;
                const [key, value] = entry;

                if (ALLOWED_UPDATE_FIELDS.has(key)) {
                    Object.assign(updateData, { [key]: value });
                }
            }

            if (Object.keys(updateData).length === 0) {
                throw new Error('No valid fields provided for update');
            }

            const [updatedBookmark] = await ctx
                .db('bookmarks')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            if (!updatedBookmark) {
                return null;
            }

            return updatedBookmark;
        },

        delete: async (ids: number[], userId: number) => {
            return ctx.db('bookmarks').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
