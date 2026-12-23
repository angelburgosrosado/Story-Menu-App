/**
 * Character Vault Access Tests
 * Runs the real Express app against a fake database pool to prove that vault
 * routes need a signed-in caller and only ever touch that caller's characters.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { Server } from 'http';

const { query, verifyIdToken } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    return { query: vi.fn(), verifyIdToken: vi.fn() };
});

vi.mock('../db', () => ({
    getDbPool: () => ({ query }),
    isDatabaseConnected: () => true,
    initializeDatabaseSchema: vi.fn().mockResolvedValue(true),
    markDatabaseOffline: vi.fn(),
    isConnectionError: () => false,
    testCustomConnectionString: vi.fn(),
    resetConnectionState: vi.fn(),
}));

vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken }) }));

const OWNER_ID = 'owner-uuid';
const signedIn = { headers: { Authorization: 'Bearer good-token' } };

let server: Server;
let base = '';

const vaultCalls = () => query.mock.calls.filter(([sql]) => String(sql).includes('character_vault'));

beforeAll(async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    const { getApp } = await import('../server');
    const app = await getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);

afterAll(() => new Promise<void>(resolve => { server ? server.close(() => resolve()) : resolve(); }));

beforeEach(() => {
    query.mockReset();
    verifyIdToken.mockReset();
    verifyIdToken.mockImplementation(async (token: string) => {
        if (token !== 'good-token') throw new Error('invalid token');
        return { email: 'owner@example.com' };
    });
    query.mockImplementation(async (sql: string, params: any[] = []) => {
        if (sql.startsWith('SELECT id FROM users')) return { rows: [{ id: OWNER_ID }], rowCount: 1 };
        if (sql.startsWith('SELECT * FROM character_vault')) return { rows: [{ id: 'mine', user_id: OWNER_ID }], rowCount: 1 };
        if (sql.startsWith('DELETE FROM character_vault')) return { rows: [], rowCount: params[0] === 'mine' ? 1 : 0 };
        return { rows: [], rowCount: 0 };
    });
});

describe('Character vault access', () => {
    it('rejects listing without a valid sign-in', async () => {
        expect((await fetch(`${base}/api/characters`)).status).toBe(401);
        expect((await fetch(`${base}/api/characters`, { headers: { Authorization: 'Bearer bad' } })).status).toBe(401);
        expect(vaultCalls()).toHaveLength(0);
    });

    it('lists by the signed-in owner and ignores a userId in the address', async () => {
        const res = await fetch(`${base}/api/characters?userId=someone-else`, signedIn);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual([{ id: 'mine', user_id: OWNER_ID }]);
        const [sql, params] = vaultCalls()[0];
        expect(sql).toContain('WHERE user_id = $1 OR is_global = true');
        expect(params).toEqual([OWNER_ID]);
    });

    it('rejects deleting without sign-in', async () => {
        expect((await fetch(`${base}/api/characters/mine`, { method: 'DELETE' })).status).toBe(401);
        expect(vaultCalls()).toHaveLength(0);
    });

    it('deletes only characters the caller owns', async () => {
        const own = await fetch(`${base}/api/characters/mine`, { method: 'DELETE', ...signedIn });
        expect(own.status).toBe(200);
        const other = await fetch(`${base}/api/characters/theirs`, { method: 'DELETE', ...signedIn });
        expect(other.status).toBe(404);
        expect(vaultCalls().map(([, params]) => params)).toEqual([['mine', OWNER_ID], ['theirs', OWNER_ID]]);
    });
});

describe('Database address', () => {
    it('is no longer served', async () => {
        const saved = process.env.DATABASE_URL;
        process.env.DATABASE_URL = 'postgres://user:not-a-real-secret@example.invalid/db';
        try {
            const res = await fetch(`${base}/api/get-raw-database-url`);
            expect(await res.text()).not.toContain('not-a-real-secret');
        } finally {
            if (saved === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = saved;
        }
    });
});
