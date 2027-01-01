import { expect, onTestFinished, setSystemTime, test } from 'bun:test';
import { setupApp, type TestClient } from '../../../test/helpers/app.ts';
import { noticeCookie } from '../../../contracts/command.ts';
import { users } from '../../db/schema.ts';

const action = { name: 'Docs', trigger: 'docs', url: 'https://docs.test/', type: 'redirect' };

/** Types something into the address bar. */
async function type(client: TestClient, q: string, headers?: HeadersInit) {
    const response = await client.open('/?q=' + encodeURIComponent(q), { headers });
    expect(response.headers.get('cache-control')).toBe('no-store');
    const to = response.headers.get('location');
    const cookie = response.headers
        .getSetCookie()
        .find((value) => value.startsWith(noticeCookie + '='));
    const notice = cookie && JSON.parse(decodeURIComponent(cookie.slice(7).split(';')[0] ?? ''));
    return { to, notice, html: to ? '' : await response.text() };
}
async function open(client: TestClient, q: string) {
    const { to, notice } = await type(client, q);
    expect(notice).toBeUndefined();
    return to;
}
/** Runs a command that leads back to where the person was. */
async function run(client: TestClient, q: string) {
    const { html, notice } = await type(client, q);
    expect(notice).toBeUndefined();
    expect(html).toContain('/back.js');
}
async function error(client: TestClient, q: string) {
    const { to, notice } = await type(client, q);
    expect(to).toBe('/command?q=' + encodeURIComponent(q));
    return notice.message;
}

test('searches go to the chosen provider', async () => {
    const { signIn, context } = setupApp();
    const client = await signIn();
    expect(await open(client, 'two  words & more')).toBe(
        'https://duckduckgo.com/?q=two%20%20words%20%26%20more',
    );
    expect(await open(client, '!unknownbang')).toBe('https://duckduckgo.com/?q=unknownbang');
    expect(await open(client, '!unknownbang cats')).toBe('https://duckduckgo.com/?q=cats');
    expect(await open(client, '@vueuse/core install')).toBe(
        'https://duckduckgo.com/?q=%40vueuse%2Fcore%20install',
    );
    context.db.update(users).set({ searchProvider: 'google' }).run();
    expect(await open(client, 'cats')).toBe('https://www.google.com/search?q=cats');
});

test('built-in bangs search or open their site', async () => {
    const client = await setupApp().signIn();
    expect(await open(client, '!g python')).toBe('https://www.google.com/search?q=python');
    expect(await open(client, '!g')).toBe('https://www.google.com');
    expect(await open(client, '!4chan cats')).toBe('https://kagi.com/search?q=cats+site:4chan.org');
});

test('@ opens pages and searches lists', async () => {
    const client = await setupApp().signIn();
    expect(await open(client, '@n')).toBe('/notes');
    expect(await open(client, '@Notes a & b')).toBe('/notes?q=a%20%26%20b');
    expect(await open(client, '@s')).toBe('/settings');
    expect(await open(client, '@u ana')).toBe('/settings/users?q=ana');
    expect(await open(client, '@bgh')).toBe('https://github.com/wajeht/bang');
    expect(await open(client, '!find a & b')).toBe('/search?q=a%20%26%20b');
});

test('own actions open, search and count', async () => {
    const client = await setupApp().signIn();
    const { id, updatedAt } = await client.post('actions', action);
    await client.post('actions', {
        ...action,
        trigger: 'g',
        url: 'https://own.test/{query}?q={{{s}}}',
        type: 'search',
    });
    expect(await open(client, '!Docs')).toBe('https://docs.test/');
    expect(await open(client, '!g a/b $&')).toBe(
        'https://own.test/a%2Fb%20%24%26?q=a%2Fb%20%24%26',
    );
    const used = await client.get('actions/' + id);
    expect(used).toMatchObject({ usageCount: 1, updatedAt });
    expect(used.lastUsedAt).toBeNumber();
});

