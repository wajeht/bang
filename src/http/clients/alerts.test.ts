import { expect, test, vi } from 'bun:test';
import { createAlerts } from './alerts.ts';

const alert = {
    method: 'POST',
    path: '/api/auth/unlock',
    error: new Error('broken', { cause: 'disk full' }),
    query: {},
    body: { password: 'hunter2', note: 'x'.repeat(1000) },
};
const logger = { info: vi.fn(), error: vi.fn() };

test('an alert says what broke without giving secrets away', async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) => {});
    const options = { url: 'https://ntfy.test', topic: 'bang', token: 'tk', logger, request };
    await createAlerts(options).send(alert);
    const [url, init] = request.mock.calls[0] ?? [];
    expect(url).toBe('https://ntfy.test/bang?template=bang&markdown=yes');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer tk' });
    const sent = JSON.parse(String(init?.body));
    expect(sent).toMatchObject({
        status: 500,
        errorMessage: 'broken',
        cause: 'disk full',
        user: 'anonymous',
    });
    expect(sent.body).toStartWith('{"password":"[REDACTED]"');
    expect(sent.body).toHaveLength(500);
    expect(sent).not.toHaveProperty('query');
});

test('alerts stay off without an address, and may fail', async () => {
    const request = vi.fn(async () => Promise.reject(new Error('offline')));
    const options = { topic: 'bang', token: '', logger, request };
    await createAlerts({ ...options, url: '' }).send(alert);
    expect(request).not.toHaveBeenCalled();
    await createAlerts({ ...options, url: 'https://ntfy.test' }).send(alert);
    expect(logger.error).toHaveBeenCalledWith('alert.failed', { reason: 'Error: offline' });
});
