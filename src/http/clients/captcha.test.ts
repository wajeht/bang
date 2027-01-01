import { expect, onTestFinished, test } from 'bun:test';
import { createCaptcha } from './captcha.ts';

test('an answer is checked with Cap', async () => {
    const requests: unknown[] = [];
    const cap = Bun.serve({
        port: 0,
        async fetch(request) {
            const body = (await request.json()) as { response: string };
            requests.push({ path: new URL(request.url).pathname, body });
            return Response.json({ success: body.response === 'right' });
        },
    });
    onTestFinished(() => cap.stop(true));
    const captcha = createCaptcha({ url: cap.url.href, siteKey: 'site', secret: 'secret' });

    expect(captcha.endpoint).toBe(`${cap.url.href}site/`);
    expect(await captcha.isValid('right')).toBe(true);
    expect(await captcha.isValid('wrong')).toBe(false);
    expect(await captcha.isValid(undefined)).toBe(false);
    expect(requests).toEqual([
        { path: '/siteverify', body: { secret: 'secret', response: 'right' } },
        { path: '/siteverify', body: { secret: 'secret', response: 'wrong' } },
    ]);
});

test('without a secret there is no captcha', async () => {
    const captcha = createCaptcha({ url: 'https://cap.test', siteKey: '', secret: '' });
    expect(captcha.endpoint).toBeNull();
    expect(await captcha.isValid(undefined)).toBe(true);
});
