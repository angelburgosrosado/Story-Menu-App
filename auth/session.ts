/**
 * Who is calling. Sign-in is handled by Neon Auth, which keeps its sessions in the same
 * database as the rest of the app, so a caller is looked up with one query.
 */
import { FREE_TOKENS } from '../checkoutPrices';
import { getDbPool } from '../db';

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

/**
 * The signed-in caller, or null. Throws when the database cannot be reached, so an outage is
 * never mistaken for being signed out. The first visit also creates the person's account row.
 */
export async function getSessionUser(req: any): Promise<SignedInUser | null> {
    const token = sessionToken(req);
    const pool = token ? getDbPool() : null;
    if (!pool) return null;

    const { rows } = await pool.query(
        `SELECT a.id AS auth_id, a.email, a.name, a.image, a."emailVerified" AS email_verified, u.id AS account_id
         FROM neon_auth.session s
         JOIN neon_auth."user" a ON a.id = s."userId"
         LEFT JOIN users u ON LOWER(u.email) = LOWER(a.email)
         WHERE s.token = $1 AND s."expiresAt" > NOW() AND a.banned IS NOT TRUE LIMIT 1`,
        [token]
    );
    const found = rows[0];
    if (!found) return null;

    let id = found.account_id;
    if (!id) {
        // The free tokens are given once: someone who used the AI, deleted their account and came back starts without them
        await pool.query(
            `INSERT INTO users (id, email, display_name, tokens)
             VALUES ($1, $2::text, $3, CASE WHEN EXISTS (SELECT 1 FROM ai_usage_logs WHERE LOWER(user_email) = LOWER($2::text)) THEN 0 ELSE $4::int END) ON CONFLICT DO NOTHING`,
            [found.auth_id, found.email, found.name || null, FREE_TOKENS]
        );
        id = (await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [found.email])).rows[0]?.id;
        if (!id) return null;
    }
    return { id, email: found.email, name: found.name || '', image: found.image || '', emailVerified: found.email_verified === true };
}

/** Whether someone has shown that this address is theirs. */
export async function hasConfirmedEmail(email: string): Promise<boolean> {
    const pool = getDbPool();
    if (!pool) return false;
    const { rows } = await pool.query('SELECT "emailVerified" AS confirmed FROM neon_auth."user" WHERE LOWER(email) = LOWER($1)', [email]);
    return rows[0]?.confirmed === true;
}
