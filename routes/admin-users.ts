/**
 * Admin Users — System users and customer management
 * Extracted from server.ts
 */
import { Router, Request, Response } from 'express';
import { getDbPool, isDatabaseConnected } from '../db';
import crypto from 'crypto';
import { findPlan } from '../checkoutPrices';
import { changeTokens, givePlan, settleGivenPlans } from '../db/givenPlans';
import { bootstrapAdmins, countToday } from '../db/store';
import { alertsOn, sendEmail } from '../alerts';
import { deleteAccount } from './deleteAccount';
import { usageOf } from './admin-usage';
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
    if (String(password).length < 12) return res.status(400).json({ error: 'Use a password with at least 12 characters' });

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
                await pool.query('DELETE FROM admin_sessions WHERE username = $1', [username]);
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
/** What the lists and the page of one account show. For a query where `u` is users and `a` is the sign-in that goes with it. */
const CUSTOMER = `u.id, u.email, u.display_name AS "displayName", u.tier, u.tokens, u.subscription_id AS "subscriptionId", u.created_at AS "createdAt", u.under_18_at IS NOT NULL AS "under18",
    u.given_plan AS "givenPlan", u.given_from + u.given_months * INTERVAL '1 month' AS "givenUntil",
    a.id IS NOT NULL AS "signedUp", COALESCE(a."emailVerified", FALSE) AS "confirmed", COALESCE(a.banned, FALSE) AS "blocked",
    u.role IN ('admin', 'super_admin') OR LOWER(u.email) = ANY($1::text[]) AS "admin",
    COALESCE((SELECT SUM(t.tokens) FROM token_log t WHERE t.user_id = u.id AND t.created_at > NOW() - INTERVAL '30 days'), 0)::int AS "used30",
    GREATEST((SELECT MAX(l.created_at) FROM ai_usage_logs l WHERE LOWER(l.user_email) = LOWER(u.email)), (SELECT MAX(c.updated_at) FROM comics c WHERE c.owner_email = LOWER(u.email))) AS "activeAt"`;
const FROM = 'FROM users u LEFT JOIN neon_auth."user" a ON LOWER(a.email) = LOWER(u.email)';
const findCustomer = async (pool: any, email: unknown) =>
    (await pool.query(`SELECT ${CUSTOMER}, u.phone, u.company, u.internal_notes AS "notes" ${FROM} WHERE LOWER(u.email) = LOWER($2)`, [bootstrapAdmins(), String(email)])).rows[0];
const noteDown = (pool: any, req: Request, action: string, id: string, metadata: object) => pool.query(
    `INSERT INTO audit_log (actor_email, action, target_type, target_id, metadata) VALUES ($1, $2, 'user', $3, $4)`, [adminOf(req), action, id, JSON.stringify(metadata)]);

router.get('/customers', customerRoute('Loading customers', async (pool, _req, res) => {
    await settleGivenPlans(pool);
    res.json((await pool.query(`SELECT ${CUSTOMER} ${FROM} ORDER BY u.created_at DESC`, [bootstrapAdmins()])).rows);
}));
/** One account, with what it used and bought. What they made stays theirs: only how many is shown. */
router.get('/customers/:email', customerRoute('Loading the account', async (pool, req, res) => {
    const customer = await findCustomer(pool, req.params.email);
    if (!customer) return res.status(404).json({ error: 'User not found' });
    const [usage, purchases, stories] = await Promise.all([
        usageOf(pool, 30, customer),
        pool.query(`SELECT created_at AS "at", tokens, reversed_at IS NOT NULL AS "refunded" FROM redeemed_payments WHERE LOWER(email) = LOWER($1) ORDER BY created_at DESC LIMIT 50`, [customer.email]),
        pool.query('SELECT COUNT(*)::int AS n FROM comics WHERE owner_email = LOWER($1)', [customer.email]),
    ]);
    return res.json({ ...customer, usage, purchases: purchases.rows, stories: stories.rows[0].n, canEmail: alertsOn() });
}));

