import { escapeLikePattern } from '../../utils/sql-like.js';
import type { Note, Notes, NotesQueryParams, AppContext } from '../../type.js';

export function createNotesRepository(ctx: AppContext): Notes {
    const REGEX_WHITESPACE = /\s+/;
    const ALLOWED_UPDATE_FIELDS = new Set(['title', 'content', 'pinned', 'hidden']);
    const ALLOWED_SORT_KEYS = new Set(['title', 'content', 'created_at', 'pinned', 'hidden']);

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
            contentPreviewBytes,
        }: NotesQueryParams) => {
            // Byte slicing preserves embedded NULs in existing notes.
            const contentColumn =
                contentPreviewBytes == null
                    ? 'content'
                    : ctx.db.raw(
                          'CAST(SUBSTR(CAST(notes.content AS BLOB), 1, ?) AS TEXT) AS content',
                          [contentPreviewBytes],
                      );

            const query = ctx.db.select(
                'id',
                'user_id',
                'pinned',
                'created_at',
                'updated_at',
                'hidden',
                'title',
                contentColumn,
            );

            query.from('notes').where('user_id', user.id);

            if (excludeHidden) {
                query.whereRaw('(hidden = 0 OR hidden IS NULL)');
            }

            if (search) {
                const ftsQuery = ctx.utils.util.buildFtsQuery(search, user.id);

                if (ftsQuery) {
                    query.whereIn('id', ctx.database.findIndexedIds('notes', user.id, ftsQuery));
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

                    // Each term must match either title or content
                    query.where((q: any) => {
                        for (let i = 0; i < searchTerms.length; i++) {
                            const term = searchTerms[i]!;
                            q.andWhere((subQ: any) => {
                                subQ.whereRaw("CAST(title AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ]).orWhereRaw("CAST(content AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ]);
                            });
                        }
                    });
                }
            }

            // Always sort by pinned first (pinned notes at top), then by the requested sort
            query.orderBy('pinned', 'desc');

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(`notes.${sortKey}`, direction);
            } else {
                query.orderBy('created_at', 'desc');
            }

            return ctx.database.paginate(query, {
                perPage,
                currentPage: page,
                isLengthAware,
                countTotal:
                    isLengthAware && excludeHidden && !search
                        ? () => ctx.database.countVisibleRows('notes', user.id)
                        : undefined,
            });
        },

        create: async (note: Note) => {
            if (!note.title || !note.content || !note.user_id) {
                throw new Error('Missing required fields to create a note');
            }

            const [createdNote] = await ctx.db('notes').insert(note).returning('*');

            return createdNote;
        },

        read: async (id: number, userId: number) => {
            const note = await ctx.db
                .select('*')
                .from('notes')
                .where({ id, user_id: userId })
                .first();

            if (!note) {
                return null;
            }

            return note;
        },

        update: async (id: number, userId: number, updates: Partial<Note>) => {
            // Filter to only allowed update fields
            const updateData: Partial<Note> = {};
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

            const [updatedNote] = await ctx
                .db('notes')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            if (!updatedNote) {
                return null;
            }

            return updatedNote;
        },

        delete: async (ids: number[], userId: number) => {
            return ctx.db('notes').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
