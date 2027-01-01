import { eq } from 'drizzle-orm';
import type { Database } from '../../db/index.ts';
import { users } from '../../db/schema.ts';

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export function createUsersRepository(db: Database) {
    return {
        get: (id: number) => db.select().from(users).where(eq(users.id, id)).get(),
        findByEmail: (email: string) => db.select().from(users).where(eq(users.email, email)).get(),
        findByUsername: (username: string) =>
            db.select().from(users).where(eq(users.username, username)).get(),
        create: (value: NewUser) => db.insert(users).values(value).returning().get(),
        update: (id: number, value: Partial<NewUser>) =>
            db.update(users).set(value).where(eq(users.id, id)).returning().get(),
    };
}

export type UsersRepository = ReturnType<typeof createUsersRepository>;
