import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Exercise production handlers and template caches against a fresh SQLite fixture.
process.env.APP_ENV = 'production';
process.env.NODE_ENV = 'testing';
const { knexConfig } = await import('../dist/src/db/knexfile.js');
assert.equal(knexConfig.connection.filename, ':memory:');
const { createApp } = await import('../dist/src/app.js');
const { createUser } = await import('../src/tests/test-db.ts');
export async function withBenchmarkApp(run, { disk = false } = {}) {
    const directory = disk ? await mkdtemp(join(tmpdir(), 'bang-http-bench-')) : null;
    if (directory) knexConfig.connection = { filename: join(directory, 'fixture.sqlite') };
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
        await run({ app, ctx, server, user, origin, cookie });
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        await ctx.db.destroy();
        if (directory) await rm(directory, { recursive: true });
    }
}
