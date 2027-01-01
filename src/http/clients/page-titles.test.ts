import { expect, test, vi } from 'bun:test';
import { createPageTitles } from './page-titles.ts';

const publicAddress = '93.184.216.34';

function setup(respond: (url: string) => Response, addresses = [publicAddress]) {
    const request = vi.fn(async (url: string, _init: BunFetchRequestInit) => respond(url));
    return { request, titles: createPageTitles({ request, resolve: async () => addresses }) };
}
const page = (title: string) => new Response(`<html><head><title>${title}</title></head></html>`);

test('reads the title from the address that was checked', async () => {
    const { request, titles } = setup(() => page('\n Tom &amp; Jerry&#39;s &#x2014;  Home '));
    expect(await titles.find('https://example.com/a?b=c')).toBe("Tom & Jerry's — Home");
    expect(request.mock.calls[0]?.[0]).toBe(`https://${publicAddress}/a?b=c`);
    expect(request.mock.calls[0]?.[1]).toMatchObject({
        headers: { Host: 'example.com' },
        tls: { serverName: 'example.com' },
        redirect: 'manual',
    });
});

test('follows redirects, but only to public addresses', async () => {
    const { titles } = setup((url) =>
        url.endsWith('/start')
            ? new Response(null, { status: 302, headers: { Location: '/end' } })
            : page('End'),
    );
    expect(await titles.find('https://example.com/start')).toBe('End');

    const evil = setup(
        () => new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/' } }),
    );
    expect(await evil.titles.find('https://example.com')).toBeUndefined();
    expect(evil.request).toHaveBeenCalledTimes(1);

    const loop = setup(() => new Response(null, { status: 302, headers: { Location: '/' } }));
    expect(await loop.titles.find('https://example.com')).toBeUndefined();
    expect(loop.request).toHaveBeenCalledTimes(4);
});

test('never asks a local address', async () => {
    const { request, titles } = setup(() => page('Secret'), [publicAddress, '192.168.4.1']);
    for (const url of ['http://localhost', 'http://10.0.0.1', 'http://[::1]', 'file:///etc']) {
        expect(await titles.find(url)).toBeUndefined();
    }
    expect(request).not.toHaveBeenCalled();
});

test('a proxy gets to resolve the name', async () => {
    const request = vi.fn(async (_url: string, _init: BunFetchRequestInit) => page('Hi'));
    const resolve = vi.fn();
    const titles = createPageTitles({ proxy: 'http://proxy.test', request, resolve });
    expect(await titles.find('https://example.com')).toBe('Hi');
    expect(request.mock.calls[0]?.[1]).toMatchObject({ proxy: 'http://proxy.test' });
    expect(await titles.find('http://127.0.0.1')).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
});

test('errors, huge pages and missing titles give nothing', async () => {
    for (const respond of [
        () => new Response('<title>Gone</title>', { status: 404 }),
        () => new Response('<p>Hello'),
        () => page('  '),
        () => new Response('x'.repeat(300_000) + '<title>Late</title>'),
        () => {
            throw new Error('offline');
        },
    ]) {
        expect(await setup(respond).titles.find('https://example.com')).toBeUndefined();
    }
    expect(await setup(() => page('a'.repeat(200))).titles.find('https://x.test')).toHaveLength(
        100,
    );
});
