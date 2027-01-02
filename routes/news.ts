/**
 * News shorts: what is in the news, the facts of one story, and the cards written from them.
 * The facts stay on the server, so the cards and the reading page only ever use what the search found.
 */
import { RequestHandler, Router } from 'express';
import { AiError, CallContext, chooseProvider, Usage, writeJson } from '../ai';
import { cardsRequest, checkRequest, factsRequest, Problem, readTopic, tidyCards, tidyCheck, tidyFacts, tidyScene, tidyToday, todayRequest } from '../ai/news';
import { bad, words } from '../ai/story';
import { CARD_PARTS, CARD_ROOM, canHost, isFresh, NewsCards, NewsFact, NewsItem } from '../newsFacts';
import { peopleNamedIn, personById, plainly } from '../publicPeople';
import type { Queryable } from './stories';

/** What each step costs in tokens. The looking up is what costs us money. */
export const NEWS_TOKENS = { facts: 8, cards: 2, check: 1 } as const;
const HOUR = '1 hour';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Off on the live site until the owner says so. Previews always have it. */
export const newsIsOn = (): boolean => process.env.VERCEL_ENV !== 'production' || (process.env.NEWS_SHORTS_LIVE || '').trim().toLowerCase() === 'yes';
const canSearch = (ctx: CallContext): boolean => { try { return !!chooseProvider('text', { search: true }, ctx); } catch { return false; } };

interface Tools {
    getPool: () => Queryable | null;
    requireUser: RequestHandler;
    requireAdmin: RequestHandler;
    limiter: RequestHandler;
    aiHandler: (name: string, run: (req: any, res: any) => Promise<any>) => RequestHandler;
    charge: (req: any, tokens: number) => Promise<void>;
    logged: <T extends { model: string; usage: Usage }>(req: any, result: T) => T;
    aiContext: (req: any) => CallContext;
}
export interface Piece { id: string; topic: string; headline: string; serious: boolean; facts: NewsFact[]; checkedAt: string; removed: boolean }

const owner = (req: any) => String(req.verifiedEmail).toLowerCase();
const toPiece = (row: any): Piece => ({ id: row.id, topic: row.topic, headline: row.headline, serious: row.serious, facts: row.facts, checkedAt: new Date(row.checked_at).toISOString(), removed: row.removed });

export const createNewsRouters = ({ getPool, requireUser, requireAdmin, limiter, aiHandler, charge, logged, aiContext }: Tools): { news: Router; ai: Router; admin: Router } => {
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
    const tickedOf = (piece: Piece, ticked: unknown): NewsFact[] => {
        const facts = piece.facts.filter(f => Array.isArray(ticked) && ticked.includes(f.id));
        if (facts.length < 2) throw bad('Tick at least two facts.');
        if (!isFresh(piece.checkedAt)) throw bad('These facts are more than 24 hours old. Look them up again first.');
        return facts;
    };

    // ── In the news today: one list for everyone ────────────────────────────

    const readToday = async (db: Queryable) => {
        const { rows: [row] } = await db.query(`SELECT items, made_at, made_at < NOW() - INTERVAL '${HOUR}' AS old FROM news_today WHERE id = 1 AND made_at IS NOT NULL`);
        const blocked = row ? await blockedWords(db) : [];
        return { items: ((row?.items || []) as NewsItem[]).filter(i => !isBlocked(blocked, `${i.title} ${i.about}`)), madeAt: row ? new Date(row.made_at).toISOString() : null, old: row ? !!row.old : true };
    };
    news.get('/today', plain(async (req, res) => {
        const db = getPool();
        if (!newsIsOn() || !db || !canSearch(aiContext(req))) return res.json({ on: false, items: [], madeAt: null, old: false });
        return res.json({ on: true, ...(await readToday(db)) });
    }));
    // Nobody pays for this one. It runs at most once an hour, and only when somebody is looking.
    ai.post('/news-today', requireUser, whenOn, aiHandler('Looking up the news', async (req, res) => {
        const db = store();
        await db.query('INSERT INTO news_today (id) VALUES (1) ON CONFLICT DO NOTHING');
        const mine = await db.query(`UPDATE news_today SET asked_at = NOW() WHERE id = 1
            AND (made_at IS NULL OR made_at < NOW() - INTERVAL '${HOUR}') AND (asked_at IS NULL OR asked_at < NOW() - INTERVAL '5 minutes')`);
        if (mine.rowCount) {
            const { value, seen = [] } = logged(req, await writeJson<any>(todayRequest(new Date()), {}, aiContext(req)));
            const items = tidyToday(value, seen);
            if (items.length >= 3) await db.query('UPDATE news_today SET items = $1, made_at = NOW() WHERE id = 1', [JSON.stringify(items)]);
        }
        return res.json({ on: true, ...(await readToday(db)) });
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
            ON CONFLICT (id) DO UPDATE SET topic = $3, headline = $4, serious = $5, facts = $6, cards = NULL, caption = '', ticked = NULL, checked_at = NOW()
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
    /** Only words that passed the check are kept for the reading page */
    const approve = (db: Queryable, id: string, cards: NewsCards, caption: string, facts: NewsFact[]) =>
        db.query('UPDATE news_pieces SET cards = $2, caption = $3, ticked = $4, approved_at = NOW() WHERE id = $1', [id, JSON.stringify(cards), caption, JSON.stringify(facts.map(f => f.id))]);

    ai.post('/news-short', requireUser, whenOn, limiter, aiHandler('Writing the cards', async (req, res) => {
        const db = store(), piece = await findPiece(db, req, pieceId(req.body.id)), facts = tickedOf(piece, req.body.ticked), host = personById(req.body.host);
        if (req.body.confirmed !== true) throw bad('Confirm that you checked the facts.');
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
        if (!problems.length) await approve(db, piece.id, cards, extra.caption, facts);
        // The artist only ever draws the host, whatever the writer put in the scene
        if (peopleNamedIn(extra.scene).some(p => p.id !== host.id)) extra.scene = `${host.name} holds up a newspaper without any words on it and points at it with a smile`;
        return res.json({ cards, ...extra, problems });
    }));

    ai.post('/news-check', requireUser, whenOn, limiter, aiHandler('Checking the cards', async (req, res) => {
        const db = store(), piece = await findPiece(db, req, pieceId(req.body.id)), facts = tickedOf(piece, req.body.ticked);
        const cards = readCards(req.body.cards), caption = words(req.body.caption, 400);
        await refuseBlocked(db, [...Object.values(cards), caption].join(' '));
        await charge(req, NEWS_TOKENS.check);
        const problems = await findProblems(req, cards, caption, facts);
        if (!problems.length) await approve(db, piece.id, cards, caption, facts);
        return res.json({ problems });
    }));

    return { news, ai, admin };
};
