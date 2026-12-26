/** The few database reads and writes that many parts of the server share. */
import { getDbPool } from '../db';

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
export const isBootstrapAdmin = (email: string) => emailList(process.env.ADMIN_EMAIL).includes(email.toLowerCase());

/** The role on someone's account, or null when they have no account. */
export async function getRole(email: string): Promise<string | null> {
    const pool = getDbPool();
    if (!pool || !email) return null;
    const { rows } = await pool.query('SELECT role FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    return rows.length ? rows[0].role || 'viewer' : null;
}

/** Takes tokens in one step, so two requests at once can never spend the same ones. */
export async function spendTokens(email: string, amount: number, mayOverdraw = false): Promise<boolean> {
    const pool = getDbPool();
    if (!pool || !email) return false;
    const { rowCount } = await pool.query(
        'UPDATE users SET tokens = tokens - $2 WHERE LOWER(email) = LOWER($1) AND (tokens >= $2 OR $3)',
        [email, Math.ceil(amount), mayOverdraw]
    );
    return rowCount > 0;
}

/** Returns tokens for a job that failed. */
export async function refundTokens(email: string, amount: number): Promise<boolean> {
    const pool = getDbPool();
    if (!pool || !email) return false;
    const { rowCount } = await pool.query('UPDATE users SET tokens = tokens + $2 WHERE LOWER(email) = LOWER($1)', [email, Math.ceil(amount)]);
    return rowCount > 0;
}
