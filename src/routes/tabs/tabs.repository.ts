import { filterCollection, pickUpdateFields } from '../../db/collection-query.js';
import { escapeLikePattern } from '../../utils/sql-like.js';
import type { Knex } from 'knex';
import type { Tab, TabItem, Tabs, TabsQueryParams, AppContext } from '../../type.js';

export function createTabsRepository(ctx: AppContext): Tabs {
    const REGEX_WHITESPACE = /\s+/;
    const ALLOWED_UPDATE_FIELDS = new Set(['title', 'trigger']);
    const ALLOWED_SORT_KEYS = new Set(['title', 'trigger', 'created_at', 'items_count']);

    return {
        all: async ({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            isLengthAware = true,
        }: TabsQueryParams) => {
            const query = ctx.db<Tab>('tabs');

            query.select('tabs.*');
            query.select(
                ctx.db.raw(
                    '(SELECT COUNT(*) FROM tab_items WHERE tab_items.tab_id = tabs.id) as items_count',
                ),
            );
            query.where('tabs.user_id', user.id);

            if (search) {
                const ftsQuery = ctx.utils.util.buildFtsQuery(search);

                if (ftsQuery) {
                    query.whereIn(
                        'tabs.id',
                        ctx.db
                            .select('rowid')
                            .from('tabs_fts')
                            .whereRaw('tabs_fts MATCH ?', [ftsQuery]),
                    );
                } else {
                    // Split search into terms and escape SQL wildcards
                    const rawTerms = search.toLowerCase().trim().split(REGEX_WHITESPACE);
                    const searchTerms: Array<string> = [];

                    for (const term of rawTerms) {
                        if (term && term.length > 0) {
                            searchTerms.push(escapeLikePattern(term));
                        }
                    }

                    // Each term must match title, trigger, or tab item title/url
                    query.where((q: Knex.QueryBuilder) => {
                        for (const term of searchTerms) {
                            q.andWhere((subQ: Knex.QueryBuilder) => {
                                subQ.whereRaw(String.raw`LOWER(tabs.title) LIKE ? ESCAPE '\'`, [
                                    `%${term}%`,
                                ])
                                    .orWhereRaw(String.raw`LOWER(tabs.trigger) LIKE ? ESCAPE '\'`, [
                                        `%${term}%`,
                                    ])
                                    .orWhereExists((subquery: Knex.QueryBuilder) => {
                                        subquery
                                            .select(ctx.db.raw('1'))
                                            .from('tab_items')
                                            .whereRaw('tab_items.tab_id = tabs.id')
                                            .where((itemBuilder: Knex.QueryBuilder) => {
                                                itemBuilder
                                                    .whereRaw(
                                                        String.raw`LOWER(tab_items.title) LIKE ? ESCAPE '\'`,
                                                        [`%${term}%`],
                                                    )
                                                    .orWhereRaw(
                                                        String.raw`LOWER(tab_items.url) LIKE ? ESCAPE '\'`,
                                                        [`%${term}%`],
                                                    );
                                            });
                                    });
                            });
                        }
                    });
                }
            }

            if (ALLOWED_SORT_KEYS.has(sortKey)) {
                if (sortKey === 'items_count') {
                    query.orderByRaw('items_count ' + direction);
                } else {
                    query.orderBy(`tabs.${sortKey}`, direction);
                }
            } else {
                query.orderBy('tabs.created_at', 'desc');
            }

            const result = await ctx.database.paginate(query, {
                perPage,
                currentPage: page,
                isLengthAware,
            });

            // Fetch tab items for all tabs
            if (result.data.length > 0) {
                // Collect all tab IDs for batch query
                const tabIds: Array<number> = [];

                for (const tab of result.data) {
                    if (tab.id != null) {
                        tabIds.push(tab.id);
                    }
                }

                const itemsQuery = ctx.db('tab_items').whereIn('tab_id', tabIds);

                if (search) {
                    filterCollection(ctx, itemsQuery, search, 'tab_items', ['title', 'url']);
                }

                const allItems = await itemsQuery.orderBy('created_at', 'asc');

                // Group items by tab_id for efficient assignment
                const itemsByTab: Record<number, Array<TabItem>> = {};

                for (const item of allItems) {
                    if (!itemsByTab[item.tab_id]) {
                        itemsByTab[item.tab_id] = [];
                    }

                    itemsByTab[item.tab_id]?.push(item);
                }

                // Assign items to tabs
                for (const tab of result.data) {
                    if (!tab.id) {
                        continue;
                    }

                    tab.items = itemsByTab[tab.id] || [];
                }
            }

            return result;
        },

        create: async (tab: Tab) => {
            if (!tab.title || !tab.trigger || !tab.user_id) {
                throw new Error('Missing required fields to create a tab');
            }

            const [createdTab] = await ctx
                .db('tabs')
                .insert({
                    title: tab.title,
                    trigger: tab.trigger,
                    user_id: tab.user_id,
                })
                .returning('*');

            if (!createdTab) {
                throw new Error('Tab group creation failed');
            }

            return createdTab;
        },

        read: async (id: number, userId: number) => {
            const query = ctx.db<Tab>('tabs');

            query.select('tabs.*');
            query.select(
                ctx.db.raw(
                    '(SELECT COUNT(*) FROM tab_items WHERE tab_items.tab_id = tabs.id) as items_count',
                ),
            );
            query.where({ id, user_id: userId });

            const tab = await query.first();

            if (!tab) {
                return null;
            }

            // Get tab items
            const items = await ctx
                .db('tab_items')
                .where({ tab_id: id })
                .orderBy('created_at', 'asc');

            tab.items = items;

            return tab;
        },

        update: async (id: number, userId: number, updates: Partial<Tab>) => {
            const updateData = pickUpdateFields(updates, ALLOWED_UPDATE_FIELDS);

            const [updatedTab] = await ctx
                .db('tabs')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            return updatedTab ?? null;
        },

        delete: async (ids: Array<number>, userId: number) => {
            return ctx.db('tabs').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
