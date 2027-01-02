/**
 * Writes down what breaks, and emails the owner about it.
 *
 * Alert emails share story.menu's daily allowance with sign-up codes and password resets, so each problem is
 * emailed at most once a day, and there is a small limit for all problems together. The admin page shows the rest.
 */
import crypto from 'crypto';
import { getDbPool } from './db';
import { countToday } from './db/store';

const EMAILS_PER_DAY = 5;
/** Anyone can send a browser report, so those can never use up the whole allowance */
const BROWSER_EMAILS_PER_DAY = 2;
/** Counted apart for the server and for browsers, so that made-up browser reports cannot crowd out the server's own */
const PROBLEMS_PER_DAY = 200;
const KEPT_FOR = '90 days';

export interface Problem {
    what: string;
    where: string;
    fromBrowser?: boolean;
    /** Email only once it has happened this many times in a day, for things that also go wrong by chance */
    emailAfter?: number;
}

/** Leaves out what could belong to a person (addresses, ids, reading links), which also lets the same problem count as one. */
export const tidyText = (text: unknown, max = 200): string => String(text ?? '')
    .replace(/https?:\/\/\S+/gi, '[link]').replace(/\S+@\S+/g, '[email]')
    .replace(/\b\w+_\w*\d\w{6,}\b/g, '[id]').replace(/[\w-]{24,}/g, id => (/\d|-/.test(id) ? '[id]' : id))
    .replace(/\s+/g, ' ').trim().slice(0, max);
export const tidyPath = (path: unknown): string => String(path ?? '').split('?')[0].split('/')
    .map(part => (part.length > 40 || (part.length > 8 && /\d/.test(part)) ? ':id' : part)).join('/').replace(/^\/read\/.+/, '/read/:id').slice(0, 100);

export const alertAddress = () => process.env.ALERT_EMAIL || 'admin@story.menu';
export const alertsOn = () => !!process.env.RESEND_API_KEY;

async function sendAlert({ what, where, fromBrowser }: Problem, day: string): Promise<boolean> {
    const text = [
        `${what}`, '',
        `Where: ${where}${fromBrowser ? ' (reported by a visitor’s browser)' : ''}`,
        '', 'You get one email a day about the same problem. How often it happened, and any other problems, are at https://www.story.menu/admin',
    ].join('\n');
    return sendEmail({ from: 'Story.Menu alerts <alerts@story.menu>', to: alertAddress(), subject: `Story.Menu problem: ${what.slice(0, 80)}`, text }, `alert-${day}-${what}${where}`);
}

/** Sends one email through Resend, which sends one a day per `once`, also when several servers ask. False when it was not sent. */
export async function sendEmail({ from, to, subject, text }: { from: string; to: string; subject: string; text: string }, once: string): Promise<boolean> {
    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST', signal: AbortSignal.timeout(8000),
            headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json',
                'Idempotency-Key': crypto.createHash('sha256').update(once).digest('hex'),
            },
            body: JSON.stringify({ from, to: [to], subject, text }),
        });
        if (!res.ok) console.error(`[email] Not sent (${res.status}).`);
        return res.ok;
    } catch (e: any) {
        console.error('[email] Not sent:', e.message);
        return false;
    }
}

/** Never throws, so it can be called wherever something has already gone wrong. */
export async function reportProblem(problem: Problem): Promise<void> {
    const { fromBrowser = false, emailAfter = 1 } = problem;
    const what = tidyText(problem.what) || 'Something went wrong', where = tidyText(problem.where, 120);
    const day = new Date().toISOString().slice(0, 10);
    try {
        const pool = getDbPool();
        if (!pool) return;
        const { rows: [noted] } = await pool.query(
            `INSERT INTO problems AS p (day, what, place, from_browser)
             SELECT $1::date, $2, $3, $4 WHERE (SELECT COUNT(*) FROM problems WHERE day = $1::date AND from_browser = $4) < ${PROBLEMS_PER_DAY}
                OR EXISTS (SELECT 1 FROM problems WHERE day = $1::date AND what = $2 AND place = $3 AND from_browser = $4)
             ON CONFLICT (day, what, place, from_browser) DO UPDATE SET times = p.times + 1, last_at = NOW() RETURNING id, times, emailed_at`,
            [day, what, where, fromBrowser]);
        if (noted?.times === 1) await pool.query(`DELETE FROM problems WHERE last_at < NOW() - INTERVAL '${KEPT_FOR}'`);
        if (!noted || noted.emailed_at || noted.times < emailAfter || !alertsOn()) return;

        // Two servers can get here at once; only one of them may send
        const claimed = await pool.query('UPDATE problems SET emailed_at = NOW() WHERE id = $1 AND emailed_at IS NULL', [noted.id]);
        if (!claimed.rowCount) return;
        const allowed = (!fromBrowser || await countToday('alert-emails-browser', 1, BROWSER_EMAILS_PER_DAY)) && await countToday('alert-emails', 1, EMAILS_PER_DAY);
        if (!allowed || !(await sendAlert({ what, where, fromBrowser }, day))) await pool.query('UPDATE problems SET emailed_at = NULL WHERE id = $1', [noted.id]);
    } catch (e: any) {
        console.error('[alerts] A problem could not be written down:', e.message);
        // Always the same words, so that a day without a database is one email
        if (alertsOn()) await sendAlert({ what: 'The database is not answering', where: 'Accounts, saved comics and payments' }, day);
    }
}
