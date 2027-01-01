import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { actionSorts, ActionChange } from '../../../contracts/actions.ts';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { actions } from '../../db/schema.ts';

export type Action = typeof actions.$inferSelect;

export function createActionsRepository(db: Database) {
    const owned = (userId: number, id: number) =>
        and(eq(actions.id, id), eq(actions.userId, userId));

    return {
        list(userId: number, query: ListQuery<(typeof actionSorts)[number]>) {
            const where = and(
                eq(actions.userId, userId),
                query.hidden ? undefined : eq(actions.hidden, false),
                matches(query.q, [actions.name, actions.trigger, actions.url]),
            );
            const rows = db
                .select()
                .from(actions)
                .where(where)
                .orderBy(...order(query.direction, actions[query.sort], actions.id))
                .limit(query.perPage)
                .offset(offset(query))
                .all();
            const total = db.select({ total: count() }).from(actions).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        get: (userId: number, id: number) =>
            db.select().from(actions).where(owned(userId, id)).get(),
        create: (value: typeof actions.$inferInsert) =>
            db.insert(actions).values(value).returning().get(),
        update: (userId: number, id: number, value: ActionChange) =>
            db.update(actions).set(value).where(owned(userId, id)).returning().get(),
        /** Using an action doesn't count as changing it. */
        markUsed: (id: number) =>
            db
                .update(actions)
                .set({
                    usageCount: sql`${actions.usageCount} + 1`,
                    lastUsedAt: Date.now(),
                    updatedAt: sql`${actions.updatedAt}`,
                })
                .where(eq(actions.id, id))
                .run(),
        remove: (userId: number, ids: number[]) =>
            db
                .delete(actions)
                .where(and(eq(actions.userId, userId), inArray(actions.id, ids)))
                .returning({ id: actions.id })
                .all().length,
    };
}

export type ActionsRepository = ReturnType<typeof createActionsRepository>;
