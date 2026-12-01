import { describe, expect, it } from 'vite-plus/test';
import type { SessionData } from 'express-session';
import { db } from '../tests/test-setup.js';
import { createSqliteSessionStore } from './session-store.js';

function createSession(expires: Date): SessionData {
    return {
        cookie: { expires, originalMaxAge: null },
        redirectTo: null,
        user: null,
        input: null,
        errors: null,
        searchCount: 0,
        cumulativeDelay: 0,
    };
}

describe('SQLite session expiry', () => {
    it('loads concurrent sessions independently and checks legacy expiry dates', async () => {
        const store = createSqliteSessionStore(db);
        await store.ready;

        const now = Date.now();
        const future = new Date(now + 60_000);
        const past = new Date(now - 60_000);
        const sess = JSON.stringify(createSession(future));

        await db('sessions').insert([
            { sid: 'current', sess, expired: future.toISOString() },
            { sid: 'legacy', sess, expired: future.toISOString().slice(0, 19).replace('T', ' ') },
            { sid: 'expired', sess, expired: past.toISOString() },
        ]);

        function getSession(sid: string) {
            return store.get(sid, (error) => expect(error).toBeNull());
        }

        const first = getSession('current');

        const lookups = await Promise.all([
            getSession('current'),
            getSession('current'),
            getSession('legacy'),
            getSession('expired'),
            getSession('missing'),
        ]);

        const [current, duplicate, legacy, expired, missing] = lookups;
        expect(await first).toEqual(current);
        expect(current?.cookie.expires).toBe(future.toISOString());
        expect(current).toEqual(duplicate);
        expect(current).not.toBe(duplicate);
        expect(legacy).toEqual(current);
        expect(expired).toBeNull();
        expect(missing).toBeNull();
    });

    it('skips a batch of touches within the stored expiry second', async () => {
        const store = createSqliteSessionStore(db);
        await store.ready;

        const current = new Date((Math.floor(Date.now() / 1000) + 60) * 1000);
        const sameSecond = new Date(current.getTime() + 900);
        const nextSecond = new Date(current.getTime() + 1000);
        const ids = ['same-second-a', 'same-second-b'];
        const rows = [];

        for (const sid of ids) rows.push({ sid, sess: '{}', expired: current.toISOString() });

        await db('sessions').insert(rows);

        for (const [requested, saved] of [
            [sameSecond, current],
            [nextSecond, nextSecond],
        ]) {
            const touches = [];

            for (const sid of ids) touches.push(store.touch(sid, createSession(requested)));

            await Promise.all(touches);

            expect(await db('sessions').whereIn('sid', ids).pluck('expired')).toEqual([
                saved.toISOString(),
                saved.toISOString(),
            ]);
        }
    });

    it('keeps the expiry order when concurrent touches target the same session', async () => {
        const store = createSqliteSessionStore(db);
        await store.ready;

        const now = Date.now();
        const past = new Date(now - 60_000);
        const future = new Date(now + 120_000);
        const expired = new Date(now + 60_000).toISOString();
        await db('sessions').insert([
            { sid: 'shortened', sess: '{}', expired },
            { sid: 'active', sess: '{}', expired },
        ]);

        await Promise.all([
            store.touch('shortened', createSession(past)),
            store.touch('active', createSession(future)),
            store.touch('shortened', createSession(future)),
        ]);

        const rows = await db('sessions').whereIn('sid', ['active', 'shortened']).orderBy('sid');
        expect(rows).toEqual([
            { sid: 'active', sess: '{}', expired: future.toISOString() },
            { sid: 'shortened', sess: '{}', expired: past.toISOString() },
        ]);
    });
});
