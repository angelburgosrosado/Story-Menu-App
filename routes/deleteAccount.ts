/** Removing an account, whether its owner or an admin asks for it. */
import type { DbPool } from '../db';
import { endPlan } from './billing';

/**
 * Ends the plan at Stripe, then removes the account, everything saved under it and the sign-in that goes with it.
 * Usage logs and payment records stay. False when there is no such account.
 */
export async function deleteAccount(pool: DbPool, email: string, getSetting: (key: string) => Promise<string>): Promise<boolean> {
    // Before anything is removed: if the plan cannot be ended, the account stays and whoever asked hears about it
    const { rows } = await pool.query('SELECT stripe_customer_id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    await endPlan(rows[0]?.stripe_customer_id, getSetting);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('DELETE FROM comics WHERE owner_email = LOWER($1)', [email]);
        await client.query('DELETE FROM kept_drawings WHERE owner_email = LOWER($1)', [email]);
        await client.query('DELETE FROM news_pieces WHERE owner_email = LOWER($1)', [email]);
        await client.query(`DELETE FROM audit_log WHERE target_type = 'user' AND target_id IN (SELECT id::text FROM users WHERE LOWER(email) = LOWER($1))`, [email]);
        const { rowCount } = await client.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [email]);
        const signIn = await client.query(`SELECT to_regclass('neon_auth."user"') IS NOT NULL AS found`);
        if (signIn.rows[0].found) await client.query('DELETE FROM neon_auth."user" WHERE LOWER(email) = LOWER($1)', [email]);
        await client.query("UPDATE deletion_requests SET status = 'completed', processed_at = NOW() WHERE LOWER(email) = LOWER($1) AND status = 'pending'", [email]);
        await client.query('COMMIT');
        return !!rowCount;
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally { client.release(); }
}
