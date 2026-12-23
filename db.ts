/**
 * The app's database: Postgres on Neon.
 *
 * getDbPool() returns null when no database is configured, which only happens in local
 * development. The tables are created, and the choice lists filled, on the first query
 * after a server starts with a changed db/schema.ts.
 */
import pg from 'pg';
import crypto from 'crypto';
import { SCHEMA } from './db/schema';
import { seedDefaults } from './db/seed';

const { Pool } = pg;

/** Any number works; it only has to be the same on every server */
const SETUP_LOCK = 7302614;
const SCHEMA_VERSION = crypto.createHash('sha256').update(SCHEMA).digest('hex');

export interface Queryable {
    query(sql: string, params?: any[]): Promise<{ rows: any[]; rowCount: number }>;
}
export interface DbPool extends Queryable {
    /** One connection for several statements, for transactions. Call release() when done. */
    connect(): Promise<Queryable & { release(): void }>;
}

function usable(value: string | undefined): string {
    const url = (value || '').replace(/['"]/g, '').trim();
    // Hosting dashboards and example files leave words like these where an address should be
    return /^postgres(ql)?:\/\//i.test(url) && !/placeholder|<username>|<password>|\[your-password\]|@base:|your_host|insert-your|your-database/i.test(url) ? url : '';
}

/** DATABASE_URL, or the direct address the Neon integration also sets when that one is missing or not a real address. */
export function databaseUrl(): string {
    return usable(process.env.DATABASE_URL) || usable(process.env.DATABASE_URL_UNPOOLED);
}

/**
 * The tables have names like displayName, which Postgres returns as displayname because the
 * SQL does not quote them. This puts the spelling the app uses back on every row.
 */
const SPELLING = new Map([...SCHEMA.matchAll(/^ {4}([a-z]+[A-Z]\w*) /gm)].map(([, name]) => [name.toLowerCase(), name]));
function respell(result: any): { rows: any[]; rowCount: number } {
    const last = Array.isArray(result) ? result[result.length - 1] : result;
    const rows = last?.rows || [];
    if (rows.length && Object.keys(rows[0]).some(name => SPELLING.has(name))) {
        last.rows = rows.map((row: any) => Object.fromEntries(Object.entries(row).map(([name, value]) => [SPELLING.get(name) || name, value])));
    }
    return last;
}

let current: { url: string; raw: any; pool: DbPool } | null = null;
let setup: Promise<void> | null = null;

async function setUpTables(raw: any): Promise<void> {
    const version = await raw.query("SELECT to_regclass('public.app_schema') AS found");
    if (version.rows[0]?.found) {
        const applied = await raw.query('SELECT version FROM app_schema WHERE version = $1', [SCHEMA_VERSION]);
        if (applied.rows.length) return;
    }
    const client = await raw.connect();
    try {
        await client.query('BEGIN');
        // Several servers can start at once; the others wait here and then find the work done
        await client.query('SELECT pg_advisory_xact_lock($1)', [SETUP_LOCK]);
        await client.query(SCHEMA);
        await seedDefaults((sql, params) => client.query(sql, params));
        await client.query('CREATE TABLE IF NOT EXISTS app_schema (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
        await client.query('INSERT INTO app_schema (version) VALUES ($1) ON CONFLICT DO NOTHING', [SCHEMA_VERSION]);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
    } finally {
        client.release();
    }
}

/** Creates missing tables once per server. A failure is retried by the next query. */
export function initializeDatabaseSchema(): Promise<void> {
    getDbPool();
    if (!current) return Promise.resolve();
    return setup ??= setUpTables(current.raw).catch(error => { setup = null; throw error; });
}

const ready = () => initializeDatabaseSchema().catch((error: any) => console.error('[db] Could not prepare the tables:', error.message));

export function getDbPool(): DbPool | null {
    const url = databaseUrl();
    if (!url) return null;
    if (current?.url === url) return current.pool;

    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const raw = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000, ssl: local ? false : { rejectUnauthorized: false } });
    // Neon closes idle connections; without a listener that would stop the whole server
    raw.on?.('error', (error: any) => console.warn('[db] An idle connection closed:', error.message));
    setup = null;
    current = {
        url, raw,
        pool: {
            async query(sql, params) { await ready(); return respell(await raw.query(sql, params)); },
            async connect() {
                await ready();
                const client = await raw.connect();
                return { query: async (sql, params) => respell(await client.query(sql, params)), release: () => client.release() };
            },
        },
    };
    return current.pool;
}

export function isDatabaseConnected(): boolean {
    return !!databaseUrl();
}

/** Opens fresh connections and checks the tables again. */
export async function resetConnectionState(): Promise<void> {
    const old = current;
    current = null;
    setup = null;
    await old?.raw.end().catch(() => undefined);
}

export function isConnectionError(err: any): boolean {
    if (!err) return false;
    const msg = String(err.message || err).toLowerCase();
    return msg.includes('econnrefused') || msg.includes('connection') || msg.includes('timeout') || msg.includes('offline');
}