test('a tab group opens its launch page', async () => {
    const client = await setupApp().signIn();
    const { id } = await client.post('tabs', { title: 'Work', trigger: 'work' });
    expect(await open(client, '!work')).toBe(`/tabs/${id}/launch`);
});

test('hidden actions ask for the password', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    await unlock(client);
    await client.post('actions', { ...action, hidden: true });
    expect(await open(client, '!docs')).toBe('https://docs.test/');
    const locked = await signIn();
    expect((await type(locked, '!docs')).notice).toMatchObject({ reason: 'locked' });
    expect(await locked.status('command', 'POST', { q: '!docs' })).toBe(403);
    await locked.post('auth/unlock', { password: 'secret' });
    expect(await locked.post('command', { q: '!docs' })).toEqual({ to: 'https://docs.test/' });
});

test('!bm saves a page and opens it', async () => {
    const { signIn, titles, unlock } = setupApp();
    const client = await signIn();
    titles.find.mockResolvedValueOnce('Example');
    expect(await open(client, '!bm https://a.test/?b=c')).toBe('https://a.test/?b=c');
    expect(await open(client, '!bm My page b.example')).toBe('https://b.example');
    expect((await client.get('bookmarks')).rows).toMatchObject([
        { title: 'My page', url: 'https://b.example' },
        { title: 'Example', url: 'https://a.test/?b=c' },
    ]);
    expect(await error(client, '!bm https://a.test/?b=c')).toBe(
        'You already saved this page as “Example”.',
    );
    expect(await error(client, '!bm')).toStartWith('Add the address of the page');
    expect(await error(client, '!bm ' + 'x'.repeat(256) + ' https://c.test')).toBe(
        'This title is too long.',
    );
    expect(await error(client, '!bm https://c.test --hide')).toBe(
        'Set a password for hidden items in the settings first.',
    );
    await unlock(client);
    await open(client, '!bm --hide https://c.test');
    expect((await client.get('bookmarks')).total).toBe(2);
    expect((await client.get('bookmarks?hidden=true')).total).toBe(3);
});

test('!add creates an action', async () => {
    const { signIn, titles } = setupApp();
    const client = await signIn();
    titles.find.mockResolvedValueOnce('The docs');
    await run(client, '!add !docs https://docs.test/');
    await run(client, '!add Blog blog.test');
    expect((await client.get('actions')).rows).toMatchObject([
        { trigger: '!blog', name: 'blog.test', url: 'https://blog.test' },
        { trigger: '!docs', name: 'The docs', type: 'redirect' },
    ]);
    expect(await error(client, '!add docs https://x.test')).toBe('!docs already opens “The docs”.');
    expect(await error(client, '!add !bm https://x.test')).toBe('!bm is a command of its own.');
    expect(await error(client, '!add a-b https://x.test')).toBe(
        'A trigger can only have letters and numbers.',
    );
    for (const q of ['!add', '!add x', '!add x nope']) {
        expect(await error(client, q)).toStartWith('Add a trigger and an address');
    }
});

test('!edit changes the trigger, the address or both', async () => {
    const { signIn, titles } = setupApp();
    const client = await signIn();
    const path = 'actions/' + (await client.post('actions', action)).id;
    await client.post('tabs', { title: 'Work', trigger: 'work' });
    await run(client, '!edit docs !manual');
    expect(await client.get(path)).toMatchObject({ ...action, trigger: '!manual' });
    titles.find.mockResolvedValueOnce('New');
    await run(client, '!edit !manual https://new.test');
    await run(client, '!edit !manual !docs https://newer.test');
    expect(await client.get(path)).toMatchObject({
        trigger: '!docs',
        url: 'https://newer.test',
        name: 'New',
    });
    await run(client, '!edit !work !office');
    expect((await client.get('tabs')).rows[0].trigger).toBe('!office');

    expect(await error(client, '!edit !office https://x.test')).toBe(
        'A tab group doesn’t have an address.',
    );
    expect(await error(client, '!edit !docs !office')).toBe(
        '!office already opens the tab group “Work”.',
    );
    expect(await error(client, '!edit !docs !note')).toBe('!note is a command of its own.');
    expect(await error(client, '!edit !docs nope')).toBe(
        'Enter a full address that starts with https://.',
    );
    expect(await error(client, '!edit !nope !x')).toBe('You don’t have !nope.');
    expect(await error(client, '!edit !docs')).toStartWith('Say what to change');
});

