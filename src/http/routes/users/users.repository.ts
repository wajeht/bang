import { and, asc, count, eq, inArray, isNull, lt } from 'drizzle-orm';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import type { userSorts } from '../../../contracts/users.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { users } from '../../db/schema.ts';

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export function createUsersRepository(db: Database) {
    return {
        list(query: ListQuery<(typeof userSorts)[number]>) {
            const where = matches(query.q, [users.username, users.email]);
            const rows = db
                .select()
                .from(users)
                .where(where)
                .orderBy(...order(query.direction, users[query.sort], users.id))
                .limit(query.perPage)
                .offset(offset(query))
                .all();
            const total = db.select({ total: count() }).from(users).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        removeMembers: (ids: number[]) =>
            db
                .delete(users)
                .where(and(inArray(users.id, ids), eq(users.isAdmin, false)))
                .returning({ id: users.id })
                .all().length,
        get: (id: number) => db.select().from(users).where(eq(users.id, id)).get(),
        findByEmail: (email: string) => db.select().from(users).where(eq(users.email, email)).get(),
        findByUsername: (username: string) =>
            db.select().from(users).where(eq(users.username, username)).get(),
        unverifiedSince: (createdBefore: number) =>
            db
                .select()
                .from(users)
                .where(and(isNull(users.verifiedAt), lt(users.createdAt, createdBefore)))
                .orderBy(asc(users.id))
                .all(),
        create: (value: NewUser) => db.insert(users).values(value).returning().get(),
        update: (id: number, value: Partial<NewUser>) =>
            db.update(users).set(value).where(eq(users.id, id)).returning().get(),
    };
}

export type UsersRepository = ReturnType<typeof createUsersRepository>;