const line = (value: unknown, most: number) => String(value ?? '').trim().slice(0, most);
const INVITES_A_DAY = 20;
/** Tells someone that an account waits for them. Answers with what to tell the admin. */
async function invite(email: string, tokens: number): Promise<{ sent: boolean; message: string }> {
    if (!alertsOn()) return { sent: false, message: 'No invitation was sent, because email is not set up on this server.' };
    if (!await countToday('invites', 1, INVITES_A_DAY)) return { sent: false, message: `No invitation was sent: ${INVITES_A_DAY} a day is the limit.` };
    const sent = await sendEmail({
        from: 'Story.Menu <hello@story.menu>', to: email, subject: 'Your Story.Menu account is ready',
        text: [
            'Hello,', '', 'We set up a Story.Menu account for you, where you can turn your photos and ideas into illustrated stories and comics.',
            ...(tokens > 0 ? [`There are ${tokens.toLocaleString('en-US')} tokens on it to start with.`] : []),
            '', `To open it, go to https://www.story.menu and choose Sign up with this email address: ${email}`, 'We then email you a code to confirm the address.',
            '', 'Story.Menu is for people aged 18 and over, so we ask for your date of birth.', '', 'If you did not expect this, you can ignore this email.',
        ].join('\n'),
    }, `invite-${new Date().toISOString().slice(0, 10)}-${email}`);
    return { sent, message: sent ? `An invitation is on its way to ${email}.` : 'The invitation could not be sent. Try again from their page.' };
}

/**
 * Adds someone before they sign up. The account becomes theirs when they first sign in with this address. They still
 * give their date of birth then, and the free tokens still wait for the emailed code.
 */
router.post('/customers', customerRoute('Adding the account', async (pool, req, res) => {
    const email = line(req.body.email, 256).toLowerCase(), tokens = req.body.tokens || 0, months = req.body.months ?? null;
    const plan = req.body.plan ? findPlan(req.body.plan) : null;
    if (email.length > 255 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return res.status(400).json({ error: 'Check the email address' });
    if (!Number.isInteger(tokens) || tokens < 0 || tokens > MOST_TOKENS) return res.status(400).json({ error: TOO_MANY });
    if (req.body.plan && !plan) return res.status(400).json({ error: 'Pick one of the plans' });
    if (!validMonths(months)) return res.status(400).json({ error: BAD_MONTHS });
    const { rows } = await pool.query(
        'INSERT INTO users (email, display_name, internal_notes, tokens, free_tokens_at) VALUES ($1, $2, $3, 0, NULL) ON CONFLICT DO NOTHING RETURNING id',
        [email, line(req.body.name, 80) || null, line(req.body.notes, 2000)]);
    if (!rows.length) return res.status(409).json({ error: 'There is already an account with this email address.' });
    await noteDown(pool, req, 'account_added', rows[0].id, {});
    if (plan) await givePlan(pool, { email, plan, months, by: adminOf(req), note: '' });
    if (tokens) await changeTokens(pool, { email, amount: tokens, set: false, by: adminOf(req), note: '' });
    const invitation = req.body.invite === true ? await invite(email, tokens + (plan?.tokens || 0)) : null;
    return res.status(201).json({ success: true, email, message: `${email} was added.${invitation ? ` ${invitation.message}` : ''}` });
}));
router.post('/customers/:email/invite', customerRoute('Sending the invitation', async (pool, req, res) => {
    const customer = await findCustomer(pool, req.params.email);
    if (!customer) return res.status(404).json({ error: 'User not found' });
    if (customer.signedUp) return res.status(409).json({ error: 'They have signed up already.' });
    const { sent, message } = await invite(customer.email, customer.tokens);
    if (sent) await noteDown(pool, req, 'invited', customer.id, {});
    return sent ? res.json({ success: true, message }) : res.status(503).json({ error: message });
}));
/** What the admin writes down about someone. Their name and email address are theirs to change. */
router.put('/customers/:email', customerRoute('Saving the details', async (pool, req, res) => {
    const { rowCount } = await pool.query('UPDATE users SET phone = $2, company = $3, internal_notes = $4 WHERE LOWER(email) = LOWER($1)',
        [req.params.email, line(req.body.phone, 50), line(req.body.company, 200), line(req.body.notes, 2000)]);
    if (!rowCount) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true, message: 'Saved.' });
}));

