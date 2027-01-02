/**
 * Who is calling. Sign-in is handled by Neon Auth, which keeps its sessions in the same
 * database as the rest of the app, so a caller is looked up with one query.
 */
import crypto from 'crypto';
import { FREE_TOKENS } from '../checkoutPrices';
import { getDbPool } from '../db';
import type { DbPool } from '../db';
import { GIVEN_PLAN_DUE, settleGivenPlans } from '../db/givenPlans';

export const COOKIE_PREFIX = '__Secure-neon-auth';
const SESSION_COOKIE = `${COOKIE_PREFIX}.session_token`;

export const ALLOWED_ORIGINS = [
    'https://story.menu', 'https://www.story.menu',
    'http://localhost:5173', 'http://localhost:3000', 'http://localhost:3001', 'http://localhost:3005',
];

export interface SignedInUser {
    id: string;
    email: string;
    name: string;
    image: string;
    /** True once the address is known to be theirs, by Google or by a code sent to it. Admin rights need it. */
    emailVerified: boolean;
    /** True for a new account until its address is confirmed */
    freeTokensWaiting: boolean;
    /** 'needed' until they have said when they were born. Only 'ok' opens anything (server.ts). */
    age: 'ok' | 'needed' | 'under18';
}

/** The sign-in cookies, exactly as the browser sent them. */
export function authCookies(header: string | undefined): string[] {
    return (header || '').split(';').map(cookie => cookie.trim()).filter(cookie => cookie.startsWith(COOKIE_PREFIX));
}

/** True for our own pages and the few sites allowed to call the server. */
export function isTrustedOrigin(origin: string | undefined, host: string | undefined): boolean {
    if (!origin) return true;
    if (ALLOWED_ORIGINS.includes(origin)) return true;
    try { return new URL(origin).host === host; } catch { return false; }
}

function sessionToken(req: any): string {
    // Another website must not be able to act with someone's cookie
    const changesSomething = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (changesSomething && !isTrustedOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) return '';
    const cookie = authCookies(req.headers.cookie).find(item => item.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) return '';
    try {
        // The cookie is "token.signature"; the token alone is 32 random characters and is what the database holds
        return decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1)).split('.')[0];
    } catch { return ''; }
}

/** One mailbox can have many spellings: capitals, a +label, and at Gmail dots. Scrambled, because it outlives the account. */
export function mailboxKey(email: string): string {
    const at = email.lastIndexOf('@');
    let name = email.slice(0, at).toLowerCase().split('+')[0], host = email.slice(at + 1).toLowerCase();
    if (host === 'googlemail.com') host = 'gmail.com';
    if (host === 'gmail.com') name = name.replace(/\./g, '');
    return crypto.createHash('sha256').update(`${name}@${host}`).digest('hex');
}

/**
 * Gives a confirmed account its free tokens, once per mailbox. Someone who used the AI, deleted their
 * account and came back gets none. Safe to call twice at once.
 */
async function giveFreeTokens(pool: DbPool, id: string, email: string): Promise<void> {
    await pool.query(
        `WITH first AS (INSERT INTO free_token_grants (mailbox) VALUES ($2) ON CONFLICT DO NOTHING RETURNING mailbox)
         UPDATE users u SET free_tokens_at = NOW(), tokens = u.tokens + CASE WHEN EXISTS (SELECT 1 FROM first)
             AND NOT EXISTS (SELECT 1 FROM ai_usage_logs l WHERE LOWER(l.user_email) = LOWER(u.email) AND l.created_at < u.created_at) THEN $3::int ELSE 0 END
         WHERE u.id = $1 AND u.free_tokens_at IS NULL`,
        [id, mailboxKey(email), FREE_TOKENS]
    );
}

/**
 * The signed-in caller, or null. Throws when the database cannot be reached, so an outage is
 * never mistaken for being signed out. The first visit also creates the person's account row.
 */
export async function getSessionUser(req: any): Promise<SignedInUser | null> {
    const token = sessionToken(req);
    const pool = token ? getDbPool() : null;
    if (!pool) return null;

    const { rows } = await pool.query(
        `SELECT a.id AS auth_id, a.email, a.name, a.image, a."emailVerified" AS email_verified, u.id AS account_id, u.free_tokens_at, u.adult_at, u.under_18_at, ${GIVEN_PLAN_DUE} AS plan_due
         FROM neon_auth.session s
         JOIN neon_auth."user" a ON a.id = s."userId"
         LEFT JOIN users u ON LOWER(u.email) = LOWER(a.email)
         WHERE s.token = $1 AND s."expiresAt" > NOW() AND a.banned IS NOT TRUE LIMIT 1`,
        [token]
    );
    const found = rows[0];
    if (!found) return null;

    let id = found.account_id, waiting = !found.free_tokens_at, checked = found;
    if (!id) {
        await pool.query(
            'INSERT INTO users (id, email, display_name, tokens, free_tokens_at) VALUES ($1, $2, $3, 0, NULL) ON CONFLICT DO NOTHING',
            [found.auth_id, found.email, found.name || null]
        );
        const made = (await pool.query('SELECT id, free_tokens_at, adult_at, under_18_at FROM users WHERE LOWER(email) = LOWER($1)', [found.email])).rows[0];
        if (!made) return null;
        id = made.id;
        waiting = !made.free_tokens_at;
        checked = made;
    }
    if (waiting && found.email_verified === true) {
        await giveFreeTokens(pool, id, found.email);
        waiting = false;
    }
    if (found.plan_due) await settleGivenPlans(pool, id);
    return { id, email: found.email, name: found.name || '', image: found.image || '', emailVerified: found.email_verified === true, freeTokensWaiting: waiting, age: checked.under_18_at ? 'under18' : checked.adult_at ? 'ok' : 'needed' };
}

/** Whether someone has shown that this address is theirs. */
export async function hasConfirmedEmail(email: string): Promise<boolean> {
    const pool = getDbPool();
    if (!pool) return false;
    const { rows } = await pool.query('SELECT "emailVerified" AS confirmed FROM neon_auth."user" WHERE LOWER(email) = LOWER($1)', [email]);
    return rows[0]?.confirmed === true;
}
