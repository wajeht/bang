import { expect, setSystemTime, test, onTestFinished } from 'bun:test';
import { eq } from 'drizzle-orm';
import { adminEmail, setupApp } from '../../../test/helpers/app.ts';
import { apiKeys, users } from '../../db/schema.ts';
import { hashToken } from './auth.service.ts';

const email = 'ana@example.com';

function waitMinutes(minutes: number) {
    setSystemTime(Date.now() + minutes * 60_000);
    onTestFinished(() => {
        setSystemTime();
    });
}

test('the emailed link creates a verified account and logs in once', async () => {
    const { createClient, mails, readLink } = setupApp();
    const client = createClient();
    expect(await client.post('auth/login', { email: ' Ana@Example.com ' })).toEqual({ email });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
        fromName: 'Bang',
        to: email,
        subject: 'Your Bang login link',
    });
    expect(mails[0]?.text).toContain('http://localhost/login#');
    expect(await client.get('auth/me')).toEqual({ user: null, unlocked: false });

    const token = readLink();
    expect(await client.post('auth/login/confirm', { token })).toEqual({ next: '/actions' });
    const { user } = await client.get('auth/me');
    expect(user).toMatchObject({
        email,
        username: 'ana',
        isAdmin: false,
        hasHiddenPassword: false,
    });
    expect(user.verifiedAt).toBeNumber();
    expect(user).not.toHaveProperty('hiddenPasswordHash');

    expect(await createClient().error('auth/login/confirm', 'POST', { token })).toBe(
        'This link has expired. Ask for a new one.',
    );
});

test('logging in again keeps the account, and usernames stay unique', async () => {
    const { signIn, createClient, readLink } = setupApp();
    const { user } = await signIn();
    expect((await signIn()).user.id).toBe(user.id);
    const other = createClient();
    await other.post('auth/login', { email: 'ana@other.example' });
    await other.post('auth/login/confirm', { token: readLink() });
    expect((await other.get('auth/me')).user.username).toMatch(/^ana-[0-9a-f]{6}$/);
});

test('the admin email makes an admin', async () => {
    const { signIn } = setupApp();
    expect((await signIn(adminEmail.split('@')[0])).user.isAdmin).toBe(true);
});

test('a link expires after 15 minutes and a login after 7 days', async () => {
    const { signIn, createClient, readLink } = setupApp();
    const client = await signIn();
    await createClient().post('auth/login', { email });
    waitMinutes(15);
    expect(await client.status('auth/login/confirm', 'POST', { token: readLink() })).toBe(400);
    expect((await client.get('auth/me')).user).not.toBeNull();
    waitMinutes(7 * 24 * 60);
    expect((await client.get('auth/me')).user).toBeNull();
});

test('people continue on the page they wanted, but only within Bang', async () => {
    const { createClient, readLink } = setupApp();
    const visit = async (next: string) => {
        const client = createClient();
        await client.post('auth/login', { email, next });
        return (await client.post('auth/login/confirm', { token: readLink() })).next;
    };
    expect(await visit('/notes?q=x')).toBe('/notes?q=x');
    for (const next of ['https://evil.test', '//evil.test', '/\\evil.test', '']) {
        expect(await visit(next)).toBe('/actions');
    }
});

test('a bad address or captcha sends nothing', async () => {
    const { createClient, captcha, mails } = setupApp();
    const client = createClient();
    expect(await client.error('auth/login', 'POST', { email: 'nope' })).toBe('Check the email.');
    captcha.isValid.mockResolvedValueOnce(false);
    expect(await client.error('auth/login', 'POST', { email })).toBe('Solve the captcha again.');
    expect(mails).toEqual([]);
});

test('logging out ends the login on the server', async () => {
    const { signIn } = setupApp();
    const client = await signIn();
    await client.post('auth/logout');
    expect((await client.get('auth/me')).user).toBeNull();
});

test('other sites can’t send requests', async () => {
    const { app } = setupApp();
    const headers = { Origin: 'https://evil.test', 'Sec-Fetch-Site': 'same-site' };
    const response = await app.request('/api/auth/logout', { method: 'POST', headers });
    expect(response.status).toBe(403);
});

test('the password unlocks hidden items for 30 minutes', async () => {
    const { signIn, context, createClient } = setupApp();
    const client = await signIn();
    const unlock = (password: string) => client.error('auth/unlock', 'POST', { password });
    expect(await unlock('secret')).toBe('Set a password for hidden items in the settings first.');

    // Passwords from before the rewrite use bcrypt.
    const hiddenPasswordHash = await Bun.password.hash('secret', { algorithm: 'bcrypt', cost: 4 });
    context.db.update(users).set({ hiddenPasswordHash }).run();
    expect(await unlock('wrong')).toBe('This password is wrong.');
    expect((await client.get('auth/me')).unlocked).toBe(false);
    await client.post('auth/unlock', { password: 'secret' });
    expect((await client.get('auth/me')).unlocked).toBe(true);
    expect((await (await signIn()).get('auth/me')).unlocked).toBe(false);
    waitMinutes(30);
    expect((await client.get('auth/me')).unlocked).toBe(false);
    expect(await createClient().status('auth/unlock', 'POST', { password: 'secret' })).toBe(401);
});

test('API keys work, except for unlocking', async () => {
    const { app, signIn, context } = setupApp();
    const { user } = await signIn();
    context.db
        .insert(apiKeys)
        .values({ userId: user.id, name: 'x', keyHash: hashToken('key'), ending: 'key' })
        .run();
    const unlock = (key: string) =>
        app.request('/api/auth/unlock', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: '{"password":"x"}',
        });
    expect((await unlock('wrong')).status).toBe(401);
    expect((await unlock('key')).status).toBe(403);
    const key = context.db.select().from(apiKeys).where(eq(apiKeys.userId, user.id)).get();
    expect(key?.lastUsedAt).toBeNumber();
});

test('the site has a name and an address', async () => {
    expect(await setupApp().createClient().get('site')).toEqual({
        name: 'Bang',
        url: 'http://localhost',
        showFooter: true,
        showSearch: true,
        showAbout: true,
        captcha: null,
    });
});
