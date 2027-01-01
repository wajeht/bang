import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

const plan = { title: 'Plan', content: '# Goals\n\n- **run** more' };

test('a note is created, changed and deleted', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    const created = await client.post('notes', plan);
    expect(created).toMatchObject({ ...plan, pinned: false, hidden: false });
    const path = 'notes/' + created.id;
    await client.patch(path, { content: '  indented\n' });
    expect(await client.get(path)).toMatchObject({ title: 'Plan', content: '  indented\n' });
    expect(await client.error('notes', 'POST', { title: 'Empty', content: '' })).toBe(
        'Check the content.',
    );
    expect(await (await signIn('ben')).status(path)).toBe(404);
    expect(await client.remove('notes', { ids: [created.id] })).toEqual({ deleted: 1 });
    expect(await client.status(path)).toBe(404);
});

test('the list shows previews, with pinned notes first', async () => {
    const client = await setupApp().signIn();
    await client.post('notes', { ...plan, pinned: true });
    await client.post('notes', { title: 'Other', content: 'x'.repeat(3000) + ' end' });
    const { rows } = await client.get('notes');
    expect(rows.map((row: { title: string }) => row.title)).toEqual(['Plan', 'Other']);
    expect(rows[0].preview).toBe('Goals run more');
    expect(rows[0]).not.toHaveProperty('content');
    expect(rows[1].preview).toHaveLength(201);
    expect((await client.get('notes?q=xxx+END')).total).toBe(1);
});

test('hidden notes need the password', async () => {
    const { signIn, unlock } = setupApp();
    const client = await signIn();
    expect(await client.status('notes', 'POST', { ...plan, hidden: true })).toBe(400);
    await unlock(client);
    const { id } = await client.post('notes', { ...plan, hidden: true });
    expect((await client.get('notes')).total).toBe(0);
    expect((await client.get('notes?hidden=true')).total).toBe(1);
    const locked = await signIn();
    expect(await locked.status('notes/' + id)).toBe(403);
    expect(await locked.status('notes/' + id, 'PATCH', { hidden: false })).toBe(403);
    expect(await locked.status('notes?hidden=true')).toBe(403);
});
