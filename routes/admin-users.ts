/**
 * Admin Users — System users and customer management
 * Extracted from server.ts
 */
import { Router, Request, Response } from 'express';
import { getDbPool, isDatabaseConnected } from '../db';
import crypto from 'crypto';
import { findPlan } from '../checkoutPrices';
import { changeTokens, givePlan, settleGivenPlans } from '../db/givenPlans';
import { deleteAccount } from './deleteAccount';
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
const CUSTOMER = `id, email, display_name AS "displayName", tier, tokens, role, subscription_id AS "subscriptionId", payment_method AS "paymentMethod", created_at AS "createdAt", under_18_at IS NOT NULL AS "under18",
    given_plan AS "givenPlan", given_from + given_months * INTERVAL '1 month' AS "givenUntil"`;

router.get('/customers', customerRoute('Loading customers', async (pool, _req, res) => {
    await settleGivenPlans(pool);
    res.json((await pool.query(`SELECT ${CUSTOMER} FROM users ORDER BY created_at DESC`)).rows);
}));
/** Adds a customer before they sign up. The account becomes theirs when they first sign in with this email. */
router.post('/customers', customerRoute('Adding the customer', async (pool, req, res) => {
    const { firstName, lastName, phone, company, internalNotes } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email required' });
    const { rows } = await pool.query(
        `INSERT INTO users (email, first_name, last_name, phone, company, internal_notes) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO UPDATE SET first_name = $2, last_name = $3, phone = $4, company = $5, internal_notes = $6 RETURNING ${CUSTOMER}`,
        [email, firstName || '', lastName || '', phone || '', company || '', internalNotes || '']
    );
    return res.json({ success: true, customer: rows[0] });
}));
const noteOf = (req: Request) => String(req.body.note || '').trim().slice(0, 500);
const adminOf = (req: any): string => req.adminEmail;

/** Gives a plan without a payment, or ends one that was given (`plan: 'free'`). `months: null` has no end. */
router.post('/customers/:email/plan', customerRoute('Changing the plan', async (pool, req, res) => {
    const plan = findPlan(req.body.plan), months = req.body.months ?? null;
    if (!plan && req.body.plan !== 'free') return res.status(400).json({ error: 'Pick one of the plans' });
    if (months !== null && !(Number.isInteger(months) && months >= 1 && months <= 120)) return res.status(400).json({ error: 'Pick between 1 and 120 months' });
    const changed = await givePlan(pool, { email: String(req.params.email), plan, months, by: adminOf(req), note: noteOf(req) });
    if (changed === 'missing') return res.status(404).json({ error: 'User not found' });
    if (changed === 'pays') return res.status(409).json({ error: 'This account pays for its plan through Stripe. Change or cancel it there. You can still add tokens here.' });
    return res.json({ success: true, tokens: changed.tokens, message: plan ? `${plan.name} is on. The balance is now ${changed.tokens} tokens.` : 'The plan has ended. The tokens stay.' });
}));
/** What admins gave or took away, newest first */
router.get('/customers/:email/history', customerRoute('Loading the history', async (pool, req, res) => {
    res.json((await pool.query(
        `SELECT l.id, l.actor_email AS "by", l.action, l.metadata, l.created_at AS "at" FROM audit_log l JOIN users u ON l.target_id = u.id::text
         WHERE l.target_type = 'user' AND LOWER(u.email) = LOWER($1) ORDER BY l.id DESC LIMIT 50`, [req.params.email])).rows);
}));
/** Removes the account, everything saved under it, and the sign-in that goes with it. */
router.delete('/customers/:email', customerRoute('Deleting the customer', async (pool, req, res) => {
    if (!await deleteAccount(pool, String(req.params.email), getSettingValue)) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true, message: `Deleted ${req.params.email} and everything saved under it.` });
}));
/** For someone who typed the wrong date of birth: the account is asked again. */
router.post('/customers/:email/ask-age', customerRoute('Asking for the age again', async (pool, req, res) => {
    const { rowCount } = await pool.query('UPDATE users SET under_18_at = NULL, adult_at = NULL WHERE LOWER(email) = LOWER($1)', [req.params.email]);
    if (!rowCount) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true });
}));
/** `action: 'set'` replaces the balance. Anything else adds to it, and a negative amount takes away. */
const MOST_TOKENS = 100_000;
const tokensRoute = customerRoute('Updating the tokens', async (pool, req, res) => {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount) || Math.abs(amount) > MOST_TOKENS) return res.status(400).json({ error: `Give a whole number, at most ${MOST_TOKENS.toLocaleString('en-US')}` });
    const tokens = await changeTokens(pool, { email: String(req.params.email), amount, set: req.body.action === 'set', by: adminOf(req), note: noteOf(req) });
    if (tokens === null) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true, tokens, message: `The balance is now ${tokens} tokens.` });
});
router.post('/customers/:email/tokens', tokensRoute);
router.put('/customers/:email/tokens', tokensRoute);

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
