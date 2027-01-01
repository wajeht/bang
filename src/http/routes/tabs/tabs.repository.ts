import { and, asc, count, eq, exists, inArray, sql } from 'drizzle-orm';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import type { TabInput, TabItemInput, tabSorts } from '../../../contracts/tabs.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { tabItems, tabs } from '../../db/schema.ts';

export type Tab = typeof tabs.$inferSelect;
export type TabItem = typeof tabItems.$inferSelect;

export function createTabsRepository(db: Database) {
    const owned = (userId: number, id: number) => and(eq(tabs.id, id), eq(tabs.userId, userId));
    const itemOf = (tabId: number, id: number) =>
        and(eq(tabItems.id, id), eq(tabItems.tabId, tabId));
    const itemCount = sql<number>`(select count(*) from ${tabItems} where ${tabItems.tabId} = ${tabs}.${sql.identifier('id')})`;
    const sorts = {
        createdAt: tabs.createdAt,
        title: tabs.title,
        trigger: tabs.trigger,
        itemCount,
    };

    function itemsOf(ids: number[], q = '') {
        return db
            .select()
            .from(tabItems)
            .where(and(inArray(tabItems.tabId, ids), matches(q, [tabItems.title, tabItems.url])))
            .orderBy(asc(tabItems.createdAt), asc(tabItems.id))
            .all();
    }
    /** An edited item also counts as a change of its group. */
    function touch(tx: Pick<Database, 'update'>, id: number) {
        tx.update(tabs).set({ updatedAt: Date.now() }).where(eq(tabs.id, id)).run();
    }

    return {
        /** A search also looks at the pages inside, and shows the ones it finds. */
        list(userId: number, query: ListQuery<(typeof tabSorts)[number]>) {
            const where = and(
                eq(tabs.userId, userId),
                matches(query.q, [tabs.title, tabs.trigger], (word) =>
                    exists(
                        db
                            .select({ id: tabItems.id })
                            .from(tabItems)
                            .where(
                                and(
                                    eq(tabItems.tabId, tabs.id),
                                    matches(word, [tabItems.title, tabItems.url]),
                                ),
                            ),
                    ),
                ),
            );
            const groups = db
                .select()
                .from(tabs)
                .where(where)
                .orderBy(...order(query.direction, sorts[query.sort], tabs.id))
                .limit(query.perPage)
                .offset(offset(query))
                .all();
            const ids = groups.map((group) => group.id);
            const all = itemsOf(ids);
            const found = new Set(itemsOf(ids, query.q).map((item) => item.id));
            const rows = groups.map((group) => {
                const items = all.filter((item) => item.tabId === group.id);
                const hits = items.filter((item) => found.has(item.id));
                return {
                    ...group,
                    itemCount: items.length,
                    items: hits.length > 0 ? hits : items,
                };
            });
            const total = db.select({ total: count() }).from(tabs).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        get(userId: number, id: number) {
            const group = db.select().from(tabs).where(owned(userId, id)).get();
            return group && { ...group, items: itemsOf([id]) };
        },
        create: (value: typeof tabs.$inferInsert) =>
            db.insert(tabs).values(value).returning().get(),
        update: (userId: number, id: number, value: Partial<TabInput>) =>
            db.update(tabs).set(value).where(owned(userId, id)).returning().get(),
        remove: (userId: number, ids: number[]) =>
            db
                .delete(tabs)
                .where(and(eq(tabs.userId, userId), inArray(tabs.id, ids)))
                .returning({ id: tabs.id })
                .all().length,
        addItem: (tabId: number, value: TabItemInput) =>
            db.transaction((tx) => {
                touch(tx, tabId);
                return tx
                    .insert(tabItems)
                    .values({ ...value, tabId })
                    .returning()
                    .get();
            }),
        updateItem: (tabId: number, id: number, value: Partial<TabItemInput>) =>
            db.transaction((tx) => {
                touch(tx, tabId);
                return tx.update(tabItems).set(value).where(itemOf(tabId, id)).returning().get();
            }),
        removeItem: (tabId: number, id: number) =>
            db.transaction((tx) => {
                touch(tx, tabId);
                return tx
                    .delete(tabItems)
                    .where(itemOf(tabId, id))
                    .returning({ id: tabItems.id })
                    .get();
            }),
    };
}

export type TabsRepository = ReturnType<typeof createTabsRepository>;
