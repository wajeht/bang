import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../../db/index.ts';
import { apiKeys, loginLinks, logins, users } from '../../db/schema.ts';

export function createAuthRepository(db: Database) {
    return {
        findLogin: (tokenHash: string, now: number) =>
            db
                .select({ user: users, unlockedUntil: logins.unlockedUntil })
                .from(logins)
                .innerJoin(users, eq(users.id, logins.userId))
                .where(and(eq(logins.tokenHash, tokenHash), gt(logins.expiresAt, now)))
                .get(),
        findKeyOwner(keyHash: string, now: number) {
            const key = db
                .update(apiKeys)
                .set({ lastUsedAt: now })
                .where(eq(apiKeys.keyHash, keyHash))
                .returning()
                .get();
            return key && db.select().from(users).where(eq(users.id, key.userId)).get();
        },
        createLink(value: typeof loginLinks.$inferInsert, now: number) {
            db.delete(loginLinks).where(lte(loginLinks.expiresAt, now)).run();
            db.insert(loginLinks).values(value).run();
        },
        /** A link works once. */
        takeLink: (tokenHash: string, now: number) =>
            db
                .delete(loginLinks)
                .where(and(eq(loginLinks.tokenHash, tokenHash), gt(loginLinks.expiresAt, now)))
                .returning()
                .get(),
        createLogin(value: typeof logins.$inferInsert, now: number) {
            db.delete(logins).where(lte(logins.expiresAt, now)).run();
            db.insert(logins).values(value).run();
        },
        unlock: (tokenHash: string, unlockedUntil: number) =>
            db.update(logins).set({ unlockedUntil }).where(eq(logins.tokenHash, tokenHash)).run(),
        removeLogin: (tokenHash: string) =>
            db.delete(logins).where(eq(logins.tokenHash, tokenHash)).run(),
    };
}
