import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

const google = {
    name: 'Google',
    trigger: 'G',
    url: 'https://google.com/search?q={query}',
    type: 'search',
};
const mail = { name: 'Mail', trigger: '!mail', url: 'https://mail.test', type: 'redirect' };

test('an action is created, changed and deleted', async () => {
    const client = await setupApp().signIn();
    const created = await client.post('actions', google);
    expect(created).toMatchObject({ ...google, trigger: '!g', hidden: false, usageCount: 0 });
    const path = 'actions/' + created.id;
    expect(await client.get(path)).toEqual(created);
    expect(await client.patch(path, { name: 'Search' })).toMatchObject({
        name: 'Search',
        trigger: '!g',
    });
    expect(await client.remove('actions', { ids: [created.id] })).toEqual({ deleted: 1 });
    expect(await client.status(path)).toBe(404);
    expect(await client.status('actions', 'DELETE', { ids: [created.id] })).toBe(404);
});

test('mistakes are explained', async () => {
    const client = await setupApp().signIn();
    const error = (change: object) => client.error('actions', 'POST', { ...google, ...change });
    expect(await error({ name: ' ' })).toBe('Check the name.');
    expect(await error({ trigger: 'a-b' })).toBe('A trigger can only have letters and numbers.');
    for (const url of ['google.com', 'javascript:alert(1)', 'https://']) {
        expect(await error({ url })).toBe('Enter a full address that starts with https://.');
    }
    expect(await error({ type: 'other' })).toBe('Check the type.');
});

test('actions and tab groups share their triggers', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    const { id } = await client.post('actions', google);
    await client.post('tabs', { title: 'Work', trigger: 'work' });
    expect(await client.error('actions', 'POST', { ...mail, trigger: 'g' })).toBe(
        '!g already opens “Google”.',
    );
    expect(await client.error('actions/' + id, 'PATCH', { trigger: 'work' })).toBe(
        '!work already opens the tab group “Work”.',
    );
    await client.patch('actions/' + id, { trigger: 'g' });
    await (await signIn('ben')).post('actions', google);
});

test('only redirects can be hidden, and only behind a password', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    const error = (body: object) => client.error('actions', 'POST', body);
    expect(await error({ ...google, hidden: true })).toBe('Only redirects can be hidden.');
    expect(await error({ ...mail, hidden: true })).toBe(
        'Set a password for hidden items in the settings first.',
    );

    await unlock(client);
    const { id } = await client.post('actions', { ...mail, hidden: true });
    expect((await client.get('actions')).total).toBe(0);
    expect((await client.get('actions?hidden=true')).total).toBe(1);
    expect(await client.error('actions/' + id, 'PATCH', { type: 'search' })).toBe(
        'Only redirects can be hidden.',
    );

    const locked = await signIn();
    for (const path of ['actions?hidden=true', 'actions/' + id]) {
        expect(await locked.error(path)).toBe('Enter your password for hidden items first.');
    }
    expect(await locked.status('actions/' + id, 'PATCH', { hidden: false })).toBe(403);
    await client.patch('actions/' + id, { hidden: false });
    expect((await locked.get('actions')).total).toBe(1);
});

test('the list searches, sorts and pages', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    await client.post('actions', google);
    await client.post('actions', mail);
    await client.post('actions', { ...mail, name: '100% Maps', trigger: 'maps' });
    const names = async (query: string) =>
        (await client.get('actions?' + query)).rows.map((row: { name: string }) => row.name);

    expect(await names('')).toEqual(['100% Maps', 'Mail', 'Google']);
    expect(await names('sort=name&direction=asc')).toEqual(['100% Maps', 'Google', 'Mail']);
    expect(await names('q=MAIL.test+!mail')).toEqual(['Mail']);
    expect(await names('q=0%25')).toEqual(['100% Maps']);
    expect(await names('q=mail+google')).toEqual([]);
    expect(await names('perPage=2&page=2')).toEqual(['Google']);
    expect(await client.get('actions?perPage=2')).toMatchObject({ total: 3, pages: 2 });
    expect(await client.error('actions?sort=userId')).toBe('Check the sort.');
});

test('actions belong to one person', async () => {
    const { signIn, createClient } = setupApp();
    const { id } = await (await signIn()).post('actions', google);
    const other = await signIn('ben');
    expect((await other.get('actions')).rows).toEqual([]);
    expect(await other.status('actions/' + id)).toBe(404);
    expect(await other.status('actions/' + id, 'PATCH', { name: 'x' })).toBe(404);
    expect(await other.status('actions', 'DELETE', { ids: [id] })).toBe(404);
    expect(await createClient().status('actions')).toBe(401);
});
