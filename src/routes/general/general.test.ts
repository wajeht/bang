import { authenticateAgent, authenticateAdminAgent } from '../../tests/api-test-utils.js';
import request from 'supertest';
import { app, ctx, db, createTestUser } from '../../tests/test-setup.js';
import { describe, it, expect } from 'vite-plus/test';

describe('General Routes', () => {
    describe('GET /', () => {
        it('should return home page', async () => {
            const response = await request(app).get('/').expect(200);

            expect(response.text).toContain('Bang');
        });

        it('should show home page for authenticated users', async () => {
            const { agent } = await authenticateAgent(app);

            const response = await agent.get('/').expect(200);
            expect(response.text).toContain('Bang');
        });

        it('should redirect plain searches without loading triggers or branding', async () => {
            const { agent, user } = await authenticateAgent(app);
            ctx.utils.search.invalidateTriggerCache(user.id);
            ctx.models.settings.invalidateCache();

            const queries: Array<string> = [];
            const setupQuery = /\bfrom\s+[`"]?(?:bangs|tabs|settings)\b/i;

            function recordQuery(query: { sql: string }) {
                queries.push(query.sql);
            }

            db.on('query', recordQuery);

            try {
                await agent
                    .get('/?q=release+checklist')
                    .expect(302)
                    .expect('Location', 'https://duckduckgo.com/?q=release%20checklist');
                expect(queries.filter((sql) => setupQuery.test(sql))).toEqual([]);
            } finally {
                db.off('query', recordQuery);
            }
        });

        it('should handle a pending login notice during a search redirect as usual', async () => {
            const user = await createTestUser('search-notice@example.com');
            const agent = request.agent(app);
            const token = ctx.utils.auth.generateMagicLink({ email: user.email });
            const notice = `Welcome ${user.username}`;

            await agent.get(`/auth/magic/${token}`).expect(302);
            const firstHome = await agent.get('/').expect(200);
            expect(firstHome.text).toContain(notice);

            await agent.get(`/auth/magic/${token}`).expect(302);
            await agent.get('/').query({ q: '!g rust' }).expect(302);

            const homeAfterSearch = await agent.get('/').expect(200);
            expect(homeAfterSearch.text).not.toContain(notice);
        });

        it.each([
            ['release checklist', 'https://duckduckgo.com/?q=release%20checklist'],
            ['!g rust', 'https://www.google.com/search?q=rust'],
        ])(
            'should reuse the session token for %s without rewriting the session',
            async (q, url) => {
                const { agent } = await authenticateAgent(app);
                const writes: Array<string> = [];

                function recordWrite({ sql }: { sql: string }) {
                    if (sql.startsWith('insert into `sessions`')) {
                        writes.push(sql);
                    }
                }

                db.on('query', recordWrite);

                try {
                    await agent.get('/').query({ q }).expect(302).expect('Location', url);
                    expect(writes).toEqual([]);
                } finally {
                    db.off('query', recordWrite);
                }
            },
        );
    });

    describe('GET /healthz', () => {
        it('should return 200 status when database is connected (JSON response)', async () => {
            const response = await request(app)
                .get('/healthz')
                .set('Content-Type', 'application/json')
                .expect(200);

            expect(response.headers['content-type']).toMatch(/application\/json/);
            expect(response.body).toHaveProperty('status', 'ok');
            expect(response.body).toHaveProperty('database', 'connected');
        });

        it('should return 200 status when database is connected (HTML response)', async () => {
            const response = await request(app)
                .get('/healthz')
                .set('Accept', 'text/html')
                .expect(200);

            expect(response.text).toContain('ok');
        });
    });

    describe('GET /bangs', () => {
        it('should preserve search ordering after browsing by rank', async () => {
            const { agent } = await authenticateAgent(app);
            const browseUrl = '/bangs?sort_key=r&direction=desc&per_page=25';
            const searchUrl = `${browseUrl}&search=google`;

            const cold = await agent.get(searchUrl).expect(200);
            await agent.get(browseUrl).expect(200);
            const warm = await agent.get(searchUrl).expect(200);

            const results = /<tbody>[\s\S]*?<\/tbody>/;
            expect(cold.text.match(results)?.[0]).toContain('<mark>google</mark>');
            expect(warm.text.match(results)?.[0]).toBe(cold.text.match(results)?.[0]);
        });
    });

    describe('GET /search', () => {
        it('should redirect to search results', async () => {
            await request(app).get('/search').query({ q: 'test query' }).expect(302);
        });

        it('should handle empty search query', async () => {
            await request(app).get('/search').expect(302);
        });

        it('should find tabs by child links and show their item counts in HTML', async () => {
            const { agent, user } = await authenticateAgent(app);

            const [{ id }] = await db('tabs')
                .insert({ user_id: user.id, title: 'Saved collection', trigger: '!saved' })
                .returning('id');

            await db('tab_items').insert([
                { tab_id: id, title: 'onlyhere link 100%', url: 'https://example.com/one' },
                { tab_id: id, title: 'Other link', url: 'https://example.com/two' },
            ]);

            const other = await createTestUser('other@example.com');

            await db('tabs').insert({
                user_id: other.id,
                title: 'onlyhere 100% other collection',
                trigger: '!othersaved',
            });

            const html = await agent.get('/search?q=onlyhere').expect(200);

            expect(html.text).toContain('Saved collection');
            expect(html.text).toContain('2 items');
            expect(html.text).toContain(`/tabs/${id}/launch`);
            expect(html.text).not.toContain('other collection');

            const json = await agent.get('/search?q=onlyhere').accept('json').expect(200);

            expect(json.body.results.tabs).toMatchObject([
                { id, items_count: 2, items: [{ title: '<mark>onlyhere</mark> link 100%' }] },
            ]);

            const literal = await agent
                .get('/search')
                .query({ q: '100%' })
                .accept('json')
                .expect(200);

            expect(literal.body.results.tabs).toMatchObject([
                { id, items_count: 2, items: [{ title: 'onlyhere link <mark>100%</mark>' }] },
            ]);
        });

        it('should preserve note preview highlighting and return full content in JSON', async () => {
            const { agent, user } = await authenticateAgent(app);
            const query = 'deploymentchecklist';
            const content = `${'.'.repeat(92)} ${query} & ${'extra detail '.repeat(20)}`;
            const laterMatch = `${'📝 Extra detail '.repeat(100)}${query}`;

            await db('notes').insert([
                { user_id: user.id, title: 'Release notes', content },
                { user_id: user.id, title: 'Project notes', content: laterMatch },
            ]);

            const highlighted = ctx.utils.html.highlightSearchTerm(content, query) ?? '';
            const html = await agent.get('/search').query({ q: query }).expect(200);
            expect(html.text).toContain(`${highlighted.slice(0, 100)}...`);
            expect(html.text).toContain('Project notes');

            const json = await agent.get('/search').query({ q: query }).accept('json').expect(200);
            expect(json.body.results.notes.data).toHaveLength(2);
            expect(json.body.results.notes.data).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ title: 'Release notes', content: highlighted }),
                    expect.objectContaining({
                        title: 'Project notes',
                        content: ctx.utils.html.highlightSearchTerm(laterMatch, query),
                    }),
                ]),
            );
        });
    });

    describe('GET /metrics', () => {
        it('should redirect unauthenticated requests to login', async () => {
            const response = await request(app).get('/metrics').expect(302);
            expect(response.headers.location).toContain('login');
        });

        it('should return 401 for non-admin users', async () => {
            const { agent } = await authenticateAgent(app);
            await agent.get('/metrics').expect(401);
        });

        it('should return metrics for admin users', async () => {
            const { agent } = await authenticateAdminAgent(app);
            const response = await agent.get('/metrics').expect(200);

            expect(response.body).toHaveProperty('memory');
            expect(response.body.memory).toHaveProperty('rss');
            expect(response.body.memory).toHaveProperty('heapTotal');
            expect(response.body.memory).toHaveProperty('heapUsed');
            expect(response.body.memory).toHaveProperty('external');

            expect(response.body).toHaveProperty('cpu');
            expect(response.body.cpu).toHaveProperty('user');
            expect(response.body.cpu).toHaveProperty('system');

            expect(response.body).toHaveProperty('process');
            expect(response.body.process).toHaveProperty('uptime');
            expect(response.body.process).toHaveProperty('pid');
            expect(response.body.process).toHaveProperty('nodeVersion');

            expect(response.body).toHaveProperty('env');
        });
    });

    describe('Error handling', () => {
        it('should return 404 for non-existent routes', async () => {
            await request(app).get('/non-existent-route').expect(404);
        });
    });
});
