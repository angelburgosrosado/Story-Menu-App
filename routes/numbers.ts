/**
 * How the site is doing: visits, sign-ups, comics and purchases for each day, and what broke.
 * Visits are kept as daily totals only. Nothing about who visited is stored, and no cookie is used.
 */
import { Router } from 'express';
import { alertAddress, alertsOn, reportProblem, tidyPath } from '../alerts';
import { getDbPool } from '../db';
import { VISIT_PAGES } from '../visitPages';

/** The owner's days, so that "today" means today in Florida */
const ZONE = 'America/New_York';
export const localDay = (column: string) => `(${column} AT TIME ZONE '${ZONE}')::date`;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl|python|^$/i;
export const RANGES = [7, 30, 90];

const addTo = (what: string) => getDbPool()!.query(
    `INSERT INTO daily_counts AS c (day, what, total) VALUES (${localDay('NOW()')}, $1, 1) ON CONFLICT (day, what) DO UPDATE SET total = c.total + 1`, [what]);

/** What the pages send by themselves. Both always answer 204, because nobody is waiting for the answer. */
export function createVisitRouter(isAdminCaller: (req: any) => Promise<boolean>): Router {
    const router = Router();
    router.post('/visit', async (req: any, res) => {
        const { page, arrived } = req.body || {};
        try {
            const counts = VISIT_PAGES.includes(page) && getDbPool() && !BOT.test(req.get('user-agent') || '') && !(await isAdminCaller(req));
            if (counts) {
                await addTo(`page:${page}`);
                if (arrived === true) await addTo('visits');
            }
        } catch (e: any) { console.warn('[numbers] A visit was not counted:', e.message); }
        res.status(204).end();
    });
    router.post('/problem', async (req: any, res) => {
        const { what, page, crashed } = req.body || {};
        if (typeof what === 'string' && what.trim() && !BOT.test(req.get('user-agent') || '')) {
            await reportProblem({ what, where: `Page ${tidyPath(typeof page === 'string' ? page : '')}`, fromBrowser: true, emailAfter: crashed === true ? 1 : 3 });
        }
        res.status(204).end();
    });
    return router;
}

export const adminNumbersRouter = Router();
adminNumbersRouter.get('/numbers', async (req, res): Promise<any> => {
    const pool = getDbPool();
    if (!pool) return res.status(503).json({ error: 'There is no database to read from.' });
    const range = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = `${localDay('NOW()')} - ${range - 1}`;
    const perDay = (from: string, column: string, where = 'TRUE') => `SELECT ${localDay(column)} AS day, COUNT(*)::int AS n FROM ${from} WHERE ${where} AND ${localDay(column)} >= ${since} GROUP BY 1`;
    try {
        const [days, pages, problems, start] = await Promise.all([
            pool.query(`
                SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(v.total, 0) AS visits, COALESCE(u.n, 0) AS signups, COALESCE(c.n, 0) AS comics, COALESCE(p.n, 0) AS purchases
                FROM (SELECT generate_series(${since}, ${localDay('NOW()')}, '1 day')::date AS day) d
                LEFT JOIN daily_counts v ON v.day = d.day AND v.what = 'visits'
                LEFT JOIN (${perDay('users', 'created_at')}) u ON u.day = d.day
                LEFT JOIN (${perDay('comics c', 'c.created_at', "EXISTS (SELECT 1 FROM comic_files f WHERE f.comic_id = c.id AND f.mime_type LIKE 'image/%')")}) c ON c.day = d.day
                LEFT JOIN (${perDay('redeemed_payments', 'created_at', 'reversed_at IS NULL')}) p ON p.day = d.day
                ORDER BY d.day`),
            pool.query(`SELECT substr(what, 6) AS page, SUM(total)::int AS views FROM daily_counts WHERE what LIKE 'page:%' AND day >= ${since} GROUP BY 1 ORDER BY 2 DESC`),
            pool.query(`SELECT id, what, place, from_browser, times, first_at, last_at, emailed_at FROM problems WHERE last_at > NOW() - INTERVAL '30 days' ORDER BY from_browser, last_at DESC LIMIT 50`),
            pool.query(`SELECT to_char(MIN(day), 'YYYY-MM-DD') AS day FROM daily_counts WHERE what = 'visits'`),
        ]);
        return res.json({
            days: days.rows, pages: pages.rows, countingSince: start.rows[0]?.day || null,
            problems: problems.rows.map(p => ({ id: p.id, what: p.what, where: p.place, fromBrowser: p.from_browser, times: p.times, firstAt: p.first_at, lastAt: p.last_at, emailed: !!p.emailed_at })),
            alerts: { on: alertsOn(), to: alertAddress() },
        });
    } catch (e: any) {
        console.error('[numbers] Could not be read:', e.message);
        return res.status(500).json({ error: 'The numbers could not be read.' });
    }
});
