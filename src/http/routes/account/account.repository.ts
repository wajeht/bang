import { eq } from 'drizzle-orm';
import type { Database } from '../../db/index.ts';
import { actions, bookmarks, notes, users } from '../../db/schema.ts';

export function createAccountRepository(db: Database) {
    return {
        /** Nothing may stay hidden once the password is gone. */
        removeHiddenPassword: (userId: number) =>
            db.transaction((tx) => {
                for (const table of [actions, bookmarks, notes]) {
                    tx.update(table).set({ hidden: false }).where(eq(table.userId, userId)).run();
                }
                return tx
                    .update(users)
                    .set({ hiddenPasswordHash: null })
                    .where(eq(users.id, userId))
                    .returning()
                    .get();
            }),
    };
}
