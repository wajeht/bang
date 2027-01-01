import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

const work = { title: 'Work', trigger: 'work' };
const mail = { title: 'Mail', url: 'https://mail.test' };
const chat = { title: 'Chat', url: 'https://chat.test' };

test('a tab group is created, changed and deleted', async () => {
    const client = await setupApp().signIn();
    const { id } = await client.post('tabs', work);
    const path = 'tabs/' + id;
    expect(await client.get(path)).toMatchObject({ title: 'Work', trigger: '!work', items: [] });
    await client.patch(path, { title: 'Office', trigger: '!work' });
    expect(await client.get(path)).toMatchObject({ title: 'Office' });
    expect(await client.error('tabs', 'POST', work)).toBe(
        '!work already opens the tab group “Office”.',
    );
    expect(await client.remove('tabs', { ids: [id] })).toEqual({ deleted: 1 });
    expect(await client.status(path)).toBe(404);
});

test('tabs are added to a group, changed and removed', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    const path = 'tabs/' + (await client.post('tabs', work)).id;
    const item = await client.post(path + '/items', mail);
    await client.post(path + '/items', chat);
    expect((await client.get(path)).items).toMatchObject([mail, chat]);
    const itemPath = `${path}/items/${item.id}`;
    await client.patch(itemPath, { title: 'Inbox' });
    expect((await client.get(path)).items[0]).toMatchObject({ ...mail, title: 'Inbox' });
    expect(await client.error(path + '/items', 'POST', { ...mail, url: 'mail' })).toBe(
        'Enter a full address that starts with https://.',
    );
    expect(await (await signIn('ben')).status(itemPath, 'DELETE')).toBe(404);
    await client.remove(itemPath);
    expect(await client.status(itemPath, 'DELETE')).toBe(404);
    expect((await client.get(path)).items).toHaveLength(1);
});

test('the list finds groups by their tabs', async () => {
    const client = await setupApp().signIn();
    const { id } = await client.post('tabs', work);
    await client.post(`tabs/${id}/items`, mail);
    await client.post(`tabs/${id}/items`, chat);
    await client.post('tabs', { title: 'News', trigger: 'news' });

    const found = await client.get('tabs?q=work+chat');
    expect(found.rows).toMatchObject([{ id, itemCount: 2, items: [mail, chat] }]);
    expect((await client.get('tabs?q=chat')).rows).toMatchObject([{ itemCount: 2, items: [chat] }]);
    expect((await client.get('tabs?q=work')).rows[0].items).toHaveLength(2);
    expect((await client.get('tabs?q=nothing')).total).toBe(0);
    const titles = async (query: string) =>
        (await client.get('tabs?' + query)).rows.map((row: { title: string }) => row.title);
    expect(await titles('sort=itemCount&direction=asc')).toEqual(['News', 'Work']);
    expect(await titles('sort=itemCount')).toEqual(['Work', 'News']);
});
