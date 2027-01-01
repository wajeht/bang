import { and, asc, count, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import type { reminderSorts } from '../../../contracts/reminders.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { reminders, users } from '../../db/schema.ts';

export type Reminder = typeof reminders.$inferSelect;
type Change = Partial<Pick<Reminder, 'title' | 'content' | 'frequency' | 'dueAt'>>;

export function createRemindersRepository(db: Database) {
    const owned = (userId: number, id: number) =>
        and(eq(reminders.id, id), eq(reminders.userId, userId));

    return {
        list(userId: number, query: ListQuery<(typeof reminderSorts)[number]>) {
            const where = and(
                eq(reminders.userId, userId),
                matches(query.q, [reminders.title, reminders.content, reminders.frequency]),
            );
            const rows = db
                .select()
                .from(reminders)
                .where(where)
                .orderBy(...order(query.direction, reminders[query.sort], reminders.id))
                .limit(query.perPage)
                .offset(offset(query))
                .all();
            const total = db.select({ total: count() }).from(reminders).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        recurring: (userId: number) =>
            db
                .select()
                .from(reminders)
                .where(and(eq(reminders.userId, userId), isNotNull(reminders.frequency)))
                .all(),
        /** Together with the people to remind. */
        due: (until: number) =>
            db
                .select({ reminder: reminders, user: users })
                .from(reminders)
                .innerJoin(users, eq(users.id, reminders.userId))
                .where(lte(reminders.dueAt, until))
                .orderBy(asc(users.id), asc(reminders.createdAt), asc(reminders.id))
                .all(),
        get: (userId: number, id: number) =>
            db.select().from(reminders).where(owned(userId, id)).get(),
        create: (value: typeof reminders.$inferInsert) =>
            db.insert(reminders).values(value).returning().get(),
        update: (userId: number, id: number, value: Change) =>
            db.update(reminders).set(value).where(owned(userId, id)).returning().get(),
        remove: (userId: number, ids: number[]) =>
            db
                .delete(reminders)
                .where(and(eq(reminders.userId, userId), inArray(reminders.id, ids)))
                .returning({ id: reminders.id })
                .all().length,
    };
}

export type RemindersRepository = ReturnType<typeof createRemindersRepository>;
