import { describe, expect, it } from 'vite-plus/test';
import { createTestUser, ctx, db } from './test-setup.js';

interface SearchResource {
    model: 'actions' | 'bookmarks' | 'notes' | 'reminders' | 'tabs';
    table: string;
    titleColumn: string;
    fields: Record<string, string>;
}

const RESOURCES: SearchResource[] = [
    {
        model: 'actions',
        table: 'bangs',
        titleColumn: 'name',
        fields: { trigger: '!matching', url: 'https://example.com' },
    },
    {
        model: 'bookmarks',
        table: 'bookmarks',
        titleColumn: 'title',
        fields: { url: 'https://example.com' },
    },
    { model: 'notes', table: 'notes', titleColumn: 'title', fields: { content: 'Saved content' } },
    {
        model: 'reminders',
        table: 'reminders',
        titleColumn: 'title',
        fields: { reminder_type: 'once' },
    },
    { model: 'tabs', table: 'tabs', titleColumn: 'title', fields: { trigger: '!matching' } },
];

const SEARCH_CASES = [
    { search: '%', matching: 'literal % marker', decoy: 'literal X marker' },
    { search: '_', matching: 'literal _ marker', decoy: 'literal X marker' },
    { search: '\\', matching: 'literal \\ marker', decoy: 'literal X marker' },
    { search: '\\%', matching: 'literal \\% marker', decoy: 'literal \\X marker' },
    { search: 'a %', matching: 'a literal % marker', decoy: 'a literal X marker' },
    { search: 'budget %', matching: 'budget literal % marker', decoy: 'budget literal X marker' },
    { search: 'budget _', matching: 'budget literal _ marker', decoy: 'budget literal X marker' },
    { search: 'budget \\', matching: 'budget literal \\ marker', decoy: 'budget literal X marker' },
    { search: 'budget_item', matching: 'budget_item marker', decoy: 'budgetXitem marker' },
    { search: 'budget\\item', matching: 'budget\\item marker', decoy: 'budget item marker' },
    { search: 'needle alpha', matching: 'needle alpha marker', decoy: 'needle beta marker' },
];

describe.each(RESOURCES)('$model repository search', (resource) => {
    it.each(SEARCH_CASES)(
        'should match $search literally or through ordinary FTS',
        async ({ search, matching, decoy }) => {
            const user = await createTestUser('search@example.com');
            const [expected] = await db(resource.table)
                .insert({
                    ...resource.fields,
                    user_id: user.id,
                    [resource.titleColumn]: matching,
                })
                .returning('id');
            await db(resource.table).insert({
                ...resource.fields,
                ...(resource.fields.trigger ? { trigger: '!decoy' } : {}),
                user_id: user.id,
                [resource.titleColumn]: decoy,
            });

            const result = await ctx.models[resource.model].all({
                user,
                search,
                perPage: 10,
                page: 1,
                sortKey: 'created_at',
                direction: 'asc',
            });

            expect(result.data).toHaveLength(1);
            expect(result.data[0]?.id).toBe(expected.id);
        },
    );
});

describe('tab item search', () => {
    it.each(SEARCH_CASES)(
        'should match $search in child items without wildcard expansion',
        async ({ search, matching, decoy }) => {
            const user = await createTestUser('tab-search@example.com');
            const [tab] = await db('tabs')
                .insert({ user_id: user.id, trigger: '!group', title: 'Tab group' })
                .returning('id');
            const [expected] = await db('tab_items')
                .insert({ tab_id: tab.id, title: matching, url: 'https://example.com' })
                .returning('id');
            await db('tab_items').insert({
                tab_id: tab.id,
                title: decoy,
                url: 'https://example.com',
            });

            const result = await ctx.models.tabs.all({
                user,
                search,
                perPage: 10,
                page: 1,
                sortKey: 'created_at',
                direction: 'asc',
            });

            expect(result.data).toHaveLength(1);
            expect(result.data[0]?.items).toHaveLength(1);
            expect(result.data[0]?.items?.[0]?.id).toBe(expected.id);
        },
    );
});

it('should count full and out-of-range pages and infer totals from short pages', async () => {
    const user = await createTestUser('pagination@example.test');
    const query = db('bookmarks').where({ user_id: user.id }).orderBy('id');
    const countQueries: string[] = [];

    function recordCount({ sql }: { sql: string }) {
        if (sql.includes('count(*)')) countQueries.push(sql);
    }

    db.on('query', recordCount);
    try {
        const empty = await ctx.database.paginate(query, { perPage: 2, isLengthAware: true });
        expect(empty.pagination.total).toBe(0);
        expect(countQueries).toHaveLength(0);
        await db('bookmarks').insert(
            ['a', 'b', 'c'].map((title) => ({
                user_id: user.id,
                title,
                url: 'https://example.test',
            })),
        );

        for (const [currentPage, expectedQueries] of [
            [1, 1],
            [2, 1],
            [3, 2],
        ] as const) {
            const { pagination } = await ctx.database.paginate(query, {
                perPage: 2,
                currentPage,
                isLengthAware: true,
            });
            expect(pagination).toMatchObject({ total: 3, lastPage: 2, hasNext: currentPage === 1 });
            expect(countQueries).toHaveLength(expectedQueries);
        }
    } finally {
        db.off('query', recordCount);
    }
});

it('updates the bang search index only when searchable fields change', async () => {
    const user = await createTestUser('usage@example.test');
    const [id] = await db('bangs').insert({
        user_id: user.id,
        name: 'Original',
        trigger: '!test',
        url: 'https://example.test',
    });
    await db.transaction(async (trx) => {
        const [before] = await trx.raw('SELECT total_changes() AS writes');
        await trx('bangs').where({ id }).increment('usage_count');
        const [after] = await trx.raw('SELECT total_changes() AS writes');
        expect(after.writes - before.writes).toBe(1);
        await trx('bangs').where({ id }).update({ name: 'Renamed' });
        expect(
            await trx.raw(
                "SELECT rowid FROM bangs_fts WHERE rowid = ? AND bangs_fts MATCH 'Renamed'",
                [id],
            ),
        ).toHaveLength(1);
        expect(
            await trx.raw(
                "SELECT rowid FROM bangs_fts WHERE rowid = ? AND bangs_fts MATCH 'Original'",
                [id],
            ),
        ).toHaveLength(0);
    });
});
