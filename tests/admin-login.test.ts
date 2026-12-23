/**
 * Admin Login Tests
 * Runs the real Express app to prove the retired built-in password never works
 * and that the password from the hosting settings does.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import crypto from 'crypto';
import type { Server } from 'http';

const { query } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    return { query: vi.fn() };
});

vi.mock('../db', () => ({
    getDbPool: () => ({ query }),
    isDatabaseConnected: () => true,
    initializeDatabaseSchema: vi.fn().mockResolvedValue(true),
    markDatabaseOffline: vi.fn(),
    isConnectionError: () => false,
    resetConnectionState: vi.fn(),
}));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: vi.fn().mockRejectedValue(new Error('no')) }) }));

const ADMIN = 'admin@example.com';
const NEW_PASSWORD = 'a-long-new-password';
const RETIRED = ['Admin', 'User', '123!'].join('');
const hash = (password: string) => crypto.pbkdf2Sync(password, 'salt', 1000, 64, 'sha512').toString('hex');

let server: Server;
let base = '';
let stored: any[] = [];

const login = (password: unknown, username: unknown = ADMIN) => fetch(`${base}/api/admin/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password })
});

beforeAll(async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    const { getApp } = await import('../server');
    const app = await getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);

afterAll(() => new Promise<void>(resolve => { server ? server.close(() => resolve()) : resolve(); }));

beforeEach(() => {
    stored = [];
    process.env.ADMIN_EMAIL = ADMIN;
    process.env.ADMIN_LOGIN_PASSWORD = NEW_PASSWORD;
    query.mockReset();
    query.mockImplementation(async (sql: string, params: any[] = []) => {
        if (sql.startsWith('SELECT * FROM admin_users')) {
            const rows = stored.filter(u => u.username === params[0]);
            return { rows, rowCount: rows.length };
        }
        return { rows: [], rowCount: 0 };
    });
});

describe('Admin login', () => {
    it('accepts the password from the hosting settings', async () => {
        const res = await login(NEW_PASSWORD);
        expect(res.status).toBe(200);
        expect((await res.json()).token).toHaveLength(64);
    });

    it('refuses the retired password, even for an account stored with it', async () => {
        stored = [{ username: ADMIN, salt: 'salt', password_hash: hash(RETIRED) }];
        expect((await login(RETIRED)).status).toBe(401);
        process.env.ADMIN_LOGIN_PASSWORD = RETIRED;
        expect((await login(RETIRED)).status).toBe(401);
    });

    it('refuses the new password when the setting is missing', async () => {
        delete process.env.ADMIN_LOGIN_PASSWORD;
        expect((await login(NEW_PASSWORD)).status).toBe(401);
    });

    it('refuses a wrong password or an email that is not an admin', async () => {
        expect((await login('wrong-password')).status).toBe(401);
        expect((await login(NEW_PASSWORD, 'someone@example.com')).status).toBe(401);
        expect((await login({ $ne: '' })).status).toBe(400);
    });

    it('still accepts other stored admin accounts', async () => {
        stored = [{ username: 'editor', salt: 'salt', password_hash: hash('their-own-password') }];
        expect((await login('their-own-password', 'editor')).status).toBe(200);
    });

    it('limits repeated attempts', async () => {
        const statuses: number[] = [];
        for (let i = 0; i < 11; i++) statuses.push((await login('wrong-password')).status);
        expect(statuses.at(-1)).toBe(429);
    });
});

describe('Database maintenance addresses', () => {
    it('reconnect needs an admin', async () => {
        expect((await fetch(`${base}/api/db-reconnect`, { method: 'POST' })).status).toBe(401);
    });
});
