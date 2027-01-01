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

test('pages get the app, and only hashed assets are cached', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'bang-'));
    onTestFinished(() => rmSync(directory, { recursive: true }));
    await Bun.write(join(directory, 'index.html'), '<title>Bang</title>');
    await Bun.write(join(directory, 'assets/app-123.js'), 'bang()');
    const app = createApp(setupApp().context, directory);
    const open = (path: string) => app.request(path, { headers: { Accept: 'text/html' } });

    for (const path of ['/', '/notes/1', '/search']) {
        const response = await open(path);
        expect(await response.text()).toContain('Bang');
        expect(response.headers.get('cache-control')).toBe('no-cache');
    }
    expect((await open('/assets/app-123.js')).headers.get('cache-control')).toContain('immutable');
    expect((await open('/assets/missing.js')).status).toBe(404);
});
