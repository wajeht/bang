import { expect, onTestFinished, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { setupApp } from '../test/helpers/app.ts';
import { createApp } from './app.ts';

test.each(['/healthz', '/api/health'])('%s reports a healthy server', async (path) => {
    const response = await setupApp().app.request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok' });
});

test('a closed database makes the server unhealthy', async () => {
    const { app, context, logger } = setupApp();
    context.close();
    expect((await app.request('/healthz')).status).toBe(503);
    expect(logger.error).toHaveBeenCalledWith('health.database.failed');
});

test('unknown API paths answer with JSON', async () => {
    const client = await setupApp().signIn();
    const response = await client.request('nope');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
});

test('an unexpected error is reported without details for the visitor', async () => {
    const { signIn, context, alerts } = setupApp();
    const client = await signIn();
    context.notes.create = () => {
        throw new TypeError('broken');
    };
    const note = { title: 'x', content: 'x' };
    expect(await client.error('notes?a=1', 'POST', note)).toBe(
        'Something went wrong. Please try again.',
    );
    expect(alerts.send).toHaveBeenCalledWith(
        expect.objectContaining({
            path: '/api/notes',
            user: 'ana@example.com',
            query: { a: '1' },
            body: note,
            error: expect.any(TypeError),
        }),
    );
});

test('trying too many passwords stops', async () => {
    const client = setupApp().createClient();
    const confirm = () => client.status('auth/login/confirm', 'POST', { token: 'x' });
    for (let attempt = 0; attempt < 30; attempt += 1) expect(await confirm()).toBe(400);
    expect(await confirm()).toBe(429);
    expect(await client.status('site')).toBe(200);
});

test('only admins see the metrics', async () => {
    const { signIn } = setupApp();
    expect(await (await signIn('admin')).get('metrics')).toMatchObject({ bun: Bun.version });
    expect(await (await signIn()).status('metrics')).toBe(403);
});

test('pages get the app, and only hashed assets are cached', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'bang-'));
    onTestFinished(() => rmSync(directory, { recursive: true }));
    await Bun.write(join(directory, 'index.html'), '<title>Bang</title>PAGE_NONCE');
    await Bun.write(join(directory, 'assets/app-123.js'), 'bang()');
    const app = createApp(setupApp().context, directory);
    const open = (path: string) => app.request(path, { headers: { Accept: 'text/html' } });

    const nonces = new Set<string>();
    for (const path of ['/', '/notes/1', '/search']) {
        const response = await open(path);
        const [, nonce = ''] = (await response.text()).split('<title>Bang</title>');
        expect(nonce).not.toBe('PAGE_NONCE');
        expect(response.headers.get('content-security-policy')).toContain(`'nonce-${nonce}'`);
        expect(response.headers.get('cache-control')).toBe('no-cache');
        nonces.add(nonce);
    }
    expect(nonces.size).toBe(3);
    expect((await open('/assets/app-123.js')).headers.get('cache-control')).toContain('immutable');
    expect((await open('/assets/missing.js')).status).toBe(404);
});
