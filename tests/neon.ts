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
    CREATE TABLE neon_auth.test_adults (email TEXT PRIMARY KEY);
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

/** Signs someone in, as an adult who passed the age check unless told otherwise, and gives the request headers their browser would send. */
export async function signIn(name: string, { verified = true, expired = false, adult = true } = {}): Promise<Record<string, string>> {
    const { rows } = await sql(
        `INSERT INTO neon_auth."user" (name, email, "emailVerified") VALUES ($1, $2, $3) ON CONFLICT (email) DO UPDATE SET "emailVerified" = $3 RETURNING id`,
        [name, `${name}@example.com`, verified]
    );
    if (adult) {
        await sql('INSERT INTO neon_auth.test_adults VALUES ($1) ON CONFLICT DO NOTHING', [`${name}@example.com`]);
        if ((await sql(`SELECT to_regclass('users') IS NOT NULL AS made`)).rows[0].made) await sql('UPDATE users SET adult_at = NOW() WHERE email = $1', [`${name}@example.com`]);
    }
    const token = `${name}-${Math.random().toString(36).slice(2)}`;
    await sql(`INSERT INTO neon_auth.session VALUES ($1, NOW() + $2::interval, $3)`, [token, expired ? '-1 hour' : '1 hour', rows[0].id]);
    return { Cookie: `other=1; __Secure-neon-auth.session_token=${encodeURIComponent(`${token}.signature+/=`)}` };
}

/** The real app, listening. */
export async function startApp(): Promise<{ server: Server; call: (method: string, path: string, headers?: Record<string, string>, body?: any) => Promise<{ status: number; headers: Headers; body: any }> }> {
    const { getApp } = await import('../server');
    const app = await getApp();
    const { getDbPool, initializeDatabaseSchema } = await import('../db');
    getDbPool();
    await initializeDatabaseSchema();
    // The app makes the account on the first visit, so the age check is passed for it there
    await sql(`
        CREATE OR REPLACE FUNCTION passed_age_check() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
            IF EXISTS (SELECT 1 FROM neon_auth.test_adults WHERE email = LOWER(NEW.email)) THEN NEW.adult_at = NOW(); END IF; RETURN NEW; END $$;
        CREATE OR REPLACE TRIGGER passed_age_check BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION passed_age_check();
    `);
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
