import { expect, setSystemTime, test } from 'bun:test';
import { setupApp, type TestClient } from '../../../test/helpers/app.ts';

async function fill(client: TestClient) {
    await client.post('bookmarks', { title: 'A', url: 'https://a.test', pinned: true });
    await client.post('bookmarks', { title: 'S', url: 'https://s.test', hidden: true });
    await client.post('actions', {
        name: 'B',
        trigger: 'b',
        url: 'https://b.test/?q={query}',
        type: 'search',
    });
    await client.post('notes', { title: 'N', content: '# Note' });
    const { id } = await client.post('tabs', { title: 'T', trigger: 't' });
    await client.post(`tabs/${id}/items`, { title: 'C', url: 'https://c.test' });
    await client.post('reminders', { title: 'R', schedule: { frequency: 'daily' } });
    await client.patch('account', { theme: 'dark', timezone: 'Asia/Tokyo' });
}
const counts = { bookmarks: 2, actions: 1, notes: 1, tabs: 1, reminders: 1 };
const nothing = { bookmarks: 0, actions: 0, notes: 0, tabs: 0, reminders: 0 };

test('an export brings everything to another account', async () => {
    const { signIn, unlock } = setupApp();
    const ana = await signIn();
    const ben = await signIn('ben');
    await unlock(ana);
    setSystemTime(new Date('2026-01-31T12:00:00Z'));
    await fill(ana);
    const response = await ana.request('account/export');
    setSystemTime();
    expect(response.headers.get('content-disposition')).toBe(
        'attachment; filename="bang-2026-01-31.json"',
    );
    const file = await response.json();
    expect(file).toMatchObject({
        version: 2,
        bookmarks: [{ title: 'A', createdAt: expect.stringMatching(/Z$/) }, { hidden: true }],
        tabs: [{ trigger: '!t', items: [{ url: 'https://c.test' }] }],
        preferences: { username: 'ana', theme: 'dark' },
    });

    expect(await ben.post('account/import', file)).toEqual(counts);
    const copy = await ben.get('account/export');
    const { exportedAt: _, ...rest } = file;
    expect(copy).toMatchObject({
        ...rest,
        preferences: { ...rest.preferences, username: 'ben' },
    });
    expect(await ben.post('account/import', file)).toEqual(nothing);
});

test('an export can hold only some sections', async () => {
    const client = await setupApp().signIn();
    expect(Object.keys(await client.get('account/export?sections=notes,tabs'))).toEqual([
        'version',
        'exportedAt',
        'notes',
        'tabs',
    ]);
    expect(await client.status('account/export?sections=nope')).toBe(400);
});

test('a file that doesn’t fit changes nothing', async () => {
    const client = await setupApp().signIn();
    const error = (data: object) =>
        client.error('account/import', 'POST', {
            version: 2,
            exportedAt: '2026-01-31T12:00:00.000Z',
            ...data,
        });
    const date = '2026-01-31T12:00:00.000Z';
    const note = {
        title: 'x',
        content: 'x',
        pinned: false,
        hidden: false,
        createdAt: date,
        updatedAt: date,
    };
    expect(await error({ version: 1 })).toBe('Check the version.');
    expect(await error({ notes: [note, { ...note, title: '' }] })).toBe('Check the notes.');
    expect(await error({ notes: [note, { ...note, hidden: true }] })).toBe(
        'Set a password for hidden items in the settings first.',
    );
    expect((await client.get('notes')).total).toBe(0);
});

test('system commands are left out of an import', async () => {
    const client = await setupApp().signIn();
    const date = '2026-01-31T12:00:00.000Z';
    const tab = { title: 'x', items: [], createdAt: date, updatedAt: date };
    const file = {
        version: 2,
        exportedAt: date,
        tabs: [
            { ...tab, trigger: '!bm' },
            { ...tab, trigger: '!x' },
            { ...tab, trigger: '!x' },
        ],
    };
    expect(await client.post('account/import', file)).toEqual({ ...nothing, tabs: 1 });
});

test('chosen data is deleted after confirming', async () => {
    const { signIn, unlock } = setupApp();
    const ana = await signIn();
    const ben = await signIn('ben');
    await unlock(ana);
    await fill(ana);
    await ben.post('notes', { title: 'Keep', content: 'x' });
    await ana.post('api-keys', { name: 'Phone' });
    const sections = ['actions', 'notes', 'tabs', 'reminders', 'apiKeys'];
    expect(await ana.error('account/data', 'DELETE', { sections, confirmation: 'yes' })).toBe(
        'Type “DELETE DATA” to confirm.',
    );
    await ana.remove('account/data', { sections, confirmation: 'DELETE DATA' });
    for (const list of ['actions', 'notes', 'tabs', 'reminders']) {
        expect((await ana.get(list)).total).toBe(0);
    }
    expect(await ana.get('api-keys')).toEqual([]);
    expect((await ana.get('bookmarks?hidden=true')).total).toBe(2);
    expect((await ben.get('notes')).total).toBe(1);
});

test('an account is deleted once its exports are sent', async () => {
    const { signIn, mailer, mails } = setupApp();
    const client = await signIn();
    await client.post('bookmarks', { title: 'A', url: 'https://a.test' });
    const removal = { confirmation: 'DELETE ACCOUNT', exports: ['json', 'html'] };
    expect(await client.error('account', 'DELETE', { confirmation: '' })).toBe(
        'Type “DELETE ACCOUNT” to confirm.',
    );
    mailer.send.mockRejectedValueOnce(new Error('offline'));
    expect(await client.status('account', 'DELETE', removal)).toBe(500);
    expect((await client.get('bookmarks')).total).toBe(1);

    await client.remove('account', removal);
    expect(mails.at(-1)?.attachments).toMatchObject([
        { content: expect.stringContaining('https://a.test') },
        { content: expect.stringContaining('<DT><A HREF="https://a.test"') },
    ]);
    expect(await client.status('bookmarks')).toBe(401);
    expect((await (await signIn()).get('bookmarks')).total).toBe(0);
});
