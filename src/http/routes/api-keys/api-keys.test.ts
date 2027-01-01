import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

test('a key works until it is deleted, but not for the account', async () => {
    const { signIn, app, unlock } = setupApp();
    const client = await signIn();
    await unlock(client);
    await client.post('notes', { title: 'x', content: 'x', hidden: true });
    const { key, ...row } = await client.post('api-keys', { name: 'Shortcuts' });
    expect(key).toStartWith('bang_');
    expect(row).toMatchObject({ name: 'Shortcuts', ending: key.slice(-4), lastUsedAt: null });

    const request = (path: string, method = 'GET') =>
        app.request('/api/' + path, { method, headers: { Authorization: 'Bearer ' + key } });
    expect((await (await request('notes?hidden=true')).json()).total).toBe(1);
    for (const path of ['account', 'account/preferences', 'api-keys', 'api-keys/1']) {
        expect((await request(path, 'PATCH')).status).toBe(403);
    }
    const [listed] = await client.get('api-keys');
    expect(listed.lastUsedAt).toBeNumber();
    expect(listed).not.toHaveProperty('keyHash');

    expect(await (await signIn('ben')).status('api-keys/' + row.id, 'DELETE')).toBe(404);
    await client.remove('api-keys/' + row.id);
    expect((await request('notes')).status).toBe(401);
    expect(await client.get('api-keys')).toEqual([]);
});
