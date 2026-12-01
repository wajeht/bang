import { authenticateAgent, createUnauthenticatedAgent } from '../../tests/api-test-utils.js';
import request from 'supertest';
import { db, app, ctx } from '../../tests/test-setup.js';
import { createMail } from '../../utils/mail.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vite-plus/test';

describe('Settings Routes', () => {
    describe('GET /settings', () => {
        it('should require authentication', async () => {
            await request(app).get('/settings').expect(302).expect('Location', '/?modal=login');
        });

        it('should redirect to account page for authenticated users', async () => {
            const { agent } = await authenticateAgent(app);

            await agent.get('/settings').expect(302).expect('Location', '/settings/account');
        });
    });

    describe('GET /settings/account', () => {
        it('should require authentication', async () => {
            await request(app)
                .get('/settings/account')
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should render account settings page for authenticated users', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.get('/settings/account').expect(200);

            expect(response.text).toContain('Settings Account');
            expect(response.text).toContain('test');
        });
    });

    describe('GET /settings/data', () => {
        it('should require authentication', async () => {
            await request(app)
                .get('/settings/data')
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should render data settings page for authenticated users', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.get('/settings/data').expect(200);

            expect(response.text).toContain('Settings Data');
        });
    });

    describe('GET /settings/danger-zone', () => {
        it('should require authentication', async () => {
            await request(app)
                .get('/settings/danger-zone')
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should render danger zone page for authenticated users', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.get('/settings/danger-zone').expect(200);

            expect(response.text).toContain('Settings Danger Zone');
        });
    });

    describe('POST /settings/account', () => {
        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent
                .post('/settings/account')
                .send({
                    username: 'newuser',
                    email: 'new@example.com',
                })
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should update user account settings', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/account')
                .send({
                    username: 'updateduser',
                    email: user.email,
                    default_search_provider: 'google',
                    autocomplete_search_on_homepage: 'on',
                    timezone: 'UTC',
                    theme: 'dark',
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.username).toBe('updateduser');
            expect(updatedUser.default_search_provider).toBe('google');
            expect(updatedUser.autocomplete_search_on_homepage).toBe(1);
            expect(updatedUser.theme).toBe('dark');
        });

        it('should allow updating profile while keeping same username', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/account')
                .send({
                    username: user.username,
                    email: user.email,
                    default_search_provider: 'google',
                    autocomplete_search_on_homepage: 'on',
                    timezone: 'America/New_York',
                    theme: 'light',
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.username).toBe(user.username);
            expect(updatedUser.email).toBe(user.email);
            expect(updatedUser.default_search_provider).toBe('google');
            expect(updatedUser.timezone).toBe('America/New_York');
            expect(updatedUser.theme).toBe('light');
        });

        it('should validate email format', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/account')
                .send({
                    username: user.username,
                    email: 'invalid-email',
                    default_search_provider: 'duckduckgo',
                    timezone: 'UTC',
                    theme: 'system',
                })
                .expect(302);
        });

        it('should prevent duplicate usernames', async () => {
            const { agent } = await authenticateAgent(app);

            await db('users').insert({
                username: 'existinguser',
                email: 'existing@example.com',
                is_admin: false,
                default_search_provider: 'duckduckgo',
            });

            await agent
                .post('/settings/account')
                .send({
                    username: 'existinguser',
                    email: 'test@example.com',
                    default_search_provider: 'duckduckgo',
                    timezone: 'UTC',
                    theme: 'system',
                })
                .expect(302);
        });

        it('should have parsed column_preferences in session after update', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/account')
                .send({
                    username: user.username,
                    email: user.email,
                    default_search_provider: 'duckduckgo',
                    timezone: 'UTC',
                    theme: 'dark',
                })
                .expect(302);

            const actionsResponse = await agent.get('/actions').expect(200);
            expect(actionsResponse.text).toContain('Actions');
            expect(actionsResponse.text).not.toContain('Cannot read properties');
        });
    });

    describe('POST /settings/display', () => {
        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent
                .post('/settings/display')
                .send({
                    column_preferences: {},
                })
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should update column preferences', async () => {
            const { agent, user } = await authenticateAgent(app);

            const columnPreferences = {
                bookmarks: {
                    title: 'on',
                    url: 'on',
                    created_at: 'on',
                    pinned: 'on',
                    default_per_page: '20',
                },
                actions: {
                    name: 'on',
                    trigger: 'on',
                    url: 'on',
                    action_type: 'on',
                    default_per_page: '20',
                },
                tabs: {
                    title: 'on',
                    url: 'on',
                    created_at: 'on',
                    default_per_page: '20',
                },
                notes: {
                    view_type: 'card',
                    title: 'off',
                    content: 'on',
                    created_at: 'on',
                    default_per_page: '20',
                },
                reminders: {
                    title: 'on',
                    content: 'on',
                    due_date: 'on',
                    created_at: 'on',
                    default_per_page: '20',
                },
            };

            await agent
                .post('/settings/display')
                .send({
                    column_preferences: columnPreferences,
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            const preferences = JSON.parse(updatedUser.column_preferences);
            expect(preferences.bookmarks.title).toBe(true);
            expect(preferences.bookmarks.url).toBe(true);
            expect(preferences.actions.name).toBe(true);
            expect(preferences.actions.trigger).toBe(true);

            const freshAgent = request.agent(app);
            const token = ctx.utils.auth.generateMagicLink({ email: user.email });
            await freshAgent.get(`/auth/magic/${token}`).expect(302);

            const notesResponse = await freshAgent.get('/notes').expect(200);
            expect(notesResponse.text).toMatch(/value="card"\s+checked/);
            expect(notesResponse.text).toMatch(/name="column_preferences\[notes\]\[title\]"\s*>/);
            expect(notesResponse.text).toMatch(
                /name="column_preferences\[notes\]\[default_per_page\]"\s+value="20"/,
            );
        });

        it('should handle reminder preferences with timing settings', async () => {
            const { agent, user } = await authenticateAgent(app);

            const columnPreferences = {
                bookmarks: {
                    title: 'on',
                    url: 'on',
                    created_at: 'off',
                    pinned: 'off',
                    default_per_page: '10',
                },
                actions: {
                    name: 'on',
                    trigger: 'on',
                    url: 'off',
                    action_type: 'off',
                    default_per_page: '10',
                },
                tabs: {
                    title: 'on',
                    url: 'on',
                    created_at: 'off',
                    default_per_page: '10',
                },
                notes: {
                    title: 'on',
                    content: 'on',
                    created_at: 'off',
                    default_per_page: '10',
                },
                reminders: {
                    title: 'on',
                    content: 'on',
                    due_date: 'on',
                    created_at: 'off',
                    default_per_page: '10',
                    default_reminder_timing: 'weekly',
                    default_reminder_time: '14:30',
                },
            };

            await agent
                .post('/settings/display')
                .send({
                    column_preferences: columnPreferences,
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            const preferences = JSON.parse(updatedUser.column_preferences);
            expect(preferences.reminders.title).toBe(true);
            expect(preferences.reminders.default_reminder_timing).toBe('weekly');
            expect(preferences.reminders.default_reminder_time).toBe('14:30');

            const freshAgent = request.agent(app);
            const token = ctx.utils.auth.generateMagicLink({ email: user.email });
            await freshAgent.get(`/auth/magic/${token}`).expect(302);

            const remindersResponse = await freshAgent.get('/reminders').expect(200);
            expect(remindersResponse.text).toMatch(
                /name="column_preferences\[reminders\]\[next_due\]"\s*>/,
            );

            const exported = await ctx.utils.util.generateUserDataExport(user.id);
            expect(exported.user_preferences?.column_preferences.reminders.next_due).toBe(false);
        });
    });

    describe('POST /settings/data/import', () => {
        it('should index imported tab items and keep existing item matches', async () => {
            const { agent, user } = await authenticateAgent(app);
            const group = { title: 'Work links', trigger: '!worklinks' };

            const [{ id }] = await db('tabs')
                .insert({ ...group, user_id: user.id })
                .returning('id');

            await db('tab_items').insert({
                tab_id: id,
                title: 'Seascape',
                url: 'https://example.com/scenic',
            });

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify({
                        version: '1.0',
                        tabs: [
                            {
                                ...group,
                                items: [
                                    { title: 'Terminal', url: 'https://example.com/docs' },
                                    { title: 'Walkway', url: 'https://example.com/walk' },
                                ],
                            },
                        ],
                    }),
                })
                .expect(302);

            const byGroup = await agent
                .get('/api/tabs')
                .query({ search: 'seascape terminal' })
                .expect(200);

            expect(byGroup.body.data).toMatchObject([{ id, items_count: 3, items: [] }]);

            const byItem = await agent.get('/api/tabs').query({ search: 'terminal' }).expect(200);
            expect(byItem.body.data).toMatchObject([{ id, items: [{ title: 'Terminal' }] }]);
        });

        it('should resolve imported shortcuts immediately after warming the trigger cache', async () => {
            const { agent, user } = await authenticateAgent(app);
            await ctx.utils.search.loadCachedTriggers(user.id);

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify({
                        version: '1.0',
                        actions: [
                            {
                                trigger: '!importedbang',
                                name: 'Imported',
                                url: 'https://example.com/imported',
                                action_type: 'redirect',
                            },
                            {
                                trigger: '!g',
                                name: 'Google override',
                                url: 'https://example.com/override',
                                action_type: 'redirect',
                            },
                        ],
                        tabs: [{ trigger: '!importedtabs', title: 'Imported tabs', items: [] }],
                    }),
                })
                .expect(302);

            await agent
                .get('/')
                .query({ q: '!importedbang' })
                .expect(302)
                .expect('Location', 'https://example.com/imported');
            await agent
                .get('/')
                .query({ q: '!g' })
                .expect(302)
                .expect('Location', 'https://example.com/override');

            const tab = await db('tabs')
                .where({ user_id: user.id, trigger: '!importedtabs' })
                .first();

            await agent
                .get('/')
                .query({ q: '!importedtabs' })
                .expect(302)
                .expect('Location', `/tabs/${tab.id}/launch`);
        });

        it('should preserve the trigger cache when an import rolls back', async () => {
            const { agent, user } = await authenticateAgent(app);
            const cached = await ctx.utils.search.loadCachedTriggers(user.id);

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify({
                        version: '1.0',
                        actions: [
                            {
                                trigger: '!rollback',
                                name: 'Rollback',
                                url: 'https://example.com',
                                action_type: 'redirect',
                            },
                        ],
                        tabs: [{ trigger: '!invalidtab', items: [] }],
                    }),
                })
                .expect(302);

            expect(
                await db('bangs').where({ user_id: user.id, trigger: '!rollback' }).first(),
            ).toBeUndefined();
            const afterImport = await ctx.utils.search.loadCachedTriggers(user.id);
            expect(afterImport.bangTriggers).toBe(cached.bangTriggers);
            expect(afterImport.tabTriggers).toBe(cached.tabTriggers);
        });

        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify({
                        version: '1.0',
                        actions: [],
                    }),
                })
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should import new actions successfully', async () => {
            const { agent, user } = await authenticateAgent(app);

            const importData = {
                version: '1.0',
                actions: [
                    {
                        trigger: '!test',
                        name: 'Test Action',
                        url: 'https://test.com',
                        action_type: 'redirect',
                    },
                ],
            };

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify(importData),
                })
                .expect(302);

            const actions = await db('bangs').where({ user_id: user.id });
            expect(actions).toHaveLength(1);
            expect(actions[0].name).toBe('Test Action');
            expect(actions[0].trigger).toBe('!test');
        });

        it('should handle duplicate actions gracefully', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('bangs').insert({
                user_id: user.id,
                trigger: '!test',
                name: 'Existing Action',
                url: 'https://existing.com',
                action_type: 'redirect',
            });

            const importData = {
                version: '1.0',
                actions: [
                    {
                        trigger: '!test',
                        name: 'Duplicate Action',
                        url: 'https://duplicate.com',
                        action_type: 'redirect',
                    },
                ],
            };

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify(importData),
                })
                .expect(302);

            const actions = await db('bangs').where({ user_id: user.id, trigger: '!test' });
            expect(actions).toHaveLength(1);
            expect(actions[0].name).toBe('Existing Action');
        });

        it.each([false, true])(
            'should import actions across batches (invalid: %s)',
            async (invalid) => {
                const { agent, user } = await authenticateAgent(app);

                const actions = Array.from({ length: 501 }, (_, index) => ({
                    trigger: `!import${index}`,
                    name: `Shortcut ${index}`,
                    url: 'https://example.com',
                    action_type: 'redirect',
                }));

                await agent
                    .post('/settings/data/import')
                    .send({
                        config: JSON.stringify({
                            version: '1.0',
                            bookmarks: [{ title: 'Saved link', url: 'https://example.com' }],
                            actions: [
                                ...actions,
                                { ...actions[0], name: null },
                                ...(invalid
                                    ? [{ trigger: '!invalid', action_type: 'redirect' }]
                                    : []),
                            ],
                        }),
                    })
                    .expect(302);

                const imported = await db('bangs').where({ user_id: user.id }).orderBy('id');
                const bookmarks = await db('bookmarks').where({ user_id: user.id });

                expect(imported).toHaveLength(invalid ? 0 : 501);
                expect(bookmarks).toHaveLength(invalid ? 0 : 1);

                if (!invalid) {
                    expect(imported[0]?.name).toBe('Shortcut 0');
                    expect(imported.at(-1)?.name).toBe('Shortcut 500');
                }
            },
        );

        it.each([false, true])(
            'should restore collections across SQLite batches (invalid: %s)',
            async (invalid) => {
                const { agent, user } = await authenticateAgent(app);

                const links = Array.from({ length: 501 }, (_, index) => ({
                    title: `Firstanchor link ${index}`,
                    url: `https://example.com/${index}`,
                }));

                await agent
                    .post('/settings/data/import')
                    .send({
                        config: JSON.stringify({
                            version: '1.0',
                            bookmarks: links,
                            notes: links.map(({ title }) => ({ title, content: 'Imported note' })),
                            tabs: [
                                { trigger: '!restore', title: 'Restored group', items: links },
                                {
                                    trigger: '!restore',
                                    title: 'Later chunk',
                                    items: [
                                        {
                                            title: 'Lastanchor link',
                                            url: 'https://example.com/last',
                                        },
                                    ],
                                },
                            ],
                            reminders: links.map(({ title }, index) => ({
                                title: invalid && index === 500 ? null : title,
                                reminder_type: 'once',
                            })),
                        }),
                    })
                    .expect(302);

                for (const table of ['bookmarks', 'notes', 'reminders']) {
                    const rows = await db(table)
                        .where({ user_id: user.id })
                        .orderBy('id')
                        .pluck('title');

                    expect(rows).toEqual(invalid ? [] : links.map(({ title }) => title));
                }

                const tabs = await db('tabs').where({ user_id: user.id });

                expect(tabs).toHaveLength(invalid ? 0 : 1);

                const search = await agent
                    .get('/search')
                    .query({ q: 'firstanchor lastanchor' })
                    .set('Accept', 'application/json')
                    .expect(200);

                expect(search.body.results.tabs).toHaveLength(invalid ? 0 : 1);

                if (!invalid) {
                    expect(search.body.results.tabs[0]).toMatchObject({
                        title: 'Restored group',
                        items_count: 502,
                    });
                }
            },
        );

        it('should import hidden items when user has global password', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users')
                .where({ id: user.id })
                .update({ hidden_items_password: 'hashed_password' });

            const importData = {
                version: '1.0',
                bookmarks: [
                    {
                        title: 'Public Bookmark',
                        url: 'https://public.com',
                        hidden: false,
                    },
                    {
                        title: 'Hidden Bookmark',
                        url: 'https://secret.com',
                        hidden: true,
                    },
                ],
                notes: [
                    {
                        title: 'Public Note',
                        content: 'Public content',
                        hidden: false,
                    },
                    {
                        title: 'Hidden Note',
                        content: 'Secret content',
                        hidden: true,
                    },
                ],
                actions: [
                    {
                        trigger: '!public',
                        name: 'Public Action',
                        url: 'https://public-action.com',
                        action_type: 'redirect',
                        hidden: false,
                    },
                    {
                        trigger: '!hidden',
                        name: 'Hidden Action',
                        url: 'https://secret-action.com',
                        action_type: 'redirect',
                        hidden: true,
                    },
                ],
            };

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify(importData),
                })
                .expect(302);

            const bookmarks = await db('bookmarks').where({ user_id: user.id }).orderBy('title');
            expect(bookmarks).toHaveLength(2);
            expect(bookmarks[0].title).toBe('Hidden Bookmark');
            expect(bookmarks[0].hidden).toBe(1);
            expect(bookmarks[1].title).toBe('Public Bookmark');
            expect(bookmarks[1].hidden).toBe(0);

            const notes = await db('notes').where({ user_id: user.id }).orderBy('title');
            expect(notes).toHaveLength(2);
            expect(notes[0].title).toBe('Hidden Note');
            expect(notes[0].hidden).toBe(1);
            expect(notes[1].title).toBe('Public Note');
            expect(notes[1].hidden).toBe(0);

            const actions = await db('bangs').where({ user_id: user.id }).orderBy('trigger');
            expect(actions).toHaveLength(2);
            expect(actions[0].trigger).toBe('!hidden');
            expect(actions[0].hidden).toBe(1);
            expect(actions[1].trigger).toBe('!public');
            expect(actions[1].hidden).toBe(0);
        });

        it('should set hidden to false if not specified in import', async () => {
            const { agent, user } = await authenticateAgent(app);

            const importData = {
                version: '1.0',
                bookmarks: [
                    {
                        title: 'No Hidden Field',
                        url: 'https://example.com',
                    },
                ],
                notes: [
                    {
                        title: 'No Hidden Field Note',
                        content: 'Some content',
                    },
                ],
                actions: [
                    {
                        trigger: '!nohidden',
                        name: 'No Hidden Field Action',
                        url: 'https://example.com',
                        action_type: 'redirect',
                    },
                ],
            };

            await agent
                .post('/settings/data/import')
                .send({
                    config: JSON.stringify(importData),
                })
                .expect(302);

            const bookmarks = await db('bookmarks').where({ user_id: user.id });
            expect(bookmarks[0].hidden).toBe(0);

            const notes = await db('notes').where({ user_id: user.id });
            expect(notes[0].hidden).toBe(0);

            const actions = await db('bangs').where({ user_id: user.id });
            expect(actions[0].hidden).toBe(0);
        });

        it('should update session when importing user preferences', async () => {
            const { agent } = await authenticateAgent(app);

            const importData = {
                version: '1.0',
                user_preferences: {
                    default_search_provider: 'google',
                    timezone: 'America/Los_Angeles',
                },
            };

            await agent
                .post('/settings/data/import')
                .send({ config: JSON.stringify(importData) })
                .expect(302);

            const response = await agent.get('/settings/account').expect(200);
            expect(response.text).toContain('"default_search_provider":"google"');
            expect(response.text).toContain('"timezone":"America/Los_Angeles"');
        });

        it('should import theme preference', async () => {
            const { agent, user } = await authenticateAgent(app);

            const importData = {
                version: '1.0',
                user_preferences: {
                    theme: 'dark',
                },
            };

            await agent
                .post('/settings/data/import')
                .send({ config: JSON.stringify(importData) })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.theme).toBe('dark');
        });

        it('should reject invalid theme values during import', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users').where({ id: user.id }).update({ theme: 'light' });

            const importData = {
                version: '1.0',
                user_preferences: {
                    theme: 'invalid-theme',
                },
            };

            await agent
                .post('/settings/data/import')
                .send({ config: JSON.stringify(importData) })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.theme).toBe('light');
        });
    });

    describe('POST /settings/data/export', () => {
        it('should export tab groups and their links beyond the SQLite parameter limit', async () => {
            const { agent, user } = await authenticateAgent(app);
            const groupCount = 32_767;

            await db.raw(
                `WITH RECURSIVE groups(n) AS (
                    VALUES (1) UNION ALL SELECT n + 1 FROM groups WHERE n < ?
                )
                INSERT INTO tabs (user_id, trigger, title)
                SELECT ?, '!group-' || n, 'Group ' || n FROM groups`,
                [groupCount, user.id],
            );

            const tab = await db('tabs')
                .where({ user_id: user.id, trigger: `!group-${groupCount}` })
                .first();

            expect(tab).toBeDefined();
            await db('tab_items').insert({
                tab_id: tab.id,
                title: 'Saved link',
                url: 'https://example.com/saved',
            });

            const response = await agent
                .post('/settings/data/export')
                .send({ options: ['tabs'] })
                .expect(200);

            const backup = JSON.parse(response.text);
            expect(backup.tabs).toHaveLength(groupCount);
            expect(
                backup.tabs.find((group: { trigger: string }) => group.trigger === tab.trigger),
            ).toMatchObject({ items: [{ title: 'Saved link', url: 'https://example.com/saved' }] });
        });

        it('should export theme in user preferences', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users').where({ id: user.id }).update({ theme: 'dark' });

            const response = await agent
                .post('/settings/data/export')
                .send({ options: ['user_preferences'] })
                .expect(200);

            const exportData = JSON.parse(response.text);
            expect(exportData.user_preferences.theme).toBe('dark');
        });

        it('should export data including hidden field', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users')
                .where({ id: user.id })
                .update({ hidden_items_password: 'hashed_password' });

            await db('bookmarks').insert([
                {
                    user_id: user.id,
                    title: 'Public Bookmark',
                    url: 'https://public.com',
                    hidden: false,
                },
                {
                    user_id: user.id,
                    title: 'Hidden Bookmark',
                    url: 'https://secret.com',
                    hidden: true,
                },
            ]);

            await db('notes').insert([
                {
                    user_id: user.id,
                    title: 'Public Note',
                    content: 'Public content',
                    hidden: false,
                },
                {
                    user_id: user.id,
                    title: 'Hidden Note',
                    content: 'Secret content',
                    hidden: true,
                },
            ]);

            await db('bangs').insert([
                {
                    user_id: user.id,
                    trigger: '!public',
                    name: 'Public Action',
                    url: 'https://public-action.com',
                    action_type: 'redirect',
                    hidden: false,
                },
                {
                    user_id: user.id,
                    trigger: '!hidden',
                    name: 'Hidden Action',
                    url: 'https://secret-action.com',
                    action_type: 'redirect',
                    hidden: true,
                },
            ]);

            const response = await agent
                .post('/settings/data/export')
                .send({
                    options: ['bookmarks', 'notes', 'actions'],
                })
                .expect(200);

            const exportData = JSON.parse(response.text);

            expect(exportData.bookmarks).toHaveLength(2);

            const publicBookmark = exportData.bookmarks.find(
                (b: any) => b.title === 'Public Bookmark',
            );

            const hiddenBookmark = exportData.bookmarks.find(
                (b: any) => b.title === 'Hidden Bookmark',
            );

            expect(publicBookmark.hidden).toBe(0);
            expect(hiddenBookmark.hidden).toBe(1);

            expect(exportData.notes).toHaveLength(2);
            const publicNote = exportData.notes.find((n: any) => n.title === 'Public Note');
            const hiddenNote = exportData.notes.find((n: any) => n.title === 'Hidden Note');
            expect(publicNote.hidden).toBe(0);
            expect(hiddenNote.hidden).toBe(1);

            expect(exportData.actions).toHaveLength(2);
            const publicAction = exportData.actions.find((a: any) => a.trigger === '!public');
            const hiddenAction = exportData.actions.find((a: any) => a.trigger === '!hidden');
            expect(publicAction.hidden).toBe(0);
            expect(hiddenAction.hidden).toBe(1);
        });
    });

    describe('POST /settings/hidden-password', () => {
        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent
                .post('/settings/hidden-password')
                .send({ newPassword: 'test1234' })
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should set a new password and update the session', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/hidden-password')
                .send({ newPassword: 'test1234' })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.hidden_items_password).not.toBeNull();

            const response = await agent.get('/settings/account').expect(200);
            expect(response.text).toContain('Current Password');
            expect(response.text).toContain('Update Password');
        });

        it('should update password and update the session', async () => {
            const { agent, user } = await authenticateAgent(app);
            const bcrypt = await import('bcrypt');

            await agent
                .post('/settings/hidden-password')
                .send({ newPassword: 'oldpass' })
                .expect(302);

            await agent
                .post('/settings/hidden-password')
                .send({
                    currentPassword: 'oldpass',
                    newPassword: 'newpass1234',
                    confirmPassword: 'newpass1234',
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();

            const isNewPassword = await bcrypt.compare(
                'newpass1234',
                updatedUser.hidden_items_password,
            );

            expect(isNewPassword).toBe(true);
        });

        it('should remove password and update the session', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent
                .post('/settings/hidden-password')
                .send({ newPassword: 'testpass' })
                .expect(302);

            await agent
                .post('/settings/hidden-password')
                .send({
                    currentPassword: 'testpass',
                    removePassword: 'on',
                })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.hidden_items_password).toBeNull();

            const response = await agent.get('/settings/account').expect(200);
            expect(response.text).toContain('Set Password');
            expect(response.text).not.toContain('Update Password');
        });

        it('should sync hidden_items_password to session after setting', async () => {
            const { agent } = await authenticateAgent(app);

            const responseBefore = await agent.get('/settings/account').expect(200);
            expect(responseBefore.text).toContain('"hidden_items_password":null');

            await agent
                .post('/settings/hidden-password')
                .send({ newPassword: 'newpass123' })
                .expect(302);

            const responseAfter = await agent.get('/settings/account').expect(200);
            expect(responseAfter.text).not.toContain('"hidden_items_password":null');
            expect(responseAfter.text).toMatch(/"hidden_items_password":"\$2[aby]\$/);
        });
    });

    describe('POST /api/settings/theme', () => {
        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent.post('/api/settings/theme').send({ theme: 'dark' }).expect(401);
        });

        it('should update theme to dark', async () => {
            const { agent, user } = await authenticateAgent(app);

            const response = await agent
                .post('/api/settings/theme')
                .send({ theme: 'dark' })
                .expect(200);

            expect(response.body).toEqual({ success: true, theme: 'dark' });

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.theme).toBe('dark');
        });

        it('should update theme to light', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users').where({ id: user.id }).update({ theme: 'dark' });

            const response = await agent
                .post('/api/settings/theme')
                .send({ theme: 'light' })
                .expect(200);

            expect(response.body).toEqual({ success: true, theme: 'light' });

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.theme).toBe('light');
        });

        it('should reject invalid theme', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent
                .post('/api/settings/theme')
                .send({ theme: 'invalid' })
                .expect(400);

            expect(response.body).toEqual({ error: 'Invalid theme' });
        });

        it('should reject system theme', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent
                .post('/api/settings/theme')
                .send({ theme: 'system' })
                .expect(400);

            expect(response.body).toEqual({ error: 'Invalid theme' });
        });

        it('should reject missing theme', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.post('/api/settings/theme').send({}).expect(400);

            expect(response.body).toEqual({ error: 'Invalid theme' });
        });
    });

    describe('POST /settings/create-api-key', () => {
        it('should require authentication', async () => {
            const agent = await createUnauthenticatedAgent(app);
            await agent
                .post('/settings/create-api-key')
                .send({})
                .expect(302)
                .expect('Location', '/?modal=login');
        });

        it('should create an API key and update the database', async () => {
            const { agent, user } = await authenticateAgent(app);

            const initialUser = await db('users').where({ id: user.id }).first();
            expect(initialUser.api_key).toBeNull();
            expect(initialUser.api_key_version).toBe(0);

            await agent
                .post('/settings/create-api-key')
                .send({})
                .expect(302)
                .expect('Location', '/settings/account');

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.api_key).not.toBeNull();
            expect(updatedUser.api_key_version).toBe(1);
            expect(updatedUser.api_key_created_at).not.toBeNull();
        });

        it('should update session so account page shows API key UI', async () => {
            const { agent } = await authenticateAgent(app);

            await agent.post('/settings/create-api-key').send({}).expect(302);

            const response = await agent.get('/settings/account').expect(200);

            expect(response.text).toContain('view-or-hide-button');
            expect(response.text).toContain('Regenerate');
            expect(response.text).not.toContain('click to generate api key');
        });

        it('should increment api_key_version on regeneration', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent.post('/settings/create-api-key').send({}).expect(302);

            const firstUser = await db('users').where({ id: user.id }).first();
            expect(firstUser.api_key_version).toBe(1);
            const firstKey = firstUser.api_key;

            await agent.post('/settings/create-api-key').send({}).expect(302);

            const secondUser = await db('users').where({ id: user.id }).first();
            expect(secondUser.api_key_version).toBe(2);
            expect(secondUser.api_key).not.toBe(firstKey);
        });
    });

    describe('GET /api/settings/api-key', () => {
        it('should require authentication', async () => {
            await request(app).get('/api/settings/api-key').expect(401);
        });

        it('should return 404 if user has no API key', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.get('/api/settings/api-key').expect(404);

            expect(response.body.error).toBe('API key not found');
        });

        it('should return API key if user has one', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users').where({ id: user.id }).update({
                api_key: 'test-api-key-12345',
                api_key_version: 1,
            });

            const response = await agent.get('/api/settings/api-key').expect(200);

            expect(response.body.api_key).toBe('test-api-key-12345');
        });

        it('should return fresh data from database not cached session', async () => {
            const { agent, user } = await authenticateAgent(app);

            await db('users').where({ id: user.id }).update({
                api_key: 'initial-key',
                api_key_version: 1,
            });

            const response1 = await agent.get('/api/settings/api-key').expect(200);
            expect(response1.body.api_key).toBe('initial-key');

            await db('users').where({ id: user.id }).update({
                api_key: 'updated-key',
                api_key_version: 2,
            });

            const response2 = await agent.get('/api/settings/api-key').expect(200);
            expect(response2.body.api_key).toBe('updated-key');
        });
    });

    describe('POST /settings/danger-zone/bulk-delete', () => {
        it('should update session when deleting API keys', async () => {
            const { agent, user } = await authenticateAgent(app);

            await agent.post('/settings/create-api-key').send({}).expect(302);

            const userWithKey = await db('users').where({ id: user.id }).first();
            expect(userWithKey.api_key).not.toBeNull();

            await agent
                .post('/settings/danger-zone/bulk-delete')
                .send({ delete_options: ['api_keys'] })
                .expect(302);

            const updatedUser = await db('users').where({ id: user.id }).first();
            expect(updatedUser.api_key).toBeNull();
            expect(updatedUser.api_key_version).toBe(0);

            const response = await agent.get('/settings/account').expect(200);
            expect(response.text).toContain('click to generate api key');
            expect(response.text).not.toContain('Regenerate');
        });

        it('should sync api key fields to session after bulk delete', async () => {
            const { agent } = await authenticateAgent(app);

            await agent.post('/settings/create-api-key').send({}).expect(302);

            const responseWithKey = await agent.get('/settings/account').expect(200);
            expect(responseWithKey.text).toContain('"api_key_version":1');
            expect(responseWithKey.text).not.toContain('"api_key":null');

            await agent
                .post('/settings/danger-zone/bulk-delete')
                .send({ delete_options: ['api_keys'] })
                .expect(302);

            const responseAfterDelete = await agent.get('/settings/account').expect(200);
            expect(responseAfterDelete.text).toContain('"api_key":null');
            expect(responseAfterDelete.text).toContain('"api_key_version":0');
        });
    });
});

