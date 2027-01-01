import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../../db/index.ts';
import { apiKeys } from '../../db/schema.ts';

const visible = {
    id: apiKeys.id,
    name: apiKeys.name,
    ending: apiKeys.ending,
    lastUsedAt: apiKeys.lastUsedAt,
    createdAt: apiKeys.createdAt,
};

export function createApiKeysRepository(db: Database) {
    return {
        list: (userId: number) =>
            db
                .select(visible)
                .from(apiKeys)
                .where(eq(apiKeys.userId, userId))
                .orderBy(desc(apiKeys.id))
                .all(),
        create: (value: typeof apiKeys.$inferInsert) =>
            db.insert(apiKeys).values(value).returning(visible).get(),
        remove: (userId: number, id: number) =>
            db
                .delete(apiKeys)
                .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)))
                .returning({ id: apiKeys.id })
                .get(),
    };
}
