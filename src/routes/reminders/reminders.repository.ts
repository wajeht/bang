import { filterCollection, pickUpdateFields } from '../../db/collection-query.js';
import type { Reminder, Reminders, RemindersQueryParams, AppContext } from '../../type.js';

export function createRemindersRepository(ctx: AppContext): Reminders {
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
                filterCollection(ctx, query, search, 'reminders', [
                    'title',
                    'content',
                    'frequency',
                ]);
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

            if (!createdReminder) {
                throw new Error('Reminder creation failed');
            }

            return createdReminder;
        },

        read: async (id: number, userId: number) => {
            const reminder = await ctx.db
                .select('*')
                .from('reminders')
                .where({ id, user_id: userId })
                .first();

            return reminder ?? null;
        },

        update: async (id: number, userId: number, updates: Partial<Reminder>) => {
            const updateData = pickUpdateFields(updates, ALLOWED_UPDATE_FIELDS);

            const [updatedReminder] = await ctx
                .db('reminders')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            return updatedReminder ?? null;
        },

        delete: async (ids: Array<number>, userId: number) => {
            return ctx.db('reminders').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