const isSelf = (req: Request, email: string) => adminOf(req).toLowerCase() === email.toLowerCase();
/** Blocks someone, which also signs them out everywhere, or lets them in again. Nothing of theirs is removed. */
router.post('/customers/:email/block', customerRoute('Changing the block', async (pool, req, res) => {
    const customer = await findCustomer(pool, req.params.email), blocked = req.body.blocked === true;
    if (!customer) return res.status(404).json({ error: 'User not found' });
    if (blocked && (isSelf(req, customer.email) || customer.admin)) return res.status(409).json({ error: 'An admin cannot be blocked. Take the admin rights away first.' });
    const { rows } = await pool.query(`UPDATE neon_auth."user" SET banned = $2 WHERE LOWER(email) = LOWER($1) RETURNING id`, [customer.email, blocked]);
    if (!rows.length) return res.status(409).json({ error: 'They have not signed up yet, so there is nothing to block. You can delete the account.' });
    if (blocked) await pool.query('DELETE FROM neon_auth.session WHERE "userId" = $1', [rows[0].id]);
    await noteDown(pool, req, blocked ? 'blocked' : 'unblocked', customer.id, { note: noteOf(req) });
    return res.json({ success: true, message: blocked ? 'Blocked, and signed out everywhere.' : 'They can sign in again.' });
}));
/** Gives or takes away admin rights. They only work once the address is confirmed (requireAdmin in server.ts). */
router.post('/customers/:email/admin', customerRoute('Changing the admin rights', async (pool, req, res) => {
    const customer = await findCustomer(pool, req.params.email), admin = req.body.admin === true;
    if (!customer) return res.status(404).json({ error: 'User not found' });
    if (!admin && isSelf(req, customer.email)) return res.status(409).json({ error: 'You cannot take away your own admin rights.' });
    if (!admin && bootstrapAdmins().includes(customer.email.toLowerCase())) return res.status(409).json({ error: 'This address is named in ADMIN_EMAIL in Vercel. Take it out there.' });
    if (admin && (customer.blocked || customer.under18)) return res.status(409).json({ error: 'A blocked or locked account cannot be an admin.' });
    await pool.query('UPDATE users SET role = $2 WHERE id = $1', [customer.id, admin ? 'admin' : 'viewer']);
    await noteDown(pool, req, admin ? 'admin_given' : 'admin_removed', customer.id, { note: noteOf(req) });
    return res.json({ success: true, message: admin ? 'They can now open the admin pages, with their own sign-in.' : 'Their admin rights are gone.' });
}));
const validMonths = (months: unknown) => months === null || (Number.isInteger(months) && (months as number) >= 1 && (months as number) <= 120);
const BAD_MONTHS = 'Pick between 1 and 120 months';
const noteOf = (req: Request) => String(req.body.note || '').trim().slice(0, 500);
const adminOf = (req: any): string => req.adminEmail;

/** Gives a plan without a payment, or ends one that was given (`plan: 'free'`). `months: null` has no end. */
router.post('/customers/:email/plan', customerRoute('Changing the plan', async (pool, req, res) => {
    const plan = findPlan(req.body.plan), months = req.body.months ?? null;
    if (!plan && req.body.plan !== 'free') return res.status(400).json({ error: 'Pick one of the plans' });
    if (!validMonths(months)) return res.status(400).json({ error: BAD_MONTHS });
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
    if (isSelf(req, String(req.params.email))) return res.status(409).json({ error: 'This is your own account. Delete it from the Account page of the Studio.' });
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
const MOST_TOKENS = 100_000, TOO_MANY = `Give a whole number, at most ${MOST_TOKENS.toLocaleString('en-US')}`;
const tokensRoute = customerRoute('Updating the tokens', async (pool, req, res) => {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount) || Math.abs(amount) > MOST_TOKENS) return res.status(400).json({ error: TOO_MANY });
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
    if (String(password).length < 12) return res.status(400).json({ error: 'Use a password with at least 12 characters' });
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
                await pool.query('DELETE FROM admin_sessions WHERE username = $1', [username]);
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
