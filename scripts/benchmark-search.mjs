import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { withBenchmarkApp } from './benchmark-app.mjs';

// One request at a time. The stage boundaries use the same monotonic clock as the HTTP client.
async function instrument({ app, ctx, server }, request) {
    let marks = {};
    let store;
    server.prependListener('request', (req, res) => {
        marks.incoming = performance.now();
        res.once('finish', () => {
            marks.finished = performance.now();
            store = req.sessionStore;
        });
    });
    await request('warmup');
    for (const method of ['get', 'touch']) {
        const original = store[method];
        store[method] = function (...args) {
            marks[method + 'Start'] = performance.now();
            const callback = args.pop();
            return original.call(this, ...args, (...result) => {
                marks[method + 'End'] = performance.now();
                callback(...result);
            });
        };
    }
    const search = ctx.utils.search.search;
    ctx.utils.search.search = function (...args) {
        marks.search = performance.now();
        return search.apply(this, args);
    };
    const redirect = app.response.redirect;
    app.response.redirect = function (...args) {
        marks.redirect = performance.now();
        return redirect.apply(this, args);
    };
    return async (query) => {
        marks = {};
        const result = await request(query);
        const { start, end } = result;
        const read = marks.getEnd - marks.getStart;
        const touch = marks.touchEnd - marks.touchStart;
        const times = {
            client: marks.incoming - start + end - marks.finished,
            sessionRead: read,
            middleware: marks.search - marks.incoming - read,
            search: marks.redirect - marks.search,
            redirectAndFlush: marks.finished - marks.redirect - touch,
            sessionTouch: touch,
            total: end - start,
        };
        for (const value of Object.values(times)) assert.ok(Number.isFinite(value) && value >= 0);
        return { ...result, times };
    };
}

await withBenchmarkApp(
    async (fixture) => {
        const { ctx, user, origin, cookie } = fixture;
        const { Log } = await import('../dist/src/utils/logger.js');
        Log.setLevel('INFO');
        assert.equal((await ctx.db.raw('PRAGMA journal_mode'))[0].journal_mode, 'wal');
        const catalog = Object.keys(ctx.utils.search.searchConfig.bangs);
        let sent = 0;
        async function request(q, base = origin) {
            // Model groups of 80 requests per client inside the isolated loopback fixture.
            const client = Math.floor(sent++ / 80);
            const headers = {
                cookie,
                accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'x-forwarded-proto': 'https',
                'x-forwarded-for': `10.0.${Math.floor(client / 250)}.${(client % 250) + 1}`,
            };
            const url = base + '/?' + new URLSearchParams({ q });
            const start = performance.now();
            const response = await fetch(url, { headers, redirect: 'manual' });
            const body = await response.text();
            const end = performance.now();
            assert.ok(response.status < 500 && response.status !== 429, q);
            const fields = ['location', 'content-type', 'cache-control', 'vary'].map((key) =>
                response.headers.get(key),
            );
            const digest = createHash('sha256')
                .update(JSON.stringify([response.status, ...fields, body]))
                .digest('hex');
            return {
                start,
                end,
                elapsed: end - start,
                digest,
                status: response.status,
                location: fields[0],
            };
        }
        await ctx.db('bangs').insert({
            user_id: user.id,
            trigger: '!fixturecustom',
            name: 'Fixture',
            url: 'https://example.test',
        });
        const [tabId] = await ctx
            .db('tabs')
            .insert({ user_id: user.id, trigger: '!fixturetab', title: 'Fixture' });
        await request('warmup');
        if (process.argv.includes('--commands')) {
            // Keep third-party title, screenshot and favicon requests out of write timings.
            ctx.utils.util.fetchPageTitle = async () => 'Fixture';
            ctx.utils.util.prefetchAssets = () => {};
            for (let i = 0; i < 100; i++) {
                const url = `https://example.test/fixture/${i}`;
                const cases = [
                    ['!add', `!add sample ${url}`],
                    ['!edit', '!edit sample !renamed'],
                    ['!del', '!del renamed'],
                    ['!bm', `!bm Orchid ${url}`],
                    ['!note', '!note Orchid | Fixture'],
                    ['!remind', '!remind weekly | Orchid'],
                    ['!find', '!find orchid'],
                ];
                for (const [command, q] of cases) {
                    const result = await request(q);
                    assert.equal(
                        result.status,
                        command === '!find' || command === '!bm' ? 302 : 200,
                        q,
                    );
                    if (command === '!bm') assert.equal(result.location, url);
                    if (command === '!find')
                        assert.equal(result.location, '/search?q=orchid&type=global');
                    if (i >= 20) console.log(JSON.stringify({ q: command, ms: result.elapsed }));
                }
            }
            for (const table of ['bookmarks', 'notes', 'reminders']) {
                const [{ count }] = await ctx
                    .db(table)
                    .where({ user_id: user.id })
                    .count('* as count');
                assert.equal(count, 100, table);
            }
            assert.equal(
                (await ctx.db('bangs').where({ user_id: user.id }).select('trigger')).length,
                1,
            );
            return;
        }
        if (process.argv.includes('--all-bangs')) {
            for (let i = 0; i < 240; i++) {
                for (const [q, expected] of [
                    ['plain words', 'https://duckduckgo.com/?q=plain%20words'],
                    ['!g everyday', 'https://www.google.com/search?q=everyday'],
                ]) {
                    const result = await request(q);
                    assert.equal(result.status, 302);
                    assert.equal(result.location, expected);
                    if (i >= 40)
                        console.log(JSON.stringify({ q, ms: result.elapsed, workload: 'warm' }));
                }
            }
            const terms = ['', ' orchid'];
            if (process.argv.includes('--reverse')) {
                catalog.reverse();
                terms.reverse();
            }
            for (const trigger of catalog) {
                for (const term of terms) {
                    const q = '!' + trigger + term;
                    const result = await request(q);
                    console.log(
                        JSON.stringify({
                            q,
                            ms: result.elapsed,
                            status: result.status,
                            digest: result.digest,
                        }),
                    );
                }
            }
            return;
        }
        const control = createServer((_req, res) => {
            res.writeHead(302, { location: 'https://example.test/', 'content-type': 'text/html' });
            res.end('Redirecting');
        }).listen(0, '127.0.0.1');
        await once(control, 'listening');
        try {
            const base = `http://127.0.0.1:${control.address().port}`;
            for (let i = 0; i < 240; i++) {
                const { elapsed, status } = await request('plain words', base);
                assert.equal(status, 302);
                if (i >= 40)
                    console.log(JSON.stringify({ q: 'HTTP control', times: { total: elapsed } }));
            }
        } finally {
            await new Promise((resolve) => control.close(resolve));
        }
        const measure = await instrument(fixture, request);
        const groups = new Map([
            ['plain words', 'https://duckduckgo.com/?q=plain%20words'],
            ['!g orchid', 'https://www.google.com/search?q=orchid'],
            ['!fixturecustom', 'https://example.test'],
            ['!fixturetab', `/tabs/${tabId}/launch`],
            ['@notes orchid', '/notes?search=orchid'],
        ]);
        for (let round = 0; round < 240; round++) {
            for (const [q, target] of groups) {
                const { times, status, location } = await measure(q);
                assert.equal(status, 302);
                assert.equal(location, target);
                if (round >= 40) console.log(JSON.stringify({ q, times }));
            }
        }
    },
    { disk: true },
);
