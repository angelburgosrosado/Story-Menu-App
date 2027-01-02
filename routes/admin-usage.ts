/** What people use: Story.Menu tokens and what the AI services cost for it, for everyone or for one account. */
import { Router } from 'express';
import { getDbPool } from '../db';
import type { DbPool } from '../db';
import { freeTokensToday } from '../db/store';
import { settleGivenPlans } from '../db/givenPlans';
import { kindOf } from '../usageKinds';
import { localDay, RANGES } from './numbers';

export interface Use { tokens: number; requests: number; cost: number }

/**
 * Each day, and each kind of work, over the last `range` days. Tokens given back for failed jobs are taken off.
 * `requests` and `cost` are our own AI calls: one drawing can take more than one.
 */
export async function usageOf(pool: DbPool, range: number, who: { id: string; email: string } | null = null): Promise<{ days: (Use & { day: string })[]; kinds: (Use & { kind: string })[]; recent: { at: string; kind: string; tokens: number; email: string | null }[] }> {
    const since = `${localDay('NOW()')} - ${range - 1}`, params = [who?.id ?? null, who?.email ?? null];
    const mine = '($1::uuid IS NULL OR user_id = $1::uuid)', calls = '($2::text IS NULL OR LOWER(user_email) = LOWER($2::text))';
    // Both values are named in every query, because Postgres wants to know the type of each
    const both = '$1::uuid IS NOT DISTINCT FROM $1::uuid AND $2::text IS NOT DISTINCT FROM $2::text';
    const [days, tokens, costs, recent] = await Promise.all([
        pool.query(
            `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(t.n, 0) AS tokens, COALESCE(c.calls, 0) AS requests, COALESCE(c.cost, 0) AS cost
             FROM (SELECT generate_series(${since}, ${localDay('NOW()')}, '1 day')::date AS day) d
             LEFT JOIN (SELECT ${localDay('created_at')} AS day, SUM(tokens)::int AS n FROM token_log WHERE ${mine} GROUP BY 1) t ON t.day = d.day
             LEFT JOIN (SELECT ${localDay('created_at')} AS day, COUNT(*)::int AS calls, SUM(cost_usd)::float8 AS cost FROM ai_usage_logs WHERE ${calls} GROUP BY 1) c ON c.day = d.day
             ORDER BY d.day`, params),
        pool.query(`SELECT what, SUM(tokens)::int AS tokens FROM token_log WHERE ${mine} AND ${both} AND ${localDay('created_at')} >= ${since} GROUP BY 1`, params),
        pool.query(`SELECT operation AS what, COUNT(*)::int AS requests, SUM(cost_usd)::float8 AS cost FROM ai_usage_logs WHERE ${calls} AND ${both} AND ${localDay('created_at')} >= ${since} GROUP BY 1`, params),
        pool.query(
            `SELECT t.created_at AS at, t.what, t.tokens, u.email FROM token_log t LEFT JOIN users u ON u.id = t.user_id
             WHERE ${mine} AND ${both} ORDER BY t.id DESC LIMIT 30`, params),
    ]);
    const kinds = new Map<string, Use & { kind: string }>();
    for (const row of [...tokens.rows, ...costs.rows]) {
        const kind = kindOf(row.what || ''), sum = kinds.get(kind) || { kind, tokens: 0, requests: 0, cost: 0 };
        kinds.set(kind, { kind, tokens: sum.tokens + (row.tokens || 0), requests: sum.requests + (row.requests || 0), cost: sum.cost + (row.cost || 0) });
    }
    return {
        days: days.rows,
        kinds: [...kinds.values()].sort((a, b) => b.tokens - a.tokens || b.cost - a.cost),
        recent: recent.rows.map(({ what, ...row }) => ({ ...row, kind: kindOf(what) })),
    };
}

const PEOPLE = 50;
export const adminUsageRouter = Router();
const answer = (what: string, work: (pool: DbPool, req: any) => Promise<object>) => async (req: any, res: any): Promise<any> => {
    const pool = getDbPool();
    if (!pool) return res.status(503).json({ error: 'There is no database to read from.' });
    try { return res.json(await work(pool, req)); } catch (e: any) {
        console.error(`[admin] ${what} could not be read:`, e.message);
        return res.status(500).json({ error: `${what} could not be read.` });
    }
};

