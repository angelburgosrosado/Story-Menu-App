/**
 * Persona Access Tests
 * Characters made in setup belong to their creator: nobody else can list, change or delete them.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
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
    testCustomConnectionString: vi.fn(),
    resetConnectionState: vi.fn(),
}));

// The token is the caller's address, so a test can act as anyone
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: async (token: string) => ({ email: token }) }) }));

const photo = '/9j/' + 'A'.repeat(400);
const rows = [
    { id: 'shared', displayname: 'Cody', visibilityscope: 'Public', visualsummary: 'Red hair' },
    { id: 'shared-old', displayname: 'Old', visibilityscope: 'Public', visualsummary: photo },
    { id: 'mine', displayname: 'Ada', visibilityscope: 'Private', visualsummary: 'Blue coat', owneremail: 'Ada@example.com' },
    { id: 'theirs', displayname: 'Bo', visibilityscope: 'Private', visualsummary: photo, owneremail: 'bo@example.com' },
    { id: 'no-owner', displayname: 'Legacy', visibilityscope: 'Private', visualsummary: photo },
];

let server: Server;
let base = '';
const call = (path: string, method = 'GET', as?: string, body?: any) => fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${as}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
});
const writes = () => query.mock.calls.filter(([sql]) => /^(INSERT INTO|UPDATE|DELETE FROM) ?personas/.test(sql));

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
    query.mockImplementation(async (sql: string) => sql.startsWith('SELECT * FROM personas') ? { rows, rowCount: rows.length } : { rows: [], rowCount: 1 });
});

describe('characters made in setup', () => {
    it('shows visitors only shared characters, without photos or owners', async () => {
        const text = await (await call('/api/personas')).text();
        expect(JSON.parse(text).map((p: any) => p.id)).toEqual(['shared', 'shared-old']);
        expect(text).not.toContain(photo);
        expect(text).not.toContain('example.com');
    });

    it('adds the caller\'s own characters when signed in', async () => {
        const list = await (await call('/api/personas', 'GET', 'ada@example.com')).json();
        expect(list.map((p: any) => [p.id, p.canEdit])).toEqual([['shared', false], ['shared-old', false], ['mine', true]]);
    });

    it('needs sign-in to create, change or delete', async () => {
        expect((await call('/api/personas', 'POST', undefined, { displayName: 'X' })).status).toBe(401);
        expect((await call('/api/personas/mine', 'PUT', undefined, { displayName: 'X' })).status).toBe(401);
        expect((await call('/api/personas/mine', 'DELETE')).status).toBe(401);
        expect(writes()).toHaveLength(0);
    });

    it('refuses to touch characters the caller did not make', async () => {
        for (const id of ['shared', 'theirs', 'no-owner']) {
            expect((await call(`/api/personas/${id}`, 'PUT', 'ada@example.com', { displayName: 'X' })).status).toBe(404);
            expect((await call(`/api/personas/${id}`, 'DELETE', 'ada@example.com')).status).toBe(404);
        }
        expect(writes()).toHaveLength(0);
    });

    it('lets the owner change allowed fields only', async () => {
        const res = await call('/api/personas/mine', 'PUT', 'ada@example.com', {
            displayName: 'Ada L', ownerEmail: 'bo@example.com', moderationStatus: 'Approved', 'status = $1; --': 'x',
        });
        expect(res.status).toBe(200);
        expect(writes()).toEqual([['UPDATE personas SET displayName = $1 WHERE id = $2', ['Ada L', 'mine']]]);
        expect((await call('/api/personas/mine', 'DELETE', 'ada@example.com')).status).toBe(200);
    });

    it('records who made a new character, from the verified sign-in', async () => {
        const res = await call('/api/personas', 'POST', 'ada@example.com', { displayName: 'New', ownerEmail: 'bo@example.com' });
        expect(res.status).toBe(200);
        expect(JSON.stringify(await res.json())).not.toContain('example.com');
        const [sql, params] = writes()[0];
        expect(sql).toContain('owneremail');
        expect(params.at(-1)).toBe('ada@example.com');
    });
});
