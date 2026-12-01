import {
    authenticateAgent,
    authenticateAdminAgent,
    authenticateApiAgent,
} from '../../tests/api-test-utils.js';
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

        it('should preserve the homepage body and ETag when buffering gzip', async () => {
            const { agent } = await authenticateAgent(app);

            await agent.get('/').expect(200);

            const identity = await agent.get('/').set('Accept-Encoding', 'identity').expect(200);

            const gzip = await agent
                .get('/')
                .set('Accept-Encoding', 'gzip, deflate')
                .expect(200)
                .expect('Content-Encoding', 'gzip')
                .expect('Transfer-Encoding', 'chunked')
                .expect('Vary', /Accept-Encoding/i);

            expect(gzip.text).toBe(identity.text);
            expect(gzip.headers.etag).toBe(identity.headers.etag);

            await agent
                .get('/')
                .set('Accept-Encoding', 'gzip, deflate')
                .set('If-None-Match', identity.headers.etag)
                .expect(304);
        });

        it('should compare response bytes before reusing compressed HTML with the same ETag', async () => {
            const { agent } = await authenticateAgent(app);
            const originalEtag = app.get('etag');

            app.set('etag', () => 'W/"shared-tag"');

            try {
                const home = await agent.get('/').set('Accept-Encoding', 'gzip').expect(200);

                await agent.get('/').set('Accept-Encoding', 'gzip').expect(200);

                const about = await agent.get('/about').set('Accept-Encoding', 'gzip').expect(200);

                const identity = await agent
                    .get('/about')
                    .set('Accept-Encoding', 'identity')
                    .expect(200);

                expect(about.headers.etag).toBe(home.headers.etag);
                expect(about.text).toBe(identity.text);
            } finally {
                app.set('etag', originalEtag);
            }
        });

        it('should send plain searches to the default provider without loading triggers', async () => {
            const { agent, user } = await authenticateAgent(app);
            ctx.utils.search.invalidateTriggerCache(user.id);

            const queries: string[] = [];

            function recordQuery(query: { sql: string }) {
                queries.push(query.sql);
            }

            db.on('query', recordQuery);

            try {
                await agent
                    .get('/?q=release+checklist')
                    .expect(302)
                    .expect('Location', 'https://duckduckgo.com/?q=release%20checklist');
                expect(
                    queries.filter(
                        (sql) => sql.includes('from `bangs`') || sql.includes('from `tabs`'),
                    ),
                ).toEqual([]);
            } finally {
                db.off('query', recordQuery);
            }
        });

        it('should refresh a missed built-in override after creation in a large collection', async () => {
            const { agent, user } = await authenticateAgent(app);
            const tabs = [];

            for (let index = 0; index < 129; index++) {
                tabs.push({ user_id: user.id, title: 'Tab group', trigger: `!group${index}` });
            }

            await db('tabs').insert(tabs);
            ctx.utils.search.invalidateTriggerCache(user.id);

            await agent
                .get('/')
                .query({ q: '!g release' })
                .expect(302)
                .expect('Location', 'https://www.google.com/search?q=release');

            await agent
                .post('/api/actions')
                .set('Accept', 'application/json')
                .send({
                    name: 'Custom search',
                    trigger: '!g',
                    url: 'https://example.test/?q={{{s}}}',
                    actionType: 'search',
                })
                .expect(201);

            await agent
                .get('/')
                .query({ q: '!g release' })
                .expect(302)
                .expect('Location', 'https://example.test/?q=release');
        });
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

    it('should serve public assets without database queries for signed-in users', async () => {
        const { agent } = await authenticateAgent(app);
        const queries: string[] = [];

        function recordQuery(query: { sql: string }) {
            queries.push(query.sql);
        }

        db.on('query', recordQuery);

        try {
            await agent
                .get('/style.css')
                .expect(200)
                .expect('Cache-Control', 'public, max-age=31536000, immutable');
            expect(queries).toEqual([]);
        } finally {
            db.off('query', recordQuery);
        }
    });

    it('should verify the API user and reuse an unchanged session', async () => {
        const { agent } = await authenticateApiAgent(app);
        const queries: string[] = [];

        function recordQuery(query: { sql: string }) {
            queries.push(query.sql.toLowerCase().replaceAll('`', '').replaceAll('"', ''));
        }

        db.on('query', recordQuery);

        try {
            const response = await agent.get('/api/notes').expect(200);

            expect(
                queries.filter((sql) => sql.startsWith('select') && sql.includes(' from users')),
            ).toHaveLength(1);
            expect(
                queries.filter((sql) => sql.startsWith('insert') && sql.includes(' into sessions')),
            ).toHaveLength(1);

            const cookie = response.headers['set-cookie']?.[0]?.split(';')[0];
            expect(cookie).toMatch(/^connect\.sid=/);

            const start = queries.length;

            await agent.get('/api/notes').set('Cookie', cookie).expect(200);

            const repeat = queries.slice(start);

            expect(
                repeat.filter((sql) => sql.startsWith('select') && sql.includes(' from users')),
            ).toHaveLength(1);
            expect(
                repeat.some((sql) => sql.startsWith('insert') && sql.includes(' into sessions')),
            ).toBe(false);
            expect(
                repeat.filter((sql) => sql.startsWith('update sessions set expired')),
            ).toHaveLength(1);

            await request(app).get('/notes').set('Cookie', cookie).expect(200);
        } finally {
            db.off('query', recordQuery);
        }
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

    it('should preserve large collections JSON across concurrent compressed responses', async () => {
        const { agent, user } = await authenticateAgent(app);
        const content = 'Release reference 🏹.\n'.repeat(7_000);

        const [note] = await db('notes')
            .insert({ user_id: user.id, title: 'Large reference', content })
            .returning('id');

        const identity = await agent
            .get('/api/collections')
            .set('Accept-Encoding', 'identity')
            .expect(200);

        expect(Buffer.byteLength(identity.text)).toBeGreaterThan(128 * 1024);

        const pending = [];

        for (let visit = 0; visit < 3; visit++) {
            pending.push(
                agent
                    .get('/api/collections')
                    .set('Accept-Encoding', 'gzip')
                    .expect(200)
                    .expect('Content-Encoding', 'gzip'),
            );
        }

        for (const gzip of await Promise.all(pending)) {
            expect(gzip.text).toBe(identity.text);
            expect(gzip.headers.etag).toBe(identity.headers.etag);
        }

        await db('notes').where({ id: note.id }).update({ title: 'Edited reference' });

        const updated = await agent
            .get('/api/collections')
            .set('Accept-Encoding', 'gzip')
            .set('If-None-Match', identity.headers.etag)
            .expect(200);

        expect(updated.body.notes.data[0].title).toBe('Edited reference');
        expect(updated.headers.etag).not.toBe(identity.headers.etag);
    });

    it('should omit tab links only from autocomplete collections', async () => {
        const { agent, user } = await authenticateAgent(app);

        const [{ id }] = await db('tabs')
            .insert({ user_id: user.id, title: 'Saved tab group', trigger: '!savedtabs' })
            .returning('id');

        await db('tab_items').insert({
            tab_id: id,
            title: 'Saved link',
            url: 'https://example.com',
        });

        const suggestions = await agent.get('/api/collections?autocomplete=true').expect(200);
        expect(suggestions.body.tabs.data).toMatchObject([
            { id, title: 'Saved tab group', trigger: '!savedtabs' },
        ]);
        expect(suggestions.body.tabs.data[0]).not.toHaveProperty('items');
        expect(suggestions.body.tabs.data[0]).not.toHaveProperty('items_count');

        const collection = await agent.get('/api/collections').expect(200);
        expect(collection.body.tabs.data).toMatchObject([
            { id, items_count: 1, items: [{ title: 'Saved link', url: 'https://example.com' }] },
        ]);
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
