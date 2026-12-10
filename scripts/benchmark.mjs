import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';

// Exercise production handlers and template caches against a fresh, in-memory SQLite database.
process.env.APP_ENV = 'production';
process.env.NODE_ENV = 'testing';
const { knexConfig } = await import('../dist/src/db/knexfile.js');
assert.equal(knexConfig.connection.filename, ':memory:');
const { createApp } = await import('../dist/src/app.js');
const { createUser } = await import('../src/tests/test-db.ts');
const { createRequestFixture } = await import('../src/tests/http-fixtures.ts');
const { app, ctx } = await createApp();
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');

try {
    const user = await createUser(ctx.db, 'benchmark@example.test');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const token = ctx.utils.auth.generateMagicLink({ email: user.email });
    const login = await fetch(`${origin}/auth/magic/${token}`, {
        redirect: 'manual',
        headers: { 'x-forwarded-proto': 'https' },
    });
    assert.equal(login.status, 302);
    const cookie = login.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; ');
    assert.ok(cookie);
    await login.text();
    await ctx
        .db('bookmarks')
        .insert({ user_id: user.id, title: 'Benchmark', url: 'https://example.test' });

    let paths = [
        '/healthz',
        '/?q=!g+benchmark',
        '/bangs',
        '/bangs?sort_key=d&direction=desc&page=2&per_page=25',
        '/bangs?search=google&per_page=25',
        '/api/collections',
    ];
    const addressBar = process.argv.includes('--address-bar');
    const destinations = new Map();
    const guestPath = '/?' + new URLSearchParams({ q: '!g guest' });
    let guestCookie = '';
    if (addressBar) {
        const count = Number(process.env.BENCH_SHORTCUTS ?? 0);
        assert.ok(Number.isSafeInteger(count) && count >= 0);
        if (count > 0) {
            await ctx.db.raw(
                `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i < ?)
                INSERT INTO bangs(user_id, trigger, name, url)
                SELECT ?, '!fixture' || i, 'Fixture ' || i, 'https://example.test' FROM n`,
                [count, user.id],
            );
        }
        await ctx.db('bangs').insert({
            user_id: user.id,
            trigger: '!custom',
            name: 'Custom',
            action_type: 'search',
            url: 'https://example.test/?q={query}',
        });
        const [tabId] = await ctx
            .db('tabs')
            .insert({ user_id: user.id, trigger: '!group', title: 'Group' });
        for (const [query, target] of [
            ['plain words', 'https://duckduckgo.com/?q=plain%20words'],
            ['!g warm', 'https://www.google.com/search?q=warm'],
            ['!custom two words', 'https://example.test/?q=two%20words'],
            ['!group', `/tabs/${tabId}/launch`],
            ['@notes two words', '/notes?search=two%20words'],
            ['!find two words', '/search?q=two%20words&type=global'],
            ['!unknownfixture', 'https://duckduckgo.com/?q=unknownfixture'],
            ['!g cold', 'https://www.google.com/search?q=cold'],
        ])
            destinations.set('/?' + new URLSearchParams({ q: query }), target);
        destinations.set(guestPath, 'https://www.google.com/search?q=guest');
        paths = [...destinations.keys()];
    }
    const samples = new Map(paths.map((path) => [path, []]));
    const tableHashes = new Map();
    for (let round = 0; round < (addressBar ? 12 : 16); round++) {
        for (const path of paths) {
            if (addressBar && path.endsWith('+cold')) {
                ctx.utils.search.invalidateTriggerCache(user.id);
            }
            const start = performance.now();
            const response = await fetch(`${origin}${path}`, {
                headers: {
                    cookie: path === guestPath ? guestCookie : cookie,
                    ...(path === guestPath && { 'x-forwarded-for': '192.0.2.1' }),
                    'x-forwarded-proto': 'https',
                    ...(addressBar && { accept: 'text/html' }),
                },
                redirect: 'manual',
            });
            const body = await response.text();
            const elapsed = performance.now() - start;
            if (path === guestPath) {
                guestCookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? guestCookie;
                assert.ok(guestCookie);
                if (round === 10) {
                    assert.equal(response.status, 200);
                    assert.match(body, /You have used 10 out of 60 searches/);
                    continue;
                }
            }
            if (addressBar) {
                assert.equal(response.status, 302, path);
                assert.equal(response.headers.get('location'), destinations.get(path), path);
            } else if (path.startsWith('/?')) {
                assert.equal(response.status, 302);
                assert.equal(
                    response.headers.get('location'),
                    'https://www.google.com/search?q=benchmark',
                );
            } else {
                assert.equal(response.status, 200, path);
                if (path.startsWith('/bangs')) {
                    const rows = body.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0];
                    assert.ok(rows?.includes('<tr>'));
                    const digest = createHash('sha256').update(rows).digest('hex');
                    assert.equal(digest, tableHashes.get(path) ?? digest);
                    tableHashes.set(path, digest);
                }
                if (path.startsWith('/api/'))
                    assert.equal(JSON.parse(body).bookmarks.data[0].title, 'Benchmark');
            }
            if (round >= 3) samples.get(path).push(elapsed);
        }
    }

    if (!addressBar) {
        const req = createRequestFixture({
            query: {},
            user: { ...user, column_preferences: JSON.parse(user.column_preferences) },
        });
        const parsing = [];
        for (let batch = 0; batch < 16; batch++) {
            const start = performance.now();
            let sum = 0;
            for (let i = 0; i < 1000; i++)
                sum += ctx.utils.request.extractPaginationParams(req, 'bookmarks').perPage;
            const elapsed = (performance.now() - start) / 1000;
            assert.equal(sum, 10000);
            if (batch >= 3) parsing.push(elapsed);
        }
        samples.set('Pagination parameters (per call)', parsing);
    }

    for (const [name, times] of samples) {
        times.sort((a, b) => a - b);
        console.log(
            JSON.stringify({
                name,
                medianMs: times[Math.floor(times.length / 2)],
                samplesMs: times,
                rowsSha256: tableHashes.get(name),
            }),
        );
    }
} finally {
    await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
    );
    await ctx.db.destroy();
}
