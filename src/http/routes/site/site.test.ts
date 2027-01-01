import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

test('admins change how the site looks', async () => {
    const { signIn, createClient } = setupApp();
    const visitor = createClient();
    expect(await visitor.get('site')).toMatchObject({ name: 'Bang', url: 'http://localhost' });

    const admin = await signIn('admin');
    const change = { name: 'Boom', url: 'https://boom.test', showAbout: false };
    expect(await admin.patch('site', change)).toMatchObject({ ...change, showFooter: true });
    expect(await visitor.get('site')).toMatchObject(change);
    expect(await admin.patch('site', { url: '' })).toMatchObject({ url: 'http://localhost' });
    expect(await admin.error('site', 'PATCH', { name: ' ' })).toBe('Check the name.');

    expect(await visitor.status('site', 'PATCH', change)).toBe(401);
    expect(await (await signIn()).error('site', 'PATCH', change)).toBe('Only admins can do this.');
});
