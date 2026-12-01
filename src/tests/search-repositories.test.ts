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
    { search: 'budget %', matching: 'BUDGET literal % marker', decoy: 'budget literal X marker' },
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

it('should match literal text in a note stored as a SQLite BLOB', async () => {
    const user = await createTestUser('legacy-note@example.com');
    const [{ id }] = await db('notes')
        .insert({ user_id: user.id, title: 'Legacy note', content: Buffer.from('BUDGET 50%') })
        .returning('id');

    const result = await ctx.models.notes.all({
        user,
        search: 'budget %',
        perPage: 10,
        page: 1,
        sortKey: 'created_at',
        direction: 'asc',
    });

    expect(result.data).toMatchObject([{ id }]);
});

it.each([
    {
        table: 'bangs',
        indexedField: 'name',
        fields: { trigger: '!guardtest', url: 'https://example.com' },
        metadata: { usage_count: 1 },
    },
    {
        table: 'bookmarks',
        indexedField: 'title',
        fields: { url: 'https://example.com' },
        metadata: { pinned: true },
    },
    {
        table: 'reminders',
        indexedField: 'title',
        fields: { reminder_type: 'once' },
        metadata: { due_date: '2026-12-02 09:00:00' },
    },
])('should rewrite $table search only when indexed fields change', async (fixture) => {
    const { table, indexedField, fields, metadata } = fixture;
    const user = await createTestUser('metadata@example.com');
    const index = `${table}_fts`;
    const [{ id }] = await db(table)
        .insert({ user_id: user.id, [indexedField]: 'Originaltoken', ...fields })
        .returning('id');

    await db.transaction(async (trx) => {
        function lookup(term: string) {
            return trx(index)
                .select('rowid')
                .where('rowid', id)
                .whereRaw(`${index} MATCH ?`, [term]);
        }

        const [{ count: before }] = await trx.raw('SELECT total_changes() AS count');

        await trx(table)
            .where({ id })
            .update({ ...metadata, [indexedField]: 'Originaltoken' });

        const [{ count: after }] = await trx.raw('SELECT total_changes() AS count');

        expect(after - before).toBe(1);
        expect(await lookup('originaltoken')).toEqual([{ rowid: id }]);

        await trx(table)
            .where({ id })
            .update({ [indexedField]: 'Replacementtoken' });

        expect(await lookup('originaltoken')).toEqual([]);
        expect(await lookup('replacementtoken')).toEqual([{ rowid: id }]);
    });
});

it.each(RESOURCES.filter(({ model }) => model !== 'tabs'))(
    'should update $model search when the owner changes',
    async ({ table, model, titleColumn, fields }) => {
        const firstOwner = await createTestUser('first-owner@example.com');
        const secondOwner = await createTestUser('second-owner@example.com');

        const [{ id }] = await db(table)
            .insert({ user_id: firstOwner.id, [titleColumn]: 'Needle', ...fields })
            .returning('id');

        const options = {
            search: 'nee',
            perPage: 10,
            page: 1,
            sortKey: titleColumn,
            direction: 'asc',
        } as const;

        const before = await ctx.models[model].all({ ...options, user: firstOwner });
        expect(before.data).toMatchObject([{ id }]);

        await db(table).where({ id }).update({ user_id: secondOwner.id });

        const previous = await ctx.models[model].all({ ...options, user: firstOwner });
        const current = await ctx.models[model].all({ ...options, user: secondOwner });
        expect(previous.data).toEqual([]);
        expect(current.data).toMatchObject([{ id, user_id: secondOwner.id }]);
    },
);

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
