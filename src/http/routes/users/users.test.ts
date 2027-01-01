import { expect, test } from 'bun:test';
import { setupApp } from '../../../test/helpers/app.ts';

test('admins find and delete people', async () => {
    const { signIn } = setupApp();
    const admin = await signIn('admin');
    const ana = await signIn();
    const ben = await signIn('ben');
    await ben.post('notes', { title: 'x', content: 'x' });

    expect(await admin.get('users?sort=username&direction=asc')).toMatchObject({
        total: 3,
        rows: [{ username: 'admin', isAdmin: true }, { username: 'ana' }, { username: 'ben' }],
    });
    const { rows } = await admin.get('users?q=ben@');
    expect(rows).toMatchObject([{ id: ben.user.id, hasHiddenPassword: false }]);
    expect(rows[0]).not.toHaveProperty('hiddenPasswordHash');

    expect(await ana.error('users')).toBe('Only admins can do this.');
    expect(await ana.status('users', 'DELETE', { ids: [ben.user.id] })).toBe(403);

    const everyone = { ids: [admin.user.id, ben.user.id] };
    expect(await admin.remove('users', everyone)).toEqual({ deleted: 1 });
    expect(await ben.status('notes')).toBe(401);
    expect(await admin.error('users', 'DELETE', { ids: [admin.user.id] })).toBe(
        'This user doesn’t exist.',
    );
});
