import { expect, test, vi } from 'bun:test';
import { createPreviews } from './previews.ts';

test('a new page gets its screenshot and favicon', async () => {
    const request = vi.fn(async (_url: string) => {});
    await createPreviews({ request }).prepare('https://example.com/a?b=c');
    expect(request.mock.calls.map(([url]) => url)).toEqual([
        'https://screenshot.jaw.dev/?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3Dc',
        'https://favicon.jaw.dev/?url=example.com',
    ]);
});

test('many pages go five at a time, and failures don’t stop the rest', async () => {
    let open = 0;
    let most = 0;
    const request = vi.fn(async () => {
        most = Math.max(most, ++open);
        await Bun.sleep(1);
        open--;
        throw new Error('offline');
    });
    const urls = Array.from({ length: 12 }, (_, index) => `https://example.com/${index}`);
    await createPreviews({ request }).prepareAll(urls);
    expect(request).toHaveBeenCalledTimes(12);
    expect(most).toBe(5);
});