test('!del deletes actions and tab groups', async () => {
    const client = await setupApp().signIn();
    await client.post('actions', action);
    await client.post('tabs', { title: 'Work', trigger: 'work' });
    await run(client, '!del !docs');
    await run(client, '!del work');
    expect((await client.get('actions')).total + (await client.get('tabs')).total).toBe(0);
    expect(await error(client, '!del !docs')).toBe('You don’t have !docs.');
    expect(await error(client, '!del')).toStartWith('Say what to delete');
});

test('!note writes a note', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    await run(client, '!note My title | line | more');
    await run(client, '!note just  text');
    const { rows } = await client.get('notes');
    expect(await client.get('notes/' + rows[1].id)).toMatchObject({
        title: 'My title',
        content: 'line | more',
    });
    expect(await client.get('notes/' + rows[0].id)).toMatchObject({
        title: 'Untitled',
        content: 'just  text',
    });
    expect(await error(client, '!note title |')).toStartWith('Write something');
    await unlock(client);
    await run(client, '!note secret --hide');
    expect((await client.get('notes')).total).toBe(2);
});

test('!remind sets a reminder', async () => {
    setSystemTime(new Date('2026-01-15T12:00:00Z'));
    onTestFinished(() => {
        setSystemTime();
    });
    const { signIn, titles } = setupApp();
    const client = await signIn();
    await run(client, '!remind weekly water plants');
    await run(client, '!remind 2026-02-01 | pay rent | bank');
    titles.find.mockResolvedValueOnce('A page');
    await run(client, '!remind https://a.test');
    expect((await client.get('reminders?sort=createdAt&direction=asc')).rows).toMatchObject([
        { title: 'water plants', frequency: 'weekly' },
        { title: 'pay rent', content: 'bank', frequency: null },
        { title: 'A page', content: 'https://a.test', frequency: 'daily' },
    ]);
    expect(await error(client, '!remind 2020-01-01 party')).toBe(
        'Choose a time that is still to come.',
    );
    expect(await error(client, '!remind daily')).toStartWith('Say what to remember');
});

test('links on other websites can’t delete or change anything', async () => {
    const client = await setupApp().signIn();
    await client.post('actions', action);
    const headers = { 'Sec-Fetch-Site': 'cross-site' };
    expect((await type(client, '!del !docs', headers)).notice.reason).toBe('confirm');
    expect((await client.get('actions')).total).toBe(1);
    // Bookmarklets run on other websites, too.
    await type(client, '!bm https://a.test', headers);
    expect((await client.get('bookmarks')).total).toBe(1);
});

test('visitors can only search, and not without limits', async () => {
    const { createClient } = setupApp();
    const visitor = createClient();
    expect(await open(visitor, '!g cats')).toBe('https://www.google.com/search?q=cats');
    expect(await open(visitor, '!bm https://a.test')).not.toBe('https://a.test');
    expect(await open(visitor, '@notes')).toBe('https://duckduckgo.com/?q=%40notes');
    for (let count = 4; count < 10; count++) await open(visitor, 'cats');
    const { to, notice } = await type(visitor, 'cats');
    expect(to).toBe('/command?q=cats');
    expect(notice).toMatchObject({ reason: 'limit', wait: 0 });
    expect(await visitor.post('command', { q: 'cats' })).toEqual({
        to: 'https://duckduckgo.com/?q=cats',
    });
});
