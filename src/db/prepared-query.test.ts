import { expect, it } from 'vite-plus/test';
import { db } from '../tests/test-setup.js';
import { prepareQuery } from './prepared-query.js';

it('releases the pooled connection when a prepared statement fails', async () => {
    const insert = prepareQuery(db, 'INSERT INTO sessions(sid, sess, expired) VALUES (?, ?, ?)');
    await insert('fixture', '{}', '2030-01-01');
    await expect(insert('fixture', '{}', '2030-01-01')).rejects.toThrow(/UNIQUE/);
    expect(await db('sessions').where({ sid: 'fixture' }).first()).toMatchObject({ sess: '{}' });
});
