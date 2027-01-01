import { expect, setSystemTime, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

const page = { title: 'Example', url: 'https://example.com/' };

test('a bookmark is created, changed and deleted', async () => {
    const { signIn, previews } = setupApp();
    const client = await signIn();
    const created = await client.post('bookmarks', page);
    expect(created).toMatchObject({ ...page, pinned: false, hidden: false });
    expect(previews.prepare).toHaveBeenCalledWith(page.url);
    const path = 'bookmarks/' + created.id;
    expect(await client.patch(path, { pinned: true })).toMatchObject({ ...page, pinned: true });
    expect(await client.get(path)).toMatchObject({ pinned: true });
    expect(await client.remove('bookmarks', { ids: [created.id] })).toEqual({ deleted: 1 });
    expect(await client.status(path)).toBe(404);
});

test('a bookmark without a title takes the one of the page', async () => {
    const { signIn, titles } = setupApp();
    const client = await signIn();
    titles.find.mockResolvedValueOnce('Example Domain');
    expect(await client.post('bookmarks', { url: page.url })).toMatchObject({
        title: 'Example Domain',
    });
    expect(await client.post('bookmarks', { url: 'https://www.offline.test/a/' })).toMatchObject({
        title: 'offline.test/a',
    });
});

test('the same page isn’t saved twice, unless it gets another title', async () => {
    const client = await setupApp().signIn();
    await client.post('bookmarks', page);
    const message = 'You already saved this page as “Example”.';
    expect(await client.error('bookmarks', 'POST', page)).toBe(message);
    expect(await client.error('bookmarks', 'POST', { url: page.url })).toBe(message);
    await client.post('bookmarks', { ...page, title: 'Other' });
});

test('pinned bookmarks come first', async () => {
    const client = await setupApp().signIn();
    for (const title of ['B', 'A', 'C']) {
        await client.post('bookmarks', { ...page, title, pinned: title === 'B' });
    }
    const titles = async (query: string) =>
        (await client.get('bookmarks?' + query)).rows.map((row: { title: string }) => row.title);
    expect(await titles('')).toEqual(['B', 'C', 'A']);
    expect(await titles('sort=title&direction=asc')).toEqual(['B', 'A', 'C']);
    expect(await titles('q=c')).toEqual(['B', 'C', 'A']);
    expect(await titles('q=c+zzz')).toEqual([]);
});

test('hidden bookmarks need the password', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    const secret = { ...page, hidden: true };
    expect(await client.error('bookmarks', 'POST', secret)).toBe(
        'Set a password for hidden items in the settings first.',
    );
    await unlock(client);
    const { id } = await client.post('bookmarks', secret);
    expect((await client.get('bookmarks')).total).toBe(0);
    expect((await client.get('bookmarks?hidden=true')).total).toBe(1);
    const locked = await signIn();
    for (const path of ['bookmarks?hidden=true', 'bookmarks/' + id]) {
        expect(await locked.status(path)).toBe(403);
    }
});

test('browsers can import the export', async () => {
    const client = await setupApp().signIn();
    setSystemTime(new Date('2026-01-31T12:00:00Z'));
    await client.post('bookmarks', { title: '<b> & "co"', url: 'https://example.com/?a=1&b=2' });
    const response = await client.request('bookmarks/export');
    setSystemTime();
    expect(response.headers.get('content-disposition')).toBe(
        'attachment; filename="bookmarks-2026-01-31.html"',
    );
    const html = await response.text();
    expect(html).toStartWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
    expect(html).toMatch(
        /<DT><A HREF="https:\/\/example.com\/\?a=1&amp;b=2" ADD_DATE="\d{10}">&lt;b&gt; &amp; &quot;co&quot;<\/A>/,
    );
});
