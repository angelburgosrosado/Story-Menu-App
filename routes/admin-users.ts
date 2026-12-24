/**
 * Admin Users — System users and customer management
 * Extracted from server.ts
 */
import { Router, Request, Response } from 'express';
import { getDbPool, isDatabaseConnected } from '../db';
import crypto from 'crypto';
import { endPlan } from './billing';
import { hashPassword, getSettingValue, isValidUuid, resolveAIRoute } from '../admin-helpers';
import {
    DEFAULT_CATEGORIES, DEFAULT_FLOWS, DEFAULT_GOALS, DEFAULT_USAGE_MODES, DEFAULT_PERSONAS,
    DEFAULT_STYLES, DEFAULT_PROMPT_TEMPLATES, DEFAULT_LANGUAGES, DEFAULT_GLOSSARY,
    DEFAULT_VOICES, DEFAULT_SOUNDTRACKS
} from '../admin-constants';

const router = Router();
let memoryDb: any = {};
export function setMemoryDb(db: any) { memoryDb = db; }

router.get('/system/users', async (req, res) => {
    try {
        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {



                const { rows } = await pool.query('SELECT username, role, created_at FROM admin_users');
                return res.json(rows);
            }
        } else {
            return res.json((memoryDb.admin_users || []).map((u:any) => ({ username: u.username, role: u.role, created_at: u.created_at })));
        }
        res.json([]);
    } catch(e) {
        res.status(500).json({ error: 'Server error' });
    }
});
router.post('/system/users', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Missing username or password' });

    try {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPassword(password, salt);

        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {



                await pool.query('INSERT INTO admin_users (username, password_hash, salt) VALUES ($1, $2, $3)', [username, hash, salt]);
            }
        } else {
            memoryDb.admin_users = memoryDb.admin_users || [];
            memoryDb.admin_users.push({ username, password_hash: hash, salt, role: 'admin', created_at: new Date().toISOString() });
        }
        res.json({ success: true });
    } catch(e) {
        console.error(e);
        res.status(500).json({ error: 'Server error or user exists' });
    }
});
router.delete('/system/users/:username', async (req, res) => {
    const { username } = req.params;
    try {
        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {
                await pool.query('DELETE FROM admin_users WHERE username = $1', [username]);
            }
        } else {
            memoryDb.admin_users = (memoryDb.admin_users || []).filter((u:any) => u.username !== username);
        }
        res.json({ success: true });
    } catch(e) {
        console.error(e);
        res.status(500).json({ error: 'Server error' });
    }
});
/** Runs one change to customer accounts, or says plainly that it did not happen. */
const customerRoute = (what: string, work: (pool: any, req: Request, res: Response) => Promise<any>) => async (req: Request, res: Response) => {
    const pool = getDbPool();
    if (!pool) return res.status(503).json({ error: 'No database is connected' });
    try { return await work(pool, req, res); } catch (error: any) {
        console.error(`[admin] ${what} failed:`, error.message);
        return res.status(500).json({ error: `${what} failed. Nothing was changed.` });
    }
};
const CUSTOMER = `id, email, display_name AS "displayName", tier, tokens, role, subscription_id AS "subscriptionId", payment_method AS "paymentMethod", created_at AS "createdAt"`;

