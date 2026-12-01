import { authenticateAgent, authenticateApiAgent } from '../../tests/api-test-utils.js';
import { db, app } from '../../tests/test-setup.js';
import { down, up } from '../../db/migrations/20261201134500_rebuild_tab_search_as_contentless.js';
import { describe, it, expect, vi } from 'vite-plus/test';

describe('Tabs Routes', () => {
    describe('Bulk Delete', () => {
        describe('POST /tabs/delete', () => {
            it('should delete multiple tab groups', async () => {
                const { agent, user } = await authenticateAgent(app);

                const [tab1] = await db('tabs')
                    .insert({ user_id: user.id, title: 'Tab 1', trigger: '!tab1' })
                    .returning('*');

                const [tab2] = await db('tabs')
                    .insert({ user_id: user.id, title: 'Tab 2', trigger: '!tab2' })
                    .returning('*');

                await agent
                    .post('/tabs/delete')
                    .send({ id: [tab1.id.toString(), tab2.id.toString()] })
                    .expect(302);

                const remainingTabs = await db('tabs').where({ user_id: user.id });
                expect(remainingTabs).toHaveLength(0);
            });

            it('should only delete tab groups owned by the user', async () => {
                const { agent, user } = await authenticateAgent(app);

                const [otherUser] = await db('users')
                    .insert({
                        username: 'otheruser',
                        email: 'other@example.com',
                        is_admin: false,
                        default_search_provider: 'duckduckgo',
                    })
                    .returning('*');

                const [userTab] = await db('tabs')
                    .insert({ user_id: user.id, title: 'My Tab', trigger: '!mytab' })
                    .returning('*');

                const [otherTab] = await db('tabs')
                    .insert({
                        user_id: otherUser.id,
                        title: 'Other Tab',
                        trigger: '!othertab',
                    })
                    .returning('*');

                await agent
                    .post('/tabs/delete')
                    .send({ id: [userTab.id.toString(), otherTab.id.toString()] })
                    .expect(302);

                const userTabs = await db('tabs').where({ user_id: user.id });
                expect(userTabs).toHaveLength(0);

                const otherTabs = await db('tabs').where({ user_id: otherUser.id });
                expect(otherTabs).toHaveLength(1);
            });

            it('should require id array', async () => {
                const { agent } = await authenticateAgent(app);

                await agent.post('/tabs/delete').type('form').send({}).expect(302);
            });
        });

        describe('POST /api/tabs/delete', () => {
            it('should delete multiple tab groups via API', async () => {
                const { agent, user } = await authenticateApiAgent(app);

                const [tab1] = await db('tabs')
                    .insert({ user_id: user.id, title: 'Tab 1', trigger: '!tab1' })
                    .returning('*');

                const [tab2] = await db('tabs')
                    .insert({ user_id: user.id, title: 'Tab 2', trigger: '!tab2' })
                    .returning('*');

                const response = await agent
                    .post('/api/tabs/delete')
                    .send({ id: [tab1.id.toString(), tab2.id.toString()] })
                    .expect(200);

                expect(response.body.message).toContain('2 tab groups deleted successfully');
                expect(response.body.data.deletedCount).toBe(2);

                const remainingTabs = await db('tabs').where({ user_id: user.id });
                expect(remainingTabs).toHaveLength(0);
            });

            it('should return correct count when some IDs are invalid', async () => {
                const { agent, user } = await authenticateApiAgent(app);

                const [tab1] = await db('tabs')
                    .insert({ user_id: user.id, title: 'Tab 1', trigger: '!tab1' })
                    .returning('*');

                const response = await agent
                    .post('/api/tabs/delete')
                    .send({ id: [tab1.id.toString(), '99999'] })
                    .expect(200);

                expect(response.body.data.deletedCount).toBe(1);
            });

            it('should require id to be an array', async () => {
                const { agent } = await authenticateApiAgent(app);

                await agent.post('/api/tabs/delete').send({ id: 'not-an-array' }).expect(422);
            });
        });
    });

    describe('Tab Items Security', () => {
        it('should not allow deleting tab items from other users tabs', async () => {
            const { agent } = await authenticateApiAgent(app);

            const [otherUser] = await db('users')
                .insert({
                    username: 'otheruser',
                    email: 'other@example.com',
                    is_admin: false,
                    default_search_provider: 'duckduckgo',
                })
                .returning('*');

            const [otherTab] = await db('tabs')
                .insert({
                    user_id: otherUser.id,
                    title: 'Other Tab',
                    trigger: '!othertab',
                })
                .returning('*');

            const [otherTabItem] = await db('tab_items')
                .insert({
                    tab_id: otherTab.id,
                    title: 'Other Item',
                    url: 'https://example.com',
                })
                .returning('*');

            await agent.delete(`/api/tabs/${otherTab.id}/items/${otherTabItem.id}`).expect(404);

            const remainingItems = await db('tab_items').where({ id: otherTabItem.id });
            expect(remainingItems).toHaveLength(1);
        });

        it('should allow deleting tab items from own tabs', async () => {
            const { agent, user } = await authenticateApiAgent(app);

            const [myTab] = await db('tabs')
                .insert({
                    user_id: user.id,
                    title: 'My Tab',
                    trigger: '!mytab',
                })
                .returning('*');

            const [myTabItem] = await db('tab_items')
                .insert({
                    tab_id: myTab.id,
                    title: 'My Item',
                    url: 'https://example.com',
                })
                .returning('*');

            await agent.delete(`/api/tabs/${myTab.id}/items/${myTabItem.id}`).expect(200);

            const remainingItems = await db('tab_items').where({ id: myTabItem.id });
            expect(remainingItems).toHaveLength(0);
        });

        it('should not allow updating tab items from other users tabs', async () => {
            const { agent } = await authenticateAgent(app);

            const [otherUser] = await db('users')
                .insert({
                    username: 'otheruser2',
                    email: 'other2@example.com',
                    is_admin: false,
                    default_search_provider: 'duckduckgo',
                })
                .returning('*');

            const [otherTab] = await db('tabs')
                .insert({
                    user_id: otherUser.id,
                    title: 'Other Tab',
                    trigger: '!othertab2',
                })
                .returning('*');

            const [otherTabItem] = await db('tab_items')
                .insert({
                    tab_id: otherTab.id,
                    title: 'Original Title',
                    url: 'https://example.com',
                })
                .returning('*');

            await agent
                .post(`/tabs/${otherTab.id}/items/${otherTabItem.id}/update`)
                .type('form')
                .send({ title: 'Hacked Title', url: 'https://hacked.com' })
                .expect(404);

            const item = await db('tab_items').where({ id: otherTabItem.id }).first();
            expect(item.title).toBe('Original Title');
        });
    });

    describe('Direction Parameter Security', () => {
        it('should sanitize direction parameter to prevent SQL injection', async () => {
            const { agent, user } = await authenticateApiAgent(app);

            await db('tabs').insert([
                { user_id: user.id, title: 'Tab A', trigger: '!taba' },
                { user_id: user.id, title: 'Tab B', trigger: '!tabb' },
            ]);

            const response = await agent
                .get('/api/tabs?direction=desc;DROP TABLE tabs;--')
                .expect(200);

            expect(response.body.data).toHaveLength(2);

            const tabsExist = await db('tabs').where({ user_id: user.id });
            expect(tabsExist).toHaveLength(2);
        });

        it('should only allow asc or desc for direction', async () => {
            const { agent, user } = await authenticateApiAgent(app);

            await db('tabs').insert([
                { user_id: user.id, title: 'Tab A', trigger: '!taba' },
                { user_id: user.id, title: 'Tab B', trigger: '!tabb' },
            ]);

            const responseAsc = await agent.get('/api/tabs?direction=asc').expect(200);
            expect(responseAsc.body.direction).toBe('asc');

            const responseDesc = await agent.get('/api/tabs?direction=desc').expect(200);
            expect(responseDesc.body.direction).toBe('desc');

            const responseInvalid = await agent.get('/api/tabs?direction=invalid').expect(200);
            expect(responseInvalid.body.direction).toBe('desc');
        });
    });

    describe('Search Highlighting', () => {
        it('should preserve tab data and search matches through an index upgrade and rollback', async () => {
            const { user } = await authenticateApiAgent(app);

            const [tab] = await db('tabs')
                .insert({
                    user_id: user.id,
                    title: 'Saved collection',
                    trigger: '!savedcollection',
                })
                .returning('*');

            const [item] = await db('tab_items')
                .insert({ tab_id: tab.id, title: 'Reference link', url: 'https://example.com' })
                .returning('*');

            await db.transaction(async (trx) => {
                await down(trx);
                const original = await trx('tabs_fts').where('rowid', tab.id).first();

                await up(trx);

                const matches = await trx('tabs_fts')
                    .whereRaw('tabs_fts MATCH ?', ['items:"reference link"'])
                    .pluck('rowid');

                expect(matches).toEqual([tab.id]);
                expect(await trx('tabs').where('id', tab.id).first()).toEqual(tab);
                expect(await trx('tab_items').where('id', item.id).first()).toEqual(item);

                await down(trx);
                expect(await trx('tabs_fts').where('rowid', tab.id).first()).toEqual(original);
                await up(trx);
            });
        });

        it('should skip index writes when the searchable tab and link fields stay the same', async () => {
            const { user } = await authenticateApiAgent(app);

            const [tab] = await db('tabs')
                .insert({ user_id: user.id, title: 'Searchable group', trigger: '!savedgroup' })
                .returning('*');

            const [item] = await db('tab_items')
                .insert({ tab_id: tab.id, title: 'Searchable item', url: 'https://example.com' })
                .returning('*');

            await db.transaction(async (trx) => {
                const [before] = await trx.raw('SELECT total_changes() AS count');
                const updatedAt = '2026-01-01T00:00:00.000Z';

                await trx('tabs').where('id', tab.id).update({ updated_at: updatedAt });
                await trx('tab_items')
                    .where('id', item.id)
                    .update({ title: item.title, url: item.url, updated_at: updatedAt });

                const [after] = await trx.raw('SELECT total_changes() AS count');

                expect(after.count - before.count).toBe(2);
            });
        });

        it.each([2, 130])(
            'should return all %i matching tab groups for the signed-in user',
            async (size) => {
                const { agent, user } = await authenticateAgent(app);

                const { user: otherUser } = await authenticateAgent(app, {
                    email: 'other@example.com',
                });

                await db('tabs').insert([
                    { user_id: user.id, title: 'Reference start', trigger: '!reference-000' },
                    {
                        user_id: otherUser.id,
                        title: 'Reference other',
                        trigger: '!reference-other',
                    },
                ]);

                const groups = [];

                for (let index = 1; index < size; index++) {
                    groups.push({
                        user_id: user.id,
                        title: 'Reference group',
                        trigger: `!reference-${String(index).padStart(3, '0')}`,
                    });
                }

                await db('tabs').insert(groups);

                const { body } = await agent
                    .get('/api/tabs')
                    .query({ search: 'ref', per_page: 150, sort_key: 'trigger', direction: 'asc' })
                    .expect(200);

                expect(body.data).toHaveLength(size);
                expect(body.pagination.total).toBe(size);
                expect(body.data[0].user_id).toBe(user.id);
                expect(body.data.at(-1).user_id).toBe(user.id);
            },
        );

        it('should highlight search terms in title and trigger', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('tabs').insert([
                { user_id: user.id, title: 'Development Tools', trigger: '!devtools' },
                { user_id: user.id, title: 'Other Tabs', trigger: '!other' },
            ]);

            const response = await agent.get('/tabs?search=dev').expect(200);

            expect(response.text).toContain('<mark>Dev</mark>elopment Tools');
            expect(response.text).toContain('!<mark>dev</mark>tools');
            expect(response.text).not.toContain('Other Tabs');
        });

        it('should highlight multiple search words', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('tabs').insert({
                user_id: user.id,
                title: 'Social Media Apps',
                trigger: '!social',
            });

            const response = await agent.get('/tabs?search=social+media').expect(200);

            expect(response.text).toContain('<mark>Social</mark>');
            expect(response.text).toContain('<mark>Media</mark>');
        });

        it('should find tabs by matching tab item text', async () => {
            const { agent, user } = await authenticateAgent(app);

            const [tab] = await db('tabs')
                .insert({
                    user_id: user.id,
                    title: 'Work Apps',
                    trigger: '!work',
                })
                .returning('*');

            await db('tab_items').insert([
                {
                    tab_id: tab.id,
                    title: 'Linear Project Board',
                    url: 'https://linear.app/team/issues',
                },
                {
                    tab_id: tab.id,
                    title: 'Calendar',
                    url: 'https://calendar.example.com',
                },
            ]);

            const response = await agent.get('/tabs?search=linear').expect(200);

            expect(response.text).toContain('Work Apps');
            expect(response.text).toContain('Linear Project Board');
            expect(response.text).not.toContain('Calendar');
        });

        it('should return all results without highlighting when no search term', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('tabs').insert([
                { user_id: user.id, title: 'Tab One', trigger: '!one' },
                { user_id: user.id, title: 'Tab Two', trigger: '!two' },
            ]);

            const response = await agent.get('/tabs').expect(200);

            expect(response.text).toContain('Tab One');
            expect(response.text).toContain('Tab Two');
            expect(response.text).not.toContain('<mark>');
        });

        it('should highlight search terms in API response', async () => {
            const { agent, user } = await authenticateApiAgent(app);

            await db('tabs').insert({
                user_id: user.id,
                title: 'Testing Highlight',
                trigger: '!highlight',
            });

            const response = await agent.get('/api/tabs?search=highlight').expect(200);

            expect(response.body.data[0].title).toContain('<mark>Highlight</mark>');
            expect(response.body.data[0].trigger).toContain('<mark>highlight</mark>');
        });
    });

    describe('Database Indexes', () => {
        it('should have index on tab_items.tab_id for efficient JOINs', async () => {
            const indexes = await db.raw(
                "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='tab_items'",
            );

            const indexNames = indexes.map((idx: any) => idx.name);
            expect(indexNames).toContain('tab_items_tab_id_idx');
        });

        it('should have composite index on tab_items for sorting', async () => {
            const indexes = await db.raw(
                "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='tab_items'",
            );

            const indexNames = indexes.map((idx: any) => idx.name);
            expect(indexNames).toContain('tab_items_tab_id_created_idx');
        });

        it('should have index on tabs for user queries', async () => {
            const indexes = await db.raw(
                "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='tabs'",
            );

            const indexNames = indexes.map((idx: any) => idx.name);
            expect(indexNames).toContain('tabs_user_created_idx');
        });

        it('should efficiently query tabs with items count', async () => {
            const { user } = await authenticateAgent(app);

            // Create multiple tabs with items
            for (let i = 0; i < 5; i++) {
                const [tab] = await db('tabs')
                    .insert({ user_id: user.id, title: `Tab ${i}`, trigger: `!tab${i}` })
                    .returning('*');

                for (let j = 0; j < 3; j++) {
                    await db('tab_items').insert({
                        tab_id: tab.id,
                        title: `Item ${j}`,
                        url: `https://example${j}.com`,
                    });
                }
            }

            // Query should complete quickly with indexes
            const startTime = Date.now();

            const tabs = await db
                .select('tabs.*')
                .select(
                    db.raw(
                        '(SELECT COUNT(*) FROM tab_items WHERE tab_items.tab_id = tabs.id) as items_count',
                    ),
                )
                .from('tabs')
                .where('tabs.user_id', user.id);

            const duration = Date.now() - startTime;

            expect(tabs).toHaveLength(5);
            expect(tabs[0].items_count).toBe(3);
            expect(duration).toBeLessThan(100);
        });
    });

    describe('Tab Item Creation', () => {
        it('should prefetch assets when creating tab item', async () => {
            const { agent, user } = await authenticateApiAgent(app);

            const fetchSpy = vi
                .spyOn(global, 'fetch')
                .mockResolvedValue(new globalThis.Response(''));

            const [tab] = await db('tabs')
                .insert({
                    user_id: user.id,
                    title: 'Prefetch Test Tab',
                    trigger: '!prefetchtest',
                })
                .returning('*');

            await agent
                .post(`/api/tabs/${tab.id}/items`)
                .send({
                    title: 'Prefetch Item',
                    url: 'https://prefetch-tab-item.com',
                })
                .expect(201);

            await vi.waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledWith(
                    expect.stringContaining('screenshot.jaw.dev'),
                    expect.any(Object),
                );
            });

            await vi.waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledWith(
                    expect.stringContaining('favicon.jaw.dev'),
                    expect.any(Object),
                );
            });

            fetchSpy.mockRestore();
        });
    });
});