describe('Account deletion with a requested export', () => {
    let originalMail: typeof ctx.utils.mail;

    beforeEach(() => {
        originalMail = ctx.utils.mail;
    });

    afterEach(() => {
        ctx.utils.mail = originalMail;
        vi.restoreAllMocks();
    });

    function prepareTransport() {
        const transporter = ctx.libs.nodemailer.createTransport({ streamTransport: true });
        const sendMail = vi.spyOn(transporter, 'sendMail');
        vi.spyOn(ctx.libs.nodemailer, 'createTransport').mockReturnValue(transporter);
        ctx.utils.mail = createMail({
            ...ctx,
            config: { ...ctx.config, app: { ...ctx.config.app, env: 'production' } },
        });

        return sendMail;
    }

    it('should retain the account, data, and session when export delivery fails', async () => {
        const { agent, user } = await authenticateAgent(app);
        await db('bookmarks').insert({
            user_id: user.id,
            title: 'Keep me',
            url: 'https://example.com',
        });
        const sendMail = prepareTransport();
        sendMail.mockRejectedValueOnce(new Error('SMTP unavailable'));

        const response = await agent
            .post('/settings/danger-zone/delete')
            .set('Accept', 'application/json')
            .send({ confirmation: 'DELETE ACCOUNT', export_options: ['json'] })
            .expect(503);

        expect(response.body.message).toContain('Your account and data have been kept');
        expect(await db('users').where('id', user.id).first()).toBeDefined();
        expect(await db('bookmarks').where('user_id', user.id)).toHaveLength(1);
        await agent.get('/settings/account').expect(200);
    });

    it('should retain the account when a requested export section cannot be read', async () => {
        const { agent, user } = await authenticateAgent(app);
        const sendMail = prepareTransport();
        await db.schema.renameTable('notes', 'unavailable_export_notes');

        try {
            await agent
                .post('/settings/danger-zone/delete')
                .set('Accept', 'application/json')
                .send({ confirmation: 'DELETE ACCOUNT', export_options: ['json'] })
                .expect(503);
            expect(await db('users').where('id', user.id).first()).toBeDefined();
            expect(sendMail).not.toHaveBeenCalled();
        } finally {
            await db.schema.renameTable('unavailable_export_notes', 'notes');
        }

        await agent.get('/settings/account').expect(200);
    });

    it('should delete the account after the requested export is accepted by the transport', async () => {
        const { agent, user } = await authenticateAgent(app);
        const sendMail = prepareTransport();

        await agent
            .post('/settings/danger-zone/delete')
            .send({ confirmation: 'DELETE ACCOUNT', export_options: ['json', 'html'] })
            .expect(302);

        expect(sendMail).toHaveBeenCalledOnce();
        expect(sendMail.mock.calls[0]?.[0].attachments).toHaveLength(2);
        expect(await db('users').where('id', user.id).first()).toBeUndefined();
        await agent.get('/settings/account').expect(302).expect('Location', '/?modal=login');
    });

    it('should delete without sending mail when no export is requested', async () => {
        const { agent, user } = await authenticateAgent(app);
        const sendMail = prepareTransport();

        await agent
            .post('/settings/danger-zone/delete')
            .send({ confirmation: 'DELETE ACCOUNT' })
            .expect(302);

        expect(sendMail).not.toHaveBeenCalled();
        expect(await db('users').where('id', user.id).first()).toBeUndefined();
    });
});
