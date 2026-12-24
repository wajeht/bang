import { filterCollection, pickUpdateFields } from '../../db/collection-query.js';
import type { Note, Notes, NotesQueryParams, AppContext } from '../../type.js';

export function createNotesRepository(ctx: AppContext): Notes {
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
        }: NotesQueryParams) => {
            const query = ctx.db.select(
                'id',
                'user_id',
                'pinned',
                'created_at',
                'updated_at',
                'hidden',
                'title',
                'content',
            );

            query.from('notes').where('user_id', user.id);

            if (excludeHidden) {
                query.whereRaw('(hidden = 0 OR hidden IS NULL)');
            }

            if (search) {
                filterCollection(ctx, query, search, 'notes', ['title', 'content']);
            }

            // Always sort by pinned first (pinned notes at top), then by the requested sort
            query.orderBy('pinned', 'desc');

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(sortKey, direction);
            } else {
                query.orderBy('created_at', 'desc');
            }

            return ctx.database.paginate(query, { perPage, currentPage: page, isLengthAware });
        },

        create: async (note: Note) => {
            if (!note.title || !note.content || !note.user_id) {
                throw new Error('Missing required fields to create a note');
            }

            const [createdNote] = await ctx.db('notes').insert(note).returning('*');

            if (!createdNote) {
                throw new Error('Note creation failed');
            }

            return createdNote;
        },

        read: async (id: number, userId: number) => {
            const note = await ctx.db
                .select('*')
                .from('notes')
                .where({ id, user_id: userId })
                .first();

            return note ?? null;
        },

        update: async (id: number, userId: number, updates: Partial<Note>) => {
            const updateData = pickUpdateFields(updates, ALLOWED_UPDATE_FIELDS);

            const [updatedNote] = await ctx
                .db('notes')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            return updatedNote ?? null;
        },

        delete: async (ids: Array<number>, userId: number) => {
            return ctx.db('notes').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
