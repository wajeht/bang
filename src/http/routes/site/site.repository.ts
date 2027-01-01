import type { Database } from '../../db/index.ts';
import { site } from '../../db/schema.ts';

export type SiteRow = typeof site.$inferSelect;

export function createSiteRepository(db: Database) {
    return {
        get: () => db.select().from(site).get() ?? db.insert(site).values({}).returning().get(),
    };
}
