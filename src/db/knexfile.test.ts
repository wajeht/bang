import { knexConfig } from './knexfile.js';
import { db } from '../tests/test-setup.js';
import { describe, it, expect, vi } from 'vite-plus/test';

describe('knexfile', () => {
    it('should configure the SQLite client', () => {
        expect(knexConfig.client).toBe('better-sqlite3');
        expect(knexConfig.useNullAsDefault).toBe(true);
    });

    describe('connection pool', () => {
        it('should fail fast on contention rather than queueing requests for minutes', () => {
            // Acquire timeout was lowered from 120000ms (2 min) to 15000ms (15s) so a stuck
            // SQLite write does not stall every other request for 2 minutes.
            expect(knexConfig.pool?.acquireTimeoutMillis).toBe(15000);
        });

        it('should keep one connection per process (SQLite is single-writer)', () => {
            expect(knexConfig.pool?.min).toBe(0);
            expect(knexConfig.pool?.max).toBe(1);
        });

        it('should configure a non-zero create timeout and idle timeout', () => {
            expect(knexConfig.pool?.createTimeoutMillis).toBeGreaterThan(0);
            expect(knexConfig.pool?.idleTimeoutMillis).toBeGreaterThan(0);
        });
    });
});

describe('SQLite statements', () => {
    it('should reuse preparations while keeping bindings and return types separate', async () => {
        const connection = await db.client.acquireConnection();
        const prepare = vi.spyOn(connection, 'prepare');

        await db.client.releaseConnection(connection);

        try {
            const sql = 'SELECT CAST(? AS INTEGER) AS bound_value';

            expect(await db.raw(sql, [11])).toEqual([{ bound_value: 11 }]);
            expect(await db.raw(sql, [12])).toEqual([{ bound_value: 12 }]);
            expect(await db.raw(sql, [13]).options({ safeIntegers: true })).toEqual([
                { bound_value: 13n },
            ]);
            expect(await db.raw(sql, [14])).toEqual([{ bound_value: 14 }]);
            expect(prepare.mock.calls).toEqual([[sql], [sql]]);
        } finally {
            prepare.mockRestore();
        }
    });

    it('should see schema changes when reusing a query', async () => {
        await db.raw('CREATE TEMP TABLE statement_probe (id INTEGER PRIMARY KEY)');

        try {
            const sql = 'SELECT * FROM statement_probe WHERE id = ?';

            await db.raw('INSERT INTO statement_probe (id) VALUES (?)', [1]);
            expect(await db.raw(sql, [1])).toEqual([{ id: 1 }]);
            await db.raw('ALTER TABLE statement_probe ADD COLUMN name TEXT');
            expect(await db.raw(sql, [1])).toEqual([{ id: 1, name: null }]);
        } finally {
            await db.raw('DROP TABLE statement_probe');
        }
    });
});
