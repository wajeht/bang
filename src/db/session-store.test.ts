import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import { db } from '../tests/test-setup.js';
import { SqliteSessionStore } from './session-store.js';

let store: SqliteSessionStore;

beforeAll(async () => {
    store = new SqliteSessionStore(db);
    await store.ready;
});

afterAll(() => clearTimeout(store.nextDbCleanup));

it('reads the current session and extends only a live row', async () => {
    const sid = 'store-fixture';
    const expires = new Date(Date.now() + 60_000);
    await db('sessions').insert({
        sid,
        sess: JSON.stringify({ cookie: { expires } }),
        expired: expires.toISOString(),
    });
    const session = await store.get(sid);

    if (!session) {
        throw new Error('Expected a persisted session');
    }

    session.cookie.expires = new Date(Date.now() + 120_000);
    await store.touch(sid, session);
    expect((await db('sessions').where({ sid }).first())?.expired).toBe(
        session.cookie.expires.toISOString(),
    );
    const expired = new Date(Date.now() - 60_000).toISOString();
    await db('sessions').where({ sid }).update({ expired });
    expect(await store.get(sid, vi.fn())).toBeNull();
    await store.touch(sid, session);
    expect((await db('sessions').where({ sid }).first())?.expired).toBe(expired);
    await store.destroy(sid);
    await store.touch(sid, session);
    expect(await store.get(sid, vi.fn())).toBeNull();
});

it('reports unreadable session data to the middleware', async () => {
    const sid = 'invalid-fixture';
    await db('sessions').insert({
        sid,
        sess: '{',
        expired: new Date(Date.now() + 60_000).toISOString(),
    });
    const callback = vi.fn();
    await store.get(sid, callback);
    expect(callback).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
    await expect(store.get(sid)).rejects.toThrow();
});
