/**
 * Keeps each new drawing until the browser that asked for it has it. A phone that locks, or a page that closes,
 * loses the answer to its request, but the drawing is still made and paid for. The browser names every drawing
 * before it asks, and collects it under that name when it is back.
 */
import { Router, RequestHandler } from 'express';

interface Queryable { query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount: number | null }> }
interface Picture { mimeType: string; data: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Longer than any request may run, so a drawing still open after this was cut off */
const CUT_OFF = '10 minutes';
const KEPT_FOR = '7 days';

export const createKeptDrawings = ({ getPool, refund }: { getPool: () => Queryable | null; refund: (email: string, tokens: number) => Promise<boolean> }) => {
    /** A drawing that cannot be kept is still drawn and sent, so trouble here never stops one */
    const quietly = async <T>(what: string, work: Promise<T>): Promise<T | null> => {
        try { return await work; } catch (e: any) { console.error(`[drawings] ${what}:`, e.message); return null; }
    };

    /** Gives the tokens back for drawings that were cut off, and clears those nobody came back for */
    const tidy = async (db: Queryable) => {
        const { rows } = await db.query(
            `UPDATE kept_drawings SET status = 'failed', error = 'The drawing was cut off. Please try again.', refunded = TRUE
             WHERE status = 'drawing' AND created_at < NOW() - INTERVAL '${CUT_OFF}' RETURNING owner_email, tokens`);
        for (const { owner_email, tokens } of rows) if (tokens) await refund(owner_email, tokens);
        await db.query(`DELETE FROM kept_drawings WHERE created_at < NOW() - INTERVAL '${KEPT_FOR}'`);
    };

    return {
        /** Notes that a drawing is being made. False when this one was already asked for, so it is not made or paid for twice. */
        async start(id: unknown, email: string): Promise<boolean> {
            const db = getPool();
            if (!db || typeof id !== 'string' || !UUID.test(id)) return true;
            await quietly('could not tidy up', tidy(db));
            const added = await quietly('could not note a drawing', db.query(
                'INSERT INTO kept_drawings (id, owner_email) VALUES ($1, LOWER($2)) ON CONFLICT (id) DO NOTHING', [id, email]));
            return !added || !!added.rowCount;
        },
        async paid(id: unknown, tokens: number) {
            await quietly('could not note the tokens', Promise.resolve(getPool()?.query("UPDATE kept_drawings SET tokens = $2 WHERE id::text = $1 AND status = 'drawing'", [String(id), Math.ceil(tokens)])));
        },
        async finish(id: unknown, { mimeType, data }: Picture) {
            await quietly('could not keep a drawing', Promise.resolve(getPool()?.query(
                "UPDATE kept_drawings SET status = 'done', mime_type = $2, bytes = $3 WHERE id::text = $1 AND status = 'drawing'", [String(id), mimeType, Buffer.from(data, 'base64')])));
        },
        async fail(id: unknown, error: string, refunded: boolean) {
            await quietly('could not note a failure', Promise.resolve(getPool()?.query(
                "UPDATE kept_drawings SET status = 'failed', error = $2, refunded = $3 WHERE id::text = $1 AND status = 'drawing'", [String(id), error, refunded])));
        },
        router(requireUser: RequestHandler): Router {
            const router = Router();
            router.use(requireUser);
            const withDb = (work: (db: Queryable, id: string, email: string, res: any) => Promise<any>): RequestHandler => async (req: any, res: any) => {
                res.set('Cache-Control', 'private, no-store');
                const db = getPool();
                if (!db || !UUID.test(req.params.id)) return res.status(404).json({ error: 'That drawing was not found.', code: 'not_found' });
                try { await work(db, req.params.id, String(req.verifiedEmail), res); } catch (e: any) {
                    console.error('[drawings] request failed:', e.message);
                    if (!res.headersSent) res.status(500).json({ error: 'That did not work. Please try again.', code: 'failed' });
                }
            };
            router.get('/:id', withDb(async (db, id, email, res) => {
                const find = async () => (await db.query(
                    `SELECT status, mime_type, bytes, error, refunded, status = 'drawing' AND created_at < NOW() - INTERVAL '${CUT_OFF}' AS late
                     FROM kept_drawings WHERE id = $1 AND owner_email = LOWER($2) AND created_at > NOW() - INTERVAL '${KEPT_FOR}'`, [id, email])).rows[0];
                let found = await find();
                if (found?.late) { await tidy(db); found = await find(); }
                if (!found) return res.status(404).json({ error: 'That drawing was not found.', code: 'not_found' });
                if (found.status === 'done') return res.json({ status: 'done', imageUrl: `data:${found.mime_type};base64,${Buffer.from(found.bytes).toString('base64')}` });
                return res.json(found.status === 'failed' ? { status: 'failed', error: found.error, refunded: found.refunded } : { status: 'drawing' });
            }));
            /** The browser has it now */
            router.delete('/:id', withDb(async (db, id, email, res) => {
                await db.query("DELETE FROM kept_drawings WHERE id = $1 AND owner_email = LOWER($2) AND status <> 'drawing'", [id, email]);
                return res.json({ deleted: true });
            }));
            return router;
        },
    };
};
