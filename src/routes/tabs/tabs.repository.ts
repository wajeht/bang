import { escapeLikePattern } from '../../utils/sql-like.js';
import type { Tab, Tabs, TabsQueryParams, AppContext } from '../../type.js';

const TAB_SEARCH_RANGE_LIMIT = 128;

const TAB_ITEM_SEARCH_RANGE_WIDTH = 16384;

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
            includeItems = true,
            includeItemCount = false,
        }: TabsQueryParams) => {
            const query = ctx.db<Tab, Tab[]>('tabs').where('tabs.user_id', user.id);
            query.select(
                'tabs.id',
                'tabs.user_id',
                'tabs.created_at',
                'tabs.updated_at',
                'tabs.title',
                'tabs.trigger',
            );

            if (includeItems || includeItemCount || sortKey === 'items_count') {
                query.select(
                    ctx.db.raw(
                        '(SELECT COUNT(*) FROM tab_items WHERE tab_items.tab_id = tabs.id) as items_count',
                    ),
                );
            }

            const ftsQuery = search ? ctx.utils.util.buildFtsQuery(search) : null;

            if (search) {
                if (ftsQuery) {
                    // Bound the FTS scan for small accounts without scanning every ID in a large one.
                    query.whereRaw(
                        `tabs.id IN (WITH owned_tab_range AS MATERIALIZED (
                            SELECT MIN(id) AS first_id, MAX(id) AS last_id, COUNT(*) AS size
                            FROM (SELECT id FROM tabs WHERE user_id = :owner LIMIT :sampleSize)
                        )
                        SELECT candidate.id FROM owned_tab_range
                        CROSS JOIN tabs_fts
                        JOIN tabs AS candidate ON candidate.id = tabs_fts.rowid
                        WHERE owned_tab_range.size BETWEEN 1 AND :rangeLimit
                            AND tabs_fts MATCH :match
                            AND tabs_fts.rowid BETWEEN owned_tab_range.first_id AND owned_tab_range.last_id
                            AND candidate.user_id = :owner
                        UNION ALL
                        SELECT candidate.id FROM owned_tab_range
                        CROSS JOIN tabs_fts
                        JOIN tabs AS candidate ON candidate.id = tabs_fts.rowid
                        WHERE owned_tab_range.size > :rangeLimit
                            AND tabs_fts MATCH :match
                            AND candidate.user_id = :owner)`,
                        {
                            owner: user.id,
                            match: ftsQuery,
                            rangeLimit: TAB_SEARCH_RANGE_LIMIT,
                            sampleSize: TAB_SEARCH_RANGE_LIMIT + 1,
                        },
                    );
                } else {
                    // Split search into terms and escape SQL wildcards
                    const rawTerms = search.toLowerCase().trim().split(REGEX_WHITESPACE);
                    const searchTerms: string[] = [];

                    for (let i = 0; i < rawTerms.length; i++) {
                        const term = rawTerms[i];

                        if (term && term.length > 0) {
                            searchTerms.push(escapeLikePattern(term));
                        }
                    }

                    // Each term must match title, trigger, or tab item title/url
                    query.where((q: any) => {
                        for (let i = 0; i < searchTerms.length; i++) {
                            const term = searchTerms[i]!;
                            q.andWhere((subQ: any) => {
                                subQ.whereRaw("CAST(tabs.title AS TEXT) LIKE ? ESCAPE '\\'", [
                                    `%${term}%`,
                                ])
                                    .orWhereRaw("CAST(tabs.trigger AS TEXT) LIKE ? ESCAPE '\\'", [
                                        `%${term}%`,
                                    ])
                                    .orWhereExists((subquery: any) => {
                                        subquery
                                            .select(ctx.db.raw('1'))
                                            .from('tab_items')
                                            .whereRaw('tab_items.tab_id = tabs.id')
                                            .where((itemBuilder: any) => {
                                                itemBuilder
                                                    .whereRaw(
                                                        "CAST(tab_items.title AS TEXT) LIKE ? ESCAPE '\\'",
                                                        [`%${term}%`],
                                                    )
                                                    .orWhereRaw(
                                                        "CAST(tab_items.url AS TEXT) LIKE ? ESCAPE '\\'",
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
            if (includeItems && result.data.length > 0) {
                // Collect all tab IDs for batch query
                const tabIds: number[] = [];

                for (let i = 0; i < result.data.length; i++) {
                    const tab = result.data[i];

                    if (tab?.id == null) continue;

                    tabIds.push(tab.id);
                }

                let itemsQuery = ctx.db
                    .select(
                        'tab_items.id',
                        'tab_items.tab_id',
                        'tab_items.created_at',
                        'tab_items.updated_at',
                        'tab_items.title',
                        'tab_items.url',
                    )
                    .from('tab_items')
                    .whereIn('tab_items.tab_id', tabIds);

                if (search) {
                    if (ftsQuery) {
                        itemsQuery.whereRaw('tab_items_fts MATCH ?', [ftsQuery]);

                        if (tabIds.length <= TAB_SEARCH_RANGE_LIMIT) {
                            // Each group can look up its first and last link through the tab ID index.
                            const bounds = ctx
                                .db('tabs')
                                .whereIn('id', tabIds)
                                .select(
                                    ctx.db.raw(`
                                    MIN((SELECT MIN(id) FROM tab_items WHERE tab_id = tabs.id)) AS first_id,
                                    MAX((SELECT MAX(id) FROM tab_items WHERE tab_id = tabs.id)) AS last_id
                                `),
                                );

                            const matches = itemsQuery
                                .from('tab_item_range')
                                .joinRaw('CROSS JOIN tab_items_fts')
                                .joinRaw(
                                    'CROSS JOIN tab_items ON tab_items_fts.rowid = tab_items.id',
                                );

                            // Wide ranges still use a single unrestricted FTS scan.
                            itemsQuery = ctx.db
                                .withMaterialized('tab_item_range', bounds)
                                .unionAll([
                                    matches
                                        .clone()
                                        .whereRaw('last_id - first_id <= ?', [
                                            TAB_ITEM_SEARCH_RANGE_WIDTH,
                                        ])
                                        .whereRaw(
                                            'tab_items_fts.rowid BETWEEN first_id AND last_id',
                                        ),
                                    matches.whereRaw('last_id - first_id > ?', [
                                        TAB_ITEM_SEARCH_RANGE_WIDTH,
                                    ]),
                                ]);
                        } else {
                            itemsQuery.join('tab_items_fts', 'tab_items_fts.rowid', 'tab_items.id');
                        }
                    } else {
                        const rawTerms = search.toLowerCase().trim().split(REGEX_WHITESPACE);

                        for (const term of rawTerms) {
                            if (!term) continue;
                            const pattern = `%${escapeLikePattern(term)}%`;
                            itemsQuery = itemsQuery.andWhere((builder) => {
                                builder
                                    .whereRaw("CAST(tab_items.title AS TEXT) LIKE ? ESCAPE '\\'", [
                                        pattern,
                                    ])
                                    .orWhereRaw("CAST(tab_items.url AS TEXT) LIKE ? ESCAPE '\\'", [
                                        pattern,
                                    ]);
                            });
                        }
                    }
                }

                // Each group only uses the ordering of its own links.
                if (!search) itemsQuery.orderBy('tab_items.tab_id', 'asc');

                const allItems = await itemsQuery.orderBy('tab_items.created_at', 'asc');

                // Group items by tab_id for efficient assignment
                const itemsByTab: Record<number, any[]> = {};

                for (let i = 0; i < allItems.length; i++) {
                    const item = allItems[i]!;

                    if (!itemsByTab[item.tab_id]) itemsByTab[item.tab_id] = [];
                    itemsByTab[item.tab_id]!.push(item);
                }

                // Assign items to tabs
                for (let i = 0; i < result.data.length; i++) {
                    const tab = result.data[i];

                    if (!tab?.id) continue;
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

            return createdTab;
        },

        read: async (id: number, userId: number) => {
            const tab = await ctx.db
                .select('tabs.*')
                .select(
                    ctx.db.raw(
                        '(SELECT COUNT(*) FROM tab_items WHERE tab_items.tab_id = tabs.id) as items_count',
                    ),
                )
                .from('tabs')
                .where({ 'tabs.id': id, 'tabs.user_id': userId })
                .first();

            if (!tab) {
                return null;
            }

            // Get tab items
            const items = await ctx
                .db('tab_items')
                .select('*')
                .where({ tab_id: id })
                .orderBy('created_at', 'asc');

            tab.items = items;

            return tab;
        },

        update: async (id: number, userId: number, updates: Partial<Tab>) => {
            // Filter to only allowed update fields
            const updateData: Partial<Tab> = {};
            const entries = Object.entries(updates);

            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];

                if (!entry) continue;
                const [key, value] = entry;

                if (ALLOWED_UPDATE_FIELDS.has(key)) {
                    Object.assign(updateData, { [key]: value });
                }
            }

            if (Object.keys(updateData).length === 0) {
                throw new Error('No valid fields provided for update');
            }

            const [updatedTab] = await ctx
                .db('tabs')
                .where({ id, user_id: userId })
                .update(updateData)
                .returning('*');

            if (!updatedTab) {
                return null;
            }

            return updatedTab;
        },

        delete: async (ids: number[], userId: number) => {
            return ctx.db('tabs').whereIn('id', ids).where('user_id', userId).delete();
        },
    };
}