adminUsageRouter.get('/usage', answer('The token use', async (pool, req) => {
    const range = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = `${localDay('NOW()')} - ${range - 1}`;
    const [usage, people, models, totals, free] = await Promise.all([
        usageOf(pool, range),
        // Lines without an account belong to people who deleted theirs, or to someone here with the admin password
        pool.query(
            `SELECT u.email, u.display_name AS name, u.tokens AS balance, SUM(x.tokens)::int AS tokens, SUM(x.requests)::int AS requests, SUM(x.cost)::float8 AS cost
             FROM (SELECT user_id, tokens, 0 AS requests, 0 AS cost FROM token_log WHERE ${localDay('created_at')} >= ${since}
                   UNION ALL
                   SELECT p.id, 0, 1, l.cost_usd FROM ai_usage_logs l LEFT JOIN users p ON LOWER(p.email) = LOWER(l.user_email) WHERE ${localDay('l.created_at')} >= ${since}) x
             LEFT JOIN users u ON u.id = x.user_id GROUP BY u.id ORDER BY 4 DESC, 6 DESC LIMIT ${PEOPLE}`),
        pool.query(`SELECT COALESCE(model, 'unknown') AS model, COUNT(*)::int AS requests, SUM(cost_usd)::float8 AS cost FROM ai_usage_logs WHERE ${localDay('created_at')} >= ${since} GROUP BY 1 ORDER BY 3 DESC`),
        pool.query(`SELECT (SELECT COALESCE(SUM(GREATEST(tokens, 0)), 0)::int FROM users) AS held, (SELECT MIN(created_at) FROM token_log) AS "countingSince"`),
        freeTokensToday(pool),
    ]);
    return { ...usage, people: people.rows, models: models.rows, ...totals.rows[0], free };
}));

adminUsageRouter.get('/overview', answer('The overview', async (pool) => {
    await settleGivenPlans(pool);
    const month = "NOW() - INTERVAL '30 days'";
    const [counts, usage, newest, changes, free] = await Promise.all([
        pool.query(
            `SELECT (SELECT COUNT(*)::int FROM users) AS accounts,
                (SELECT COUNT(*)::int FROM users WHERE created_at > ${month}) AS "newAccounts",
                (SELECT COUNT(*)::int FROM users u WHERE EXISTS (SELECT 1 FROM ai_usage_logs l WHERE LOWER(l.user_email) = LOWER(u.email) AND l.created_at > ${month})
                    OR EXISTS (SELECT 1 FROM comics c WHERE c.owner_email = LOWER(u.email) AND c.updated_at > ${month})) AS active,
                (SELECT COUNT(*)::int FROM users WHERE subscription_id IS NOT NULL) AS paying,
                (SELECT COUNT(*)::int FROM users WHERE given_plan IS NOT NULL AND subscription_id IS NULL) AS given,
                (SELECT COUNT(*)::int FROM redeemed_payments WHERE reversed_at IS NULL AND created_at > ${month}) AS purchases,
                (SELECT COALESCE(SUM(GREATEST(tokens, 0)), 0)::int FROM users) AS held,
                (SELECT COUNT(*)::int FROM problems WHERE last_at > NOW() - INTERVAL '24 hours') AS problems,
                (SELECT COUNT(*)::int FROM deletion_requests WHERE status = 'pending') AS "deletionRequests",
                (SELECT MIN(created_at) FROM token_log) AS "countingSince"`),
        usageOf(pool, 30),
        pool.query(`SELECT email, display_name AS name, tier, created_at AS at FROM users ORDER BY created_at DESC LIMIT 6`),
        pool.query(`SELECT l.id, l.actor_email AS "by", l.action, l.metadata, l.created_at AS at, u.email FROM audit_log l JOIN users u ON u.id::text = l.target_id WHERE l.target_type = 'user' ORDER BY l.id DESC LIMIT 6`),
        freeTokensToday(pool),
    ]);
    return { ...counts.rows[0], days: usage.days, newest: newest.rows, changes: changes.rows, free };
}));
