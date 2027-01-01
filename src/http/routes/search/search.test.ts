import { expect, test } from 'bun:test';
import type { Suggestion } from '../../../contracts/search.ts';
import { setupApp, type TestClient } from '../../../test/helpers/app.ts';

async function fill(client: TestClient) {
    await client.post('bookmarks', { title: 'My cats', url: 'https://cats.test' });
    await client.post('bookmarks', { title: 'Other', url: 'https://other.test/cat' });
    await client.post('bookmarks', { title: 'Cat secret', url: 'https://s.test', hidden: true });
    await client.post('actions', {
        name: 'Cat pictures',
        trigger: 'pics',
        url: 'https://pics.test',
        type: 'redirect',
    });
    await client.post('notes', { title: 'Vet', content: '# Visit\n\nBring the **cat**' });
    await client.post('notes', { title: 'All about cats', content: 'x', pinned: true });
    await client.post('tabs', { title: 'Cats', trigger: 'pets' });
    await client.post('reminders', { title: 'Feed the cat', schedule: { frequency: 'daily' } });
}

test('a search looks through every list, without hidden items', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    await unlock(client);
    await fill(client);
    await (await signIn('ben')).post('notes', { title: 'Ben’s cat', content: 'x' });
    expect(await client.get('search?q=cat')).toMatchObject({
        bookmarks: [{ title: 'Other' }, { title: 'My cats' }],
        actions: [{ name: 'Cat pictures' }],
        notes: [{ title: 'All about cats' }, { title: 'Vet' }],
        tabs: [{ title: 'Cats', items: [] }],
        reminders: [{ title: 'Feed the cat' }],
    });
    expect(await client.status('search?q=')).toBe(400);
});

test('suggestions show the closest matches first', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    await unlock(client);
    await fill(client);
    const suggest = async (q: string) =>
        (await client.get('search/suggestions?q=' + encodeURIComponent(q))).map(
            ({ kind, title }: Suggestion) => `${kind}: ${title}`,
        );
    expect(await suggest('Cat')).toEqual([
        'note: All about cats',
        'tab: Cats',
        'action: Cat pictures',
        'note: Vet',
        'bookmark: My cats',
        'reminder: Feed the cat',
    ]);
    expect(await suggest('!p')).toEqual(['action: !pics']);
    expect(await client.get('search/suggestions?q=my')).toMatchObject([
        { kind: 'bookmark', to: 'https://cats.test', trigger: null },
    ]);
    expect(await client.get('search/suggestions?q=pic')).toMatchObject([
        { kind: 'action', to: '/?q=!pics', trigger: '!pics' },
    ]);
    expect(await suggest('%')).toEqual([]);
});
