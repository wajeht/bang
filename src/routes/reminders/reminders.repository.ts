import { escapeLikePattern } from '../../utils/sql-like.js';
import type { Reminder, Reminders, RemindersQueryParams, AppContext } from '../../type.js';

export function createRemindersRepository(ctx: AppContext): Reminders {
    const REGEX_WHITESPACE = /\s+/;
    const ALLOWED_SORT_KEYS = new Set(['title', 'content', 'due_date', 'frequency', 'created_at']);

    const ALLOWED_UPDATE_FIELDS = new Set([
        'title',
        'content',
        'due_date',
        'frequency',
        'reminder_type',
    ]);

    return {
        all: async ({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            isLengthAware = true,
        }: RemindersQueryParams) => {
            const query = ctx.db.select(
                'id',
                'user_id',
                'reminder_type',
                'frequency',
                'created_at',
                'updated_at',
                'title',
                'content',
                'due_date',
            );

            query.from('reminders').where('user_id', user.id);

            if (search) {
                const ftsQuery = ctx.utils.util.buildFtsQuery(search, user.id);

                if (ftsQuery) {
                    query.whereIn(
                        'id',
                        ctx.db
                            .select('rowid')
                            .from('reminders_fts')
                            .whereRaw('reminders_fts MATCH ?', [ftsQuery]),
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

                    // Each term must match title, content, or frequency
                    query.where((q: any) => {
                        for (let i = 0; i < searchTerms.length; i++) {
                            const term = searchTerms[i]!;
                            q.andWhere((subQ: any) => {
                                subQ.whereRaw("CAST(title AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ])
                                    .orWhereRaw("CAST(content AS TEXT) LIKE ? ESCAPE '\\'", [
                                        `%${term}%`,
                                    ])
                                    .orWhereRaw("CAST(frequency AS TEXT) LIKE ? ESCAPE '\\'", [
                                        `%${term}%`,
                                    ]);
                            });
                        }
                    });
                }
            }

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                query.orderBy(sortKey, direction);
            } else {
                query.orderBy('due_date', 'asc');
            }

            return ctx.database.paginate(query, { perPage, currentPage: page, isLengthAware });
        },

        create: async (reminder: Reminder) => {
            if (!reminder.title || !reminder.user_id || !reminder.reminder_type) {
                throw new Error('Missing required fields to create a reminder');
            }

            const [createdReminder] = await ctx.db('reminders').insert(reminder).returning('*');

            return createdReminder;
        },

        read: async (id: number, userId: number) => {
            const reminder = await ctx.db
                .select('*')
                .from('reminders')
                .where({ id, user_id: userId })
                .first();

            if (!reminder) {
                return null;
            }

            return reminder;
        },

        update: async (id: number, userId: number, updates: Partial<Reminder>) => {
            // Filter to only allowed update fields
            const updateData: Partial<Reminder> = {};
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

            const [updatedReminder] = await ctx
                .db('reminders')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            if (!updatedReminder) {
                return null;
            }

            return updatedReminder;
        },

        delete: async (ids: number[], userId: number) => {
            return ctx.db('reminders').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
