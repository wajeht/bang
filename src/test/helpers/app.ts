import { onTestFinished, vi } from 'bun:test';
import { createApp } from '../../http/app.ts';
import { createContext } from '../../http/context.ts';
import { users } from '../../http/db/schema.ts';
import type { Mail } from '../../http/clients/mailer.ts';

export const adminEmail = 'admin@example.com';

/** Opens the database in memory and keeps every email instead of sending it. */
export function createTestContext({ limitRequests = true } = {}) {
    const logger = { info: vi.fn(), error: vi.fn() };
    const mails: Mail[] = [];
    const mailer = {
        send: vi.fn(async (mail: Mail) => {
            mails.push(mail);
        }),
    };
    const alerts = { send: vi.fn(async () => {}) };
    const captcha = { endpoint: null, isValid: vi.fn(async () => true) };
    const titles = { find: vi.fn(async (): Promise<string | undefined> => undefined) };
    const previews = { prepare: vi.fn(async () => {}), prepareAll: vi.fn(async () => {}) };
    const context = createContext({
        databaseFile: ':memory:',
        appUrl: 'http://localhost',
        adminEmail,
        mailer,
        alerts,
        captcha,
        titles,
        previews,
        logger,
        limitRequests,
    });
    return { context, logger, mails, mailer, alerts, captcha, titles, previews };
}

/** A browser that keeps its cookies. */
function createClient(app: ReturnType<typeof createApp>) {
    const cookies = new Map<string, string>();
    async function open(path: string, init: RequestInit = {}) {
        const headers = new Headers(init.headers);
        headers.set(
            'Cookie',
            Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; '),
        );
        if (!headers.has('Sec-Fetch-Site')) headers.set('Sec-Fetch-Site', 'same-origin');
        const response = await app.request(path, { ...init, headers });
        for (const cookie of response.headers.getSetCookie()) {
            const [name = '', value = ''] = (cookie.split(';')[0] ?? '').split('=');
            if (value) cookies.set(name, value);
            else cookies.delete(name);
        }
        return response;
    }
    function request(path: string, method = 'GET', body?: unknown) {
        if (body === undefined) return open('/api/' + path, { method });
        const headers = { 'Content-Type': 'application/json' };
        return open('/api/' + path, { method, headers, body: JSON.stringify(body) });
    }
    async function send(path: string, method?: string, body?: unknown) {
        const response = await request(path, method, body);
        if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
        return response.json();
    }
    return {
        open,
        request,
        /** Requests that have to work. */
        get: (path: string) => send(path),
        post: (path: string, body?: unknown) => send(path, 'POST', body),
        patch: (path: string, body: unknown) => send(path, 'PATCH', body),
        put: (path: string, body: unknown) => send(path, 'PUT', body),
        remove: (path: string, body?: unknown) => send(path, 'DELETE', body),
        async status(path: string, method?: string, body?: unknown) {
            return (await request(path, method, body)).status;
        },
        /** What the person gets to read when something goes wrong. */
        async error(path: string, method?: string, body?: unknown) {
            const response = await request(path, method, body);
            if (response.ok) throw new Error(`${path} worked`);
            return (await response.json()).error;
        },
    };
}

export type TestClient = ReturnType<typeof createClient>;

export function setupApp() {
    const { context, mails, ...fakes } = createTestContext();
    onTestFinished(() => context.close());
    const app = createApp(context);

    function readLink() {
        return /\/login#(\S+)/.exec(mails.at(-1)?.text ?? '')?.[1] ?? '';
    }
    async function signIn(name = 'ana') {
        const client = createClient(app);
        await client.post('auth/login', { email: name + '@example.com' });
        await client.post('auth/login/confirm', { token: readLink() });
        const { user } = await client.get('auth/me');
        return { ...client, user };
    }
    /** Sets a password for hidden items and enters it. */
    async function unlock(client: TestClient) {
        const hiddenPasswordHash = await Bun.password.hash('secret', {
            algorithm: 'bcrypt',
            cost: 4,
        });
        context.db.update(users).set({ hiddenPasswordHash }).run();
        await client.post('auth/unlock', { password: 'secret' });
    }
    return {
        unlock,
        app,
        context,
        mails,
        ...fakes,
        readLink,
        signIn,
        createClient: () => createClient(app),
    };
}
