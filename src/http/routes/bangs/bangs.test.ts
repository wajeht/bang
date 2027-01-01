import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

test('everyone can look through the built-in bangs', async () => {
    const visitor = setupApp().createClient();
    const first = await visitor.get('bangs');
    expect(first.rows).toHaveLength(100);
    expect(first.total).toBeGreaterThan(10_000);
    expect(first.rows[0]).toMatchObject({ trigger: '!w', name: 'Wikipedia' });
    expect((await visitor.get('bangs?page=2')).rows[0]).not.toEqual(first.rows[0]);

    const found = await visitor.get('bangs?q=BOX+office+mojo&sort=popularity&direction=desc');
    expect(found.rows[0]).toMatchObject({ name: 'Box Office Mojo', popularity: 17 });
    expect((await visitor.get('bangs?q=!mojo')).rows).toContainEqual(
        expect.objectContaining({ aliases: expect.arrayContaining(['!mojo']) }),
    );
    expect(await visitor.get('bangs?q=nothing+like+this')).toEqual({
        rows: [],
        total: 0,
        pages: 1,
    });
});

test('only admins prepare previews of the catalog', async () => {
    const { signIn, previews } = setupApp();
    const admin = await signIn('admin');
    const { promise, resolve } = Promise.withResolvers<void>();
    previews.prepareAll.mockReturnValueOnce(promise);
    expect((await admin.post('bangs/previews')).count).toBeGreaterThan(5000);
    expect(await admin.error('bangs/previews', 'POST')).toBe('Previews are already on their way.');
    resolve();
    expect(await (await signIn()).status('bangs/previews', 'POST')).toBe(403);
});
