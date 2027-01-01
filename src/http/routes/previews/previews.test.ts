import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

test('a list can prepare all of its previews', async () => {
    const { signIn, previews } = setupApp();
    const client = await signIn();
    expect(await client.error('previews', 'POST', { section: 'tabs' })).toBe(
        'There is nothing to preview yet.',
    );
    const { id } = await client.post('tabs', { title: 'Work', trigger: 'work' });
    await client.post(`tabs/${id}/items`, { title: 'Mail', url: 'https://mail.test' });

    const { promise, resolve } = Promise.withResolvers<void>();
    previews.prepareAll.mockReturnValueOnce(promise);
    expect(await client.post('previews', { section: 'tabs' })).toEqual({ count: 1 });
    expect(previews.prepareAll).toHaveBeenCalledWith(['https://mail.test'], 0);
    expect(await client.status('previews', 'POST', { section: 'tabs' })).toBe(409);
    resolve();
    await Bun.sleep(0);
    await client.post('previews', { section: 'tabs' });
    expect(await client.status('previews', 'POST', { section: 'notes' })).toBe(400);
});
