/** The few database reads and writes that many parts of the server share. */
import { getDbPool } from '../db';
import type { DbPool } from '../db';
import { freeTokensFor } from '../checkoutPrices';

const emailList = (value: string | undefined) => (value || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean);

/** A setting saved in the admin screens, or empty when there is none or it cannot be read. */
export async function getSavedSetting(key: string): Promise<string> {
    const pool = getDbPool();
    if (!pool) return '';
    try {
        const { rows } = await pool.query('SELECT key_value FROM app_settings WHERE key_name = $1', [key.toLowerCase()]);
        return rows[0]?.key_value || '';
    } catch (error: any) {
        console.warn(`[settings] Could not read ${key}:`, error.message);
        return '';
    }
}

/** ADMIN_EMAIL names the first admins, before anyone has been given the role in the database. */
export const bootstrapAdmins = () => emailList(process.env.ADMIN_EMAIL);
export const isBootstrapAdmin = (email: string) => bootstrapAdmins().includes(email.toLowerCase());

/** The role on someone's account, or null when they have no account. */
export async function getRole(email: string): Promise<string | null> {
    const pool = getDbPool();
    if (!pool || !email) return null;
    const { rows } = await pool.query('SELECT role FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    return rows.length ? rows[0].role || 'viewer' : null;
}

const TODAY = "(NOW() AT TIME ZONE 'UTC')::date";

/** Adds to one of today's totals, unless that would take it over the limit. One step, so requests at once can't slip past. */
export async function countToday(what: string, amount: number, limit: number): Promise<boolean> {
    const pool = getDbPool();
    if (!pool || amount > limit) return false;
    const { rows } = await pool.query(
        `INSERT INTO daily_counts AS c (day, what, total) VALUES (${TODAY}, $1, $2)
         ON CONFLICT (day, what) DO UPDATE SET total = c.total + $2 WHERE c.total + $2 <= $3 RETURNING total`,
        [what, amount, limit]
    );
    return rows.length > 0;
}

/** A limit from the admin screens or the hosting settings. 0 is a limit too; anything that is not a number is not. */
export async function getLimit(key: string, fallback: number): Promise<number> {
    const value = (await getSavedSetting(key) || process.env[key.toUpperCase()] || '').trim();
    return value && Number(value) >= 0 ? Number(value) : fallback;
}

/** What today's free tokens may cost us, in dollars, over all accounts that never paid. */
const FREE_DAILY_LIMIT_USD = 10;
const FREE_TOKENS_SPENT = 'free-tokens';
const freeLimit = async () => freeTokensFor(await getLimit('free_daily_limit_usd', FREE_DAILY_LIMIT_USD));
/** How much of today's free tokens is used. The day is the one in UTC. */
export async function freeTokensToday(pool: DbPool): Promise<{ used: number; limit: number }> {
    const { rows } = await pool.query(`SELECT total FROM daily_counts WHERE day = ${TODAY} AND what = $1`, [FREE_TOKENS_SPENT]);
    return { used: rows[0]?.total || 0, limit: await freeLimit() };
}

/** Today's free tokens are used up. The person keeps theirs and can go on tomorrow. */
export class DailyLimitReached extends Error {
    constructor() { super('Today’s free drawing time is used up for everyone. Your tokens are safe: try again tomorrow, or get a token pack to go on now.'); }
}

/** The account, and whether any payment of theirs still stands. Tokens an admin gave count as paid for. */
const findAccount = async (pool: DbPool, email: string) => (await pool.query(
    `SELECT u.id, u.tokens, u.free_tokens_at, u.given_at IS NOT NULL OR b.bought AS paid, b.bought
     FROM users u CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM redeemed_payments p WHERE LOWER(p.email) = LOWER(u.email) AND p.reversed_at IS NULL) AS bought) b
     WHERE LOWER(u.email) = LOWER($1)`, [email])).rows[0];
const uncountFree = (pool: DbPool, tokens: number) =>
    pool.query(`UPDATE daily_counts SET total = GREATEST(0, total - $2) WHERE day = ${TODAY} AND what = $1`, [FREE_TOKENS_SPENT, tokens]);

/**
 * Takes tokens in one step, so two requests at once can never spend the same ones. False when there are too few.
 * Accounts that never paid share a daily limit; past it this throws DailyLimitReached.
 * `what` is the address of the job, for the admin pages.
 */
export async function spendTokens(email: string, amount: number, mayOverdraw = false, what = ''): Promise<boolean> {
    const pool = getDbPool();
    if (!pool || !email) return false;
    const tokens = Math.ceil(amount);
    const account = await findAccount(pool, email);
    if (!account || (account.tokens < tokens && !mayOverdraw)) return false;
    // Tokens an admin gave wait until the address is confirmed, so that nobody else can sign up with it and use them
    if (!account.free_tokens_at && !account.bought && !mayOverdraw) return false;
    const limited = !account.paid && !mayOverdraw;
    if (limited && !(await countToday(FREE_TOKENS_SPENT, tokens, await freeLimit()))) {
        console.warn('[tokens] The daily limit for free tokens is reached. FREE_DAILY_LIMIT_USD changes it.');
        throw new DailyLimitReached();
    }
    const { rowCount } = await pool.query(
        `WITH taken AS (UPDATE users SET tokens = tokens - $2::int WHERE id = $1 AND (tokens >= $2::int OR $3::boolean) RETURNING id)
         INSERT INTO token_log (user_id, what, tokens) SELECT id, $4, $2::int FROM taken`,
        [account.id, tokens, mayOverdraw, what]
    );
    if (!rowCount && limited) await uncountFree(pool, tokens);
    return rowCount > 0;
}

/** Returns tokens for a job that failed. */
export async function refundTokens(email: string, amount: number, what = ''): Promise<boolean> {
    const pool = getDbPool();
    if (!pool || !email) return false;
    const tokens = Math.ceil(amount);
    const { rowCount } = await pool.query(
        `WITH returned AS (UPDATE users SET tokens = tokens + $2::int WHERE LOWER(email) = LOWER($1) RETURNING id)
         INSERT INTO token_log (user_id, what, tokens) SELECT id, $3, -$2::int FROM returned`, [email, tokens, what]);
    if (rowCount && !(await findAccount(pool, email))?.paid) await uncountFree(pool, tokens);
    return rowCount > 0;
}

/** Whether an account may have one more look at a drawing, which costs no tokens but does cost us. */
const FREE_LOOKS_A_DAY = 60;
export async function mayLookForFree(email: string): Promise<boolean> {
    const pool = getDbPool();
    const account = pool && await findAccount(pool, email);
    // Someone who came in with the admin password has no account
    if (!account || account.paid) return true;
    return !!account.free_tokens_at && countToday(`looks:${account.id}`, 1, FREE_LOOKS_A_DAY);
}