router.get('/customers', customerRoute('Loading customers', async (pool, _req, res) => {
    res.json((await pool.query(`SELECT ${CUSTOMER} FROM users ORDER BY created_at DESC`)).rows);
}));
/** Adds a customer before they sign up. The account becomes theirs when they first sign in with this email. */
router.post('/customers', customerRoute('Adding the customer', async (pool, req, res) => {
    const { tier, firstName, lastName, phone, company, internalNotes } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email required' });
    const { rows } = await pool.query(
        `INSERT INTO users (email, tier, first_name, last_name, phone, company, internal_notes) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO UPDATE SET tier = $2, first_name = $3, last_name = $4, phone = $5, company = $6, internal_notes = $7 RETURNING ${CUSTOMER}`,
        [email, tier || 'Free', firstName || '', lastName || '', phone || '', company || '', internalNotes || '']
    );
    return res.json({ success: true, customer: rows[0] });
}));
router.put('/customers/:email', customerRoute('Updating the customer', async (pool, req, res) => {
    const { tier, subscriptionId, paymentMethod } = req.body;
    const { rowCount } = await pool.query(
        'UPDATE users SET tier = $1, subscription_id = $2, payment_method = $3 WHERE LOWER(email) = LOWER($4)',
        [tier || 'Free', subscriptionId || null, paymentMethod || null, req.params.email]
    );
    if (!rowCount) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true, message: `Updated ${req.params.email}.` });
}));
/** Removes the account, everything saved under it, and the sign-in that goes with it. */
router.delete('/customers/:email', customerRoute('Deleting the customer', async (pool, req, res) => {
    // Before anything is removed: if the plan cannot be ended, the account stays and the admin hears about it
    const { rows } = await pool.query('SELECT stripe_customer_id FROM users WHERE LOWER(email) = LOWER($1)', [req.params.email]);
    await endPlan(rows[0]?.stripe_customer_id, getSettingValue);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('DELETE FROM comics WHERE owner_email = LOWER($1)', [req.params.email]);
        const { rowCount } = await client.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [req.params.email]);
        const signIn = await client.query(`SELECT to_regclass('neon_auth."user"') IS NOT NULL AS found`);
        if (signIn.rows[0].found) await client.query('DELETE FROM neon_auth."user" WHERE LOWER(email) = LOWER($1)', [req.params.email]);
        await client.query('COMMIT');
        if (!rowCount) return res.status(404).json({ error: 'User not found' });
        return res.json({ success: true, message: `Deleted ${req.params.email} and everything saved under it.` });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally { client.release(); }
}));
/** `action: 'set'` replaces the balance. Anything else adds to it, and a negative amount takes away. */
const changeTokens = customerRoute('Updating the tokens', async (pool, req, res) => {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount)) return res.status(400).json({ error: 'Valid amount required' });
    const { rows } = await pool.query(
        'UPDATE users SET tokens = GREATEST(0, CASE WHEN $2 THEN 0 ELSE tokens END + $1) WHERE LOWER(email) = LOWER($3) RETURNING tokens',
        [amount, req.body.action === 'set', req.params.email]
    );
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true, tokens: rows[0].tokens, message: `The balance is now ${rows[0].tokens} tokens.` });
});
router.post('/customers/:email/tokens', changeTokens);
router.put('/customers/:email/tokens', changeTokens);

// Alias used by AdminDashboard: /api/admin/auth/users -> /api/admin/system/users
router.get('/auth/users', async (req, res) => {
    try {
        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {
                const { rows } = await pool.query('SELECT username, role, created_at FROM admin_users');
                return res.json(rows);
            }
        } else {
            return res.json((memoryDb.admin_users || []).map((u:any) => ({ username: u.username, role: u.role, created_at: u.created_at })));
        }
        res.json([]);
    } catch(e) {
        res.status(500).json({ error: 'Server error' });
    }
});
router.post('/auth/users', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Missing username or password' });
    try {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPassword(password, salt);
        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {
                await pool.query('INSERT INTO admin_users (username, password_hash, salt) VALUES ($1, $2, $3)', [username, hash, salt]);
            }
        } else {
            memoryDb.admin_users = memoryDb.admin_users || [];
            memoryDb.admin_users.push({ username, password_hash: hash, salt, role: 'admin', created_at: new Date().toISOString() });
        }
        res.json({ success: true });
    } catch(e) {
        console.error(e);
        res.status(500).json({ error: 'Server error or user exists' });
    }
});
router.delete('/auth/users/:username', async (req, res) => {
    const { username } = req.params;
    try {
        if (isDatabaseConnected()) {
            const pool = getDbPool();
            if (pool) {
                await pool.query('DELETE FROM admin_users WHERE username = $1', [username]);
            }
        } else {
            memoryDb.admin_users = (memoryDb.admin_users || []).filter((u:any) => u.username !== username);
        }
        res.json({ success: true });
    } catch(e) {
        console.error(e);
        res.status(500).json({ error: 'Server error' });
    }
});

export default router;
