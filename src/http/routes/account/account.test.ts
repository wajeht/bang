import { expect, test } from 'bun:test';
import { defaultPreferences } from '../../../contracts/preferences.ts';
import { setupApp } from '../../../test/helpers/app.ts';

test('people change their account', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    await signIn('ben');
    const change = {
        username: 'Anna',
        searchProvider: 'google',
        autocomplete: true,
        timezone: 'America/Chicago',
        theme: 'dark',
    };
    expect(await client.patch('account', change)).toMatchObject(change);
    expect((await client.get('auth/me')).user).toMatchObject(change);
    const error = (body: object) => client.error('account', 'PATCH', body);
    expect(await error({ username: 'ben' })).toBe('This username is taken.');
    expect(await error({ email: 'ben@example.com' })).toBe('This email is taken.');
    expect(await error({ timezone: 'Mars/Base' })).toBe('Check the timezone.');
    expect(await error({ isAdmin: true })).toBe('Invalid request.');
    expect(await error({})).toBe('Nothing changed.');
});

test('a new email has to be verified again', async () => {
    const client = await setupApp().signIn();
    await client.patch('account', { email: 'ana@example.com' });
    expect((await client.get('auth/me')).user.verifiedAt).not.toBeNull();
    expect(await client.patch('account', { email: 'New@Example.com' })).toMatchObject({
        email: 'new@example.com',
        verifiedAt: null,
    });
});

test('each list has its own preferences', async () => {
    const client = await setupApp().signIn();
    const bookmarks = { columns: ['title'], perPage: 1 };
    const { preferences } = await client.patch('account/preferences', { bookmarks });
    expect(preferences).toEqual({ ...defaultPreferences, bookmarks });
    for (const title of ['a', 'b']) {
        await client.post('bookmarks', { title, url: 'https://a.test' });
    }
    expect(await client.get('bookmarks')).toMatchObject({ pages: 2, total: 2 });
    for (const change of [
        { bookmarks: { columns: [], perPage: 1 } },
        { bookmarks: { columns: ['nope'], perPage: 1 } },
        { bookmarks: { columns: ['title'], perPage: 0 } },
    ]) {
        expect(await client.error('account/preferences', 'PATCH', change)).toBe(
            'Check the bookmarks.',
        );
    }
});

test('the password for hidden items is set, changed and removed', async () => {
    const client = await setupApp().signIn();
    const path = 'account/hidden-password';
    const error = (method: string, body: object) => client.error(path, method, body);
    expect(await error('PUT', { password: 'abc' })).toBe('Use at least 4 characters.');
    expect(await client.put(path, { password: 'first' })).toMatchObject({
        hasHiddenPassword: true,
    });
    for (const current of [undefined, 'wrong']) {
        expect(await error('PUT', { current, password: 'second' })).toBe(
            'The current password is wrong.',
        );
    }
    await client.put(path, { current: 'first', password: 'second' });
    await client.post('notes', { title: 'x', content: 'x', hidden: true });
    await client.post('auth/unlock', { password: 'second' });

    expect(await error('DELETE', { current: 'first' })).toBe('The current password is wrong.');
    expect(await client.remove(path, { current: 'second' })).toMatchObject({
        hasHiddenPassword: false,
    });
    expect((await client.get('notes')).rows).toMatchObject([{ hidden: false }]);
    expect(await error('DELETE', { current: 'x' })).toBe('There is no password to remove.');
});
