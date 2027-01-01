import type { Database } from '../../db/index.ts';
import type { SiteChange } from '../../../contracts/site.ts';
import { site } from '../../db/schema.ts';

export type SiteRow = typeof site.$inferSelect;

export function createSiteRepository(db: Database) {
    const get = () => db.select().from(site).get() ?? db.insert(site).values({}).returning().get();
    return {
        get,
        update(change: SiteChange) {
            get();
            return db.update(site).set(change).returning().get();
        },
    };
}
