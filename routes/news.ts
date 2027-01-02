/**
 * News shorts: what is in the news, the facts of one story, and the cards written from them.
 * The facts stay on the server, so the cards and the reading page only ever use what the search found.
 */
import { RequestHandler, Router } from 'express';
import { AiError, CallContext, chooseProvider, Usage, writeJson } from '../ai';
import { reportProblem } from '../alerts';
import { addRequest, cardsRequest, checkRequest, factsRequest, readTopic, tidyAdded, tidyCards, tidyCheck, tidyFacts, tidyScene, tidyToday, todayRequest } from '../ai/news';
import { bad, words } from '../ai/story';
import { CARD_PARTS, CARD_ROOM, canHost, enoughTicked, FoundFacts, isFresh, NewsCards, NewsFact, NewsItem, Problem, publicFacts, TICK_MORE } from '../newsFacts';
import { peopleNamedIn, personById, plainly } from '../publicPeople';
import type { Queryable } from './stories';

/** What each step costs in tokens. The looking up is what costs us money. */
export const NEWS_TOKENS = { facts: 8, cards: 2, check: 1 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Off on the live site until the owner says so. Previews always have it. */
export const newsIsOn = (): boolean => process.env.VERCEL_ENV !== 'production' || (process.env.NEWS_SHORTS_LIVE || '').trim().toLowerCase() === 'yes';
const canSearch = (ctx: CallContext): boolean => { try { return !!chooseProvider('text', { search: true }, ctx); } catch { return false; } };

interface Tools {
    getPool: () => Queryable | null;
    requireUser: RequestHandler;
    limiter: RequestHandler;
    reportLimiter: RequestHandler;
    aiHandler: (name: string, run: (req: any, res: any) => Promise<any>) => RequestHandler;
    charge: (req: any, tokens: number) => Promise<void>;
    logged: <T extends { model: string; usage: Usage }>(req: any, result: T) => T;
    aiContext: (req: any) => CallContext;
}
interface Piece extends FoundFacts { id: string }

const owner = (req: any) => String(req.verifiedEmail).toLowerCase();
const toPiece = (row: any): Piece => ({ id: row.id, topic: row.topic, headline: row.headline, serious: row.serious, facts: row.facts, checkedAt: new Date(row.checked_at).toISOString() });

export const createNewsRouters = ({ getPool, requireUser, limiter, reportLimiter, aiHandler, charge, logged, aiContext }: Tools): { news: Router; ai: Router; admin: Router } => {
    const [news, ai, admin] = [Router(), Router(), Router()];
    const store = (): Queryable => {
        const db = getPool();
        if (!db) throw new AiError('not_configured', 'News shorts are not available right now.');
        return db;
    };
    const whenOn: RequestHandler = (_req, res, next) => newsIsOn() ? next() : res.status(404).json({ error: 'News shorts are not available yet.', code: 'not_found' });
    const plain = (run: (req: any, res: any) => Promise<any>): RequestHandler => async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        try { await run(req, res); } catch (e: any) {
            console.error('[news] request failed:', e.message);
            if (!res.headersSent) res.status(e instanceof AiError ? e.status : 500).json({ error: e instanceof AiError ? e.message : 'That did not work. Please try again.', code: 'failed' });
        }
    };
    const pieceId = (value: unknown): string => {
        if (typeof value !== 'string' || !UUID.test(value)) throw bad('Start the news short again.');
        return value;
    };
    const findPiece = async (db: Queryable, req: any, id: string): Promise<Piece> => {
        const { rows: [row] } = await db.query('SELECT * FROM news_pieces WHERE id = $1 AND owner_email = $2', [id, owner(req)]);
        if (!row) throw bad('The facts of this story are gone. Look them up again.');
        if (row.removed) throw new AiError('blocked', 'This news short was taken down.');
        return toPiece(row);
    };
    const blockedWords = async (db: Queryable): Promise<string[]> => (await db.query('SELECT words FROM news_blocked')).rows.map(r => plainly(r.words)).filter(Boolean);
    const isBlocked = (blocked: string[], text: string) => { const said = ` ${plainly(text)} `; return blocked.some(b => said.includes(` ${b} `)); };
    const refuseBlocked = async (db: Queryable, text: string) => {
        if (isBlocked(await blockedWords(db), text)) throw new AiError('blocked', 'This topic is closed for news shorts right now. Pick another story.');
    };
    /** The facts the creator ticked, straight from what was found */
    const tickedOf = (piece: Piece, { ticked, confirmed }: any): NewsFact[] => {
        const facts = piece.facts.filter(f => Array.isArray(ticked) && ticked.includes(f.id));
        if (!enoughTicked(piece.facts, facts.map(f => f.id))) throw bad(TICK_MORE);
        if (confirmed !== true) throw bad('Confirm that you checked the facts.');
        if (!isFresh(piece.checkedAt)) throw bad('These facts are more than 24 hours old. Look them up again first.');
        return facts;
    };

    // ── In the news today: one list for everyone ────────────────────────────

    // A morning list stays until the next morning, with some room for a late run
    const readToday = async (db: Queryable) => {
        const { rows: [row] } = await db.query(`SELECT items, made_at, made_at < NOW() - INTERVAL '25 hours' AS old FROM news_today WHERE id = 1 AND made_at > NOW() - INTERVAL '30 hours'`);
        const { rows: added } = await db.query(`SELECT id, item FROM news_added WHERE created_at > NOW() - INTERVAL '1 day' ORDER BY id DESC`);
        const blocked = await blockedWords(db), titles = new Set<string>();
        const items = [...added.map(r => ({ ...r.item, added: r.id })), ...(row?.items || [])] as (NewsItem & { added?: number })[];
        return {
            items: items.filter(i => !isBlocked(blocked, `${i.title} ${i.about}`) && !titles.has(i.title) && titles.add(i.title)),
            madeAt: row ? new Date(row.made_at).toISOString() : null, old: row ? !!row.old : true,
        };
    };
    /** What everybody sees, without who put it there */
    const forAll = async (db: Queryable) => {
        const today = await readToday(db);
        return { on: true, ...today, items: today.items.map(({ added: _, ...item }) => item) };
    };
    /** Looks the news up, unless somebody else is doing that right now. Says whether there is a new list. */
    const lookUpToday = async (db: Queryable, req: any, { onlyWhenOld }: { onlyWhenOld: boolean }): Promise<'done' | 'not-now' | 'too-few'> => {
        await db.query('INSERT INTO news_today (id) VALUES (1) ON CONFLICT DO NOTHING');
        const mine = await db.query(`UPDATE news_today SET asked_at = NOW() WHERE id = 1 AND (asked_at IS NULL OR asked_at < NOW() - INTERVAL '${onlyWhenOld ? '5 minutes' : '1 minute'}')
            ${onlyWhenOld ? `AND (made_at IS NULL OR made_at < NOW() - INTERVAL '25 hours')` : ''}`);
        if (!mine.rowCount) return 'not-now';
        const { value, seen = [] } = logged({ verifiedEmail: req.verifiedEmail || 'daily news', path: '/news-today' }, await writeJson<any>(todayRequest(new Date()), {}, aiContext(req)));
        const items = tidyToday(value, seen);
        if (items.length < 3) {
            console.warn('[news] too few stories for the list of today:', JSON.stringify((value?.stories || []).map((s: any) => [s?.title, s?.serious, ...(s?.sources || []).map((p: any) => p?.url)])).slice(0, 6000), 'seen:', seen.length, seen.slice(0, 60).join(' ').slice(0, 6000));
            return 'too-few';
        }
        await db.query('UPDATE news_today SET items = $1, made_at = NOW() WHERE id = 1', [JSON.stringify(items)]);
        return 'done';
    };
    news.get('/today', plain(async (req, res) => {
        const db = getPool();
        if (!newsIsOn() || !db || !canSearch(aiContext(req))) return res.json({ on: false, items: [], madeAt: null, old: false });
        const today = await forAll(db);
        // Every visitor of the homepage asks for this, so the network keeps the answer for a minute
        res.set('Cache-Control', 'public, max-age=0, s-maxage=60');
        return res.json(today);
    }));
    // Vercel calls this every morning (schedules in vercel.json) and sends CRON_SECRET along
    news.get('/daily', plain(async (req, res) => {
        const secret = process.env.CRON_SECRET || '';
        if (secret.length < 16 || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });
        if (!newsIsOn()) return res.json({ result: 'off' });
        try {
            const result = await lookUpToday(store(), req, { onlyWhenOld: false });
            if (result === 'too-few') await reportProblem({ what: 'The daily news list found too few stories, so the last one stays', where: 'GET /api/news/daily' });
            return res.json({ result });
        } catch (e) {
            await reportProblem({ what: 'The daily news list could not be made', where: 'GET /api/news/daily' });
            throw e;
        }
    }));
    // In case the morning run failed: the first person who opens News shorts gets a new list. Nobody pays for this one.
    ai.post('/news-today', requireUser, whenOn, aiHandler('Looking up the news', async (req, res) => {
        const db = store();
        await lookUpToday(db, req, { onlyWhenOld: true });
        return res.json(await forAll(db));
    }));

    // ── One story ───────────────────────────────────────────────────────────

    ai.post('/news-facts', requireUser, whenOn, limiter, aiHandler('Looking up the facts', async (req, res) => {
        const db = store(), id = pieceId(req.body.id), topic = readTopic(req.body), ctx = aiContext(req);
        await refuseBlocked(db, topic);
        chooseProvider('text', { search: true }, ctx);
        await charge(req, NEWS_TOKENS.facts);
        const { value, seen = [] } = logged(req, await writeJson<any>(factsRequest(topic, new Date()), {}, ctx));
        const found = tidyFacts(value, seen);
        await refuseBlocked(db, [found.headline, ...found.facts.map(f => f.text)].join(' '));
        const { rows: [row] } = await db.query(`INSERT INTO news_pieces (id, owner_email, topic, headline, serious, facts) VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (id) DO UPDATE SET topic = $3, headline = $4, serious = $5, facts = $6, checked_at = NOW()
            WHERE news_pieces.owner_email = $2 AND NOT news_pieces.removed RETURNING *`, [id, owner(req), topic, found.headline, found.serious, JSON.stringify(found.facts)]);
        if (!row) throw bad('Start the news short again.');
        return res.json(toPiece(row));
    }));
    /** For a browser that lost the connection while the facts were looked up */
    news.get('/pieces/:id', requireUser, whenOn, plain(async (req, res) => res.json(await findPiece(store(), req, pieceId(req.params.id)))));

    const readCards = (given: any): NewsCards => {
        const cards = Object.fromEntries(CARD_PARTS.map(part => [part, words(given?.[part], 2000)])) as unknown as NewsCards;
        const long = CARD_PARTS.find(part => cards[part].length > CARD_ROOM[part] * 1.5);
        if (long) throw bad('One of the cards has too many words. Make it shorter.');
        if (!cards.hook || !cards.what || !cards.why || !cards.close) throw bad('One of the cards is empty.');
        return cards;
    };
    const findProblems = async (req: any, cards: NewsCards, caption: string, facts: NewsFact[]): Promise<Problem[]> =>
        tidyCheck(logged(req, await writeJson<any>(checkRequest(cards, caption, facts), {}, aiContext(req))).value, cards, facts);
    /** Only words that passed the check are kept for the reading page, which goes on showing these until others pass */
    const approve = (db: Queryable, { id, checkedAt }: Piece, cards: NewsCards, facts: NewsFact[]) =>
        db.query('UPDATE news_pieces SET approved = $2 WHERE id = $1', [id, JSON.stringify({ cards, facts: publicFacts(facts), checkedAt })]);

    ai.post('/news-short', requireUser, whenOn, limiter, aiHandler('Writing the cards', async (req, res) => {
        const db = store(), piece = await findPiece(db, req, pieceId(req.body.id)), facts = tickedOf(piece, req.body), host = personById(req.body.host);
        if (!host || !canHost(host)) throw bad('Choose someone from long ago to present the news.');
        await charge(req, NEWS_TOKENS.cards);
        const request = cardsRequest({ facts, host, language: words(req.body.language, 12) || 'en', serious: piece.serious });
        let cards!: NewsCards, extra!: { scene: string; caption: string }, problems: Problem[] = [];
        // One more try when the writer added something the facts don't say
        for (let round = 0; round < 2; round++) {
            const prompt = problems.length ? `${request.prompt}\n\nAn earlier try was turned down for this. Avoid it:\n${problems.map(p => `- ${p.problem}`).join('\n')}` : request.prompt;
            const { value } = logged(req, await writeJson<any>({ ...request, prompt }, {}, aiContext(req)));
            cards = tidyCards(value);
            extra = tidyScene(value);
            problems = await findProblems(req, cards, extra.caption, facts);
            if (!problems.length) break;
        }
        if (!problems.length) await approve(db, piece, cards, facts);
        // The artist only ever draws the host, whatever the writer put in the scene
        if (peopleNamedIn(extra.scene).some(p => p.id !== host.id)) extra.scene = `${host.name} holds up a newspaper without any words on it and points at it with a smile`;
        return res.json({ cards, ...extra, problems });
    }));

    ai.post('/news-check', requireUser, whenOn, limiter, aiHandler('Checking the cards', async (req, res) => {
        const db = store(), piece = await findPiece(db, req, pieceId(req.body.id)), facts = tickedOf(piece, req.body);
        const cards = readCards(req.body.cards), caption = words(req.body.caption, 400);
        await refuseBlocked(db, [...Object.values(cards), caption].join(' '));
        await charge(req, NEWS_TOKENS.check);
        const problems = await findProblems(req, cards, caption, facts);
        if (!problems.length) await approve(db, piece, cards, facts);
        return res.json({ problems });
    }));

    // ── Mistakes readers report ─────────────────────────────────────────────

    news.post('/reports', reportLimiter, plain(async (req, res) => {
        const db = store(), message = words(req.body?.message, 1000), token = String(req.body?.token || '');
        if (message.length < 5) throw bad('Say in a few words what is wrong.');
        const { rowCount } = await db.query(`INSERT INTO news_reports (piece_id, message)
            SELECT p.id, $2 FROM news_pieces p JOIN comics c ON c.id = p.id WHERE c.share_token = $1 AND NOT p.removed
            AND (SELECT COUNT(*) FROM news_reports r WHERE r.piece_id = p.id AND NOT r.done) < 50`, [token, message]);
        if (!rowCount) throw bad('This news short can’t be reported right now.');
        return res.json({ sent: true });
    }));

    // ── For the owner of the site ───────────────────────────────────────────

    const all = async (db: Queryable) => {
        const pieces = await db.query(`SELECT p.id, p.owner_email, p.headline, p.approved, p.removed, p.created_at, c.share_token,
            COALESCE((SELECT json_agg(json_build_object('id', r.id, 'message', r.message, 'at', r.created_at) ORDER BY r.id) FROM news_reports r WHERE r.piece_id = p.id AND NOT r.done), '[]') AS reports
            FROM news_pieces p LEFT JOIN comics c ON c.id = p.id ORDER BY EXISTS (SELECT 1 FROM news_reports r WHERE r.piece_id = p.id AND NOT r.done) DESC, p.created_at DESC LIMIT 200`);
        const closed = await db.query('SELECT id, words FROM news_blocked ORDER BY words');
        return {
            on: newsIsOn(), today: await readToday(db), closed: closed.rows,
            pieces: pieces.rows.map(p => ({ id: p.id, owner: p.owner_email, headline: p.approved?.cards?.hook || p.headline, facts: p.approved?.facts || [], removed: p.removed, createdAt: p.created_at, shareToken: p.share_token, reports: p.reports })),
        };
    };
    const change = (path: string, run: (db: Queryable, req: any) => Promise<unknown>) =>
        admin.post(path, plain(async (req, res) => { const db = store(); await run(db, req); return res.json(await all(db)); }));
    admin.get('/news', plain(async (_req, res) => res.json(await all(store()))));
    change('/news/today/refresh', async (db, req) => {
        const result = await lookUpToday(db, req, { onlyWhenOld: false });
        if (result === 'not-now') throw new AiError('rate_limited', 'The news is being looked up already. Try again in a minute.');
        if (result === 'too-few') throw new AiError('blocked', 'The search found too few stories, so the last list stays. Try again later.');
    });
    change('/news/today/add', async (db, req) => {
        const topic = readTopic(req.body);
        await refuseBlocked(db, topic);
        const { value, seen = [] } = logged({ verifiedEmail: req.verifiedEmail, path: '/news-add' }, await writeJson<any>(addRequest(topic, new Date()), {}, aiContext(req)));
        const item = tidyAdded(value, seen);
        await refuseBlocked(db, `${item.title} ${item.about}`);
        await db.query(`DELETE FROM news_added WHERE created_at < NOW() - INTERVAL '1 day' OR item->>'title' = $1`, [item.title]);
        await db.query('INSERT INTO news_added (item) VALUES ($1)', [JSON.stringify(item)]);
    });
    change('/news/today/remove', async (db, req) => {
        const title = words(req.body?.title, 200);
        await db.query(`DELETE FROM news_added WHERE item->>'title' = $1`, [title]);
        await db.query(`UPDATE news_today SET items = COALESCE((SELECT jsonb_agg(i ORDER BY n) FROM jsonb_array_elements(items) WITH ORDINALITY AS t(i, n) WHERE i->>'title' <> $1), '[]') WHERE id = 1`, [title]);
    });
    change('/news/pieces/:id', (db, req) => db.query('UPDATE news_pieces SET removed = $2 WHERE id = $1', [pieceId(req.params.id), req.body?.removed === true]));
    change('/news/pieces/:id/reports-done', (db, req) => db.query('UPDATE news_reports SET done = TRUE WHERE piece_id = $1', [pieceId(req.params.id)]));
    change('/news/closed', async (db, req) => {
        const topic = plainly(words(req.body?.words, 120));
        if (topic.length < 3) throw bad('Type a topic of at least three letters.');
        await db.query('INSERT INTO news_blocked (words) VALUES ($1) ON CONFLICT DO NOTHING', [topic]);
    });
    change('/news/closed/:id/open', (db, req) => db.query('DELETE FROM news_blocked WHERE id = $1', [Number(req.params.id) || 0]));

    return { news, ai, admin };
};
