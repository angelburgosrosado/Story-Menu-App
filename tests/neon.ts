/**
 * A real Postgres engine (PGlite) standing in for Neon, with the sign-in tables Neon Auth keeps
 * there. Use it by mocking the driver, so that db.ts and everything above it run for real:
 *   vi.mock('pg', async () => (await import('./neon')).pgDriver);
 */
import { PGlite } from '@electric-sql/pglite';
import type { Server } from 'http';

const pg = new PGlite();
await pg.exec(`
    CREATE SCHEMA neon_auth;
    CREATE TABLE neon_auth."user" (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT, email TEXT UNIQUE NOT NULL, "emailVerified" BOOLEAN NOT NULL, image TEXT, banned BOOLEAN);
    CREATE TABLE neon_auth.session (token TEXT UNIQUE NOT NULL, "expiresAt" TIMESTAMPTZ NOT NULL, "userId" UUID NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE);
    CREATE TABLE neon_auth.account (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), "userId" UUID NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE, "providerId" TEXT NOT NULL, password TEXT);
`);

/** Like the real driver: text without values may hold several statements */
export async function sql(text: string, params?: any[]): Promise<{ rows: any[]; rowCount: number }> {
    if (!params) {
        const all = await pg.exec(text), last = all[all.length - 1];
        return { rows: last?.rows || [], rowCount: last?.affectedRows || last?.rows.length || 0 };
    }
    const out = await pg.query<any>(text, params);
    return { rows: out.rows, rowCount: out.affectedRows || out.rows.length };
}
class Pool {
    query = sql;
    on() {}
    async connect() { return { query: sql, release() {} }; }
    async end() {}
}
export const pgDriver = { default: { Pool }, Pool };

/** Signs someone in and gives the request headers their browser would send. */
export async function signIn(name: string, { verified = true, expired = false } = {}): Promise<Record<string, string>> {
    const { rows } = await sql(
        `INSERT INTO neon_auth."user" (name, email, "emailVerified") VALUES ($1, $2, $3) ON CONFLICT (email) DO UPDATE SET "emailVerified" = $3 RETURNING id`,
        [name, `${name}@example.com`, verified]
    );
    const token = `${name}-${Math.random().toString(36).slice(2)}`;
    await sql(`INSERT INTO neon_auth.session VALUES ($1, NOW() + $2::interval, $3)`, [token, expired ? '-1 hour' : '1 hour', rows[0].id]);
    return { Cookie: `other=1; __Secure-neon-auth.session_token=${encodeURIComponent(`${token}.signature+/=`)}` };
}

/** The real app, listening. */
export async function startApp(): Promise<{ server: Server; call: (method: string, path: string, headers?: Record<string, string>, body?: any) => Promise<{ status: number; headers: Headers; body: any }> }> {
    const { getApp } = await import('../server');
    const app = await getApp();
    const server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    return {
        server,
        call: async (method, path, headers = {}, body) => {
            const res = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
            return { status: res.status, headers: res.headers, body: res.headers.get('content-type')?.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
        },
    };
}
export const stop = (server?: Server) => new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
