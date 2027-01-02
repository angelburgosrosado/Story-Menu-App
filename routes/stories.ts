/**
 * Saved comics: the story itself, its drawings and narration, and the private reading link.
 * Everything is stored in Postgres and can only be reached by the signed-in owner,
 * except what a reading link shows.
 */
import { Router, RequestHandler } from 'express';
import crypto from 'crypto';
import type { PublicNews } from '../newsFacts';
import { publicStory } from '../studio/story';
import type { PublicStory } from '../studio/types';
import { previewImage, previewPicture } from './readingPage';

export interface Queryable { query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount: number | null }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_ID = /^[\w-]{1,64}$/;
const TOKEN = /^[\w-]{32}$/;
const MAX_STORY_BYTES = 500_000;
const MAX_FILE_BYTES = 3_000_000;
const MAX_STORIES = 200;
const MAX_FILES = 250;

/** What each kind of file must start with. A label alone is not trusted. */
const FILE_TYPES: Record<string, (bytes: Buffer) => boolean> = {
    'image/jpeg': b => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    'image/png': b => b.subarray(1, 4).toString('latin1') === 'PNG',
    'image/webp': b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
    'audio/wav': b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WAVE',
};

export const STORIES_SCHEMA = `
    CREATE TABLE IF NOT EXISTS comics (
        id UUID PRIMARY KEY,
        owner_email VARCHAR(255) NOT NULL,
        title VARCHAR(200) NOT NULL DEFAULT '',
        story JSONB NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        share_token VARCHAR(64) UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_comics_owner ON comics(owner_email, updated_at DESC);
    CREATE TABLE IF NOT EXISTS comic_files (
        comic_id UUID NOT NULL REFERENCES comics(id) ON DELETE CASCADE,
        id VARCHAR(64) NOT NULL,
        mime_type VARCHAR(40) NOT NULL,
        bytes BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (comic_id, id)
    );
`;

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const text = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';

const publicFileIds = ({ panels, front, back }: PublicStory) => {
    return new Set([...panels.flatMap(p => [p.picture, p.narration]), front?.picture, back?.picture].filter(Boolean));
};

/** What a news short may show: the cards that passed the check on the server, never what the browser sent. Nothing once it was taken down. */
const approvedNews = async (db: Queryable, id: string): Promise<Omit<PublicNews, 'host'> | undefined> =>
    (await db.query('SELECT p.approved FROM news_pieces p JOIN comics c ON c.id = p.id AND c.owner_email = p.owner_email WHERE p.id = $1 AND NOT p.removed', [id])).rows[0]?.approved || undefined;
/** What a reading link shows, while that link is on */
export const findShared = async (db: Queryable, token: string): Promise<{ id: string; story: PublicStory } | undefined> => {
    const comic = TOKEN.test(token) && (await db.query('SELECT id, story FROM comics WHERE share_token = $1', [token])).rows[0];
    if (!comic) return undefined;
    const story = publicStory(comic.story);
    if (comic.story.format !== 'news') return { id: comic.id, story };
    const news = await approvedNews(db, comic.id);
    return news && { id: comic.id, story: { ...story, title: news.cards.hook, news: { ...news, host: story.news?.host || '' } } };
};

export const createStoriesRouter = ({ getPool, requireUser }: { getPool: () => Queryable | null; requireUser: RequestHandler }): Router => {
    const router = Router();
    let tablesReady: Promise<unknown> | null = null;

    /** Runs a handler with the database, creating the two tables the first time they are needed. */
    const withDb = (work: (db: Queryable, req: any, res: any) => Promise<any>): RequestHandler => async (req: any, res: any) => {
        res.set('Cache-Control', 'private, no-store');
        const db = getPool();
        if (!db) return res.status(503).json({ error: 'Saving to your account is not available right now.', code: 'no_storage' });
        try {
            tablesReady ??= db.query(STORIES_SCHEMA);
            await tablesReady;
        } catch (e: any) {
            tablesReady = null;
            console.error('[comics] could not prepare storage:', e.message);
            return res.status(503).json({ error: 'Saving to your account is not available right now.', code: 'no_storage' });
        }
        try {
            await work(db, req, res);
        } catch (e: any) {
            console.error('[comics] request failed:', e.message);
            if (!res.headersSent) res.status(500).json({ error: 'That did not work. Please try again.', code: 'failed' });
        }
    };

    const owner = (req: any): string => String(req.verifiedEmail).toLowerCase();
    const notFound = (res: any) => res.status(404).json({ error: 'That comic was not found.', code: 'not_found' });

    const sendFile = (res: any, file: any) => {
        if (!file) return notFound(res);
        res.set('Content-Type', file.mime_type);
        res.set('X-Content-Type-Options', 'nosniff');
        return res.send(Buffer.from(file.bytes));
    };

    // ── Reading link (no sign-in) ───────────────────────────────────────────

    router.get('/shared/:token', withDb(async (db, req, res) => {
        res.set('X-Robots-Tag', 'noindex');
        const comic = await findShared(db, req.params.token);
        return comic ? res.json(comic.story) : notFound(res);
    }));

    router.get('/shared/:token/files/:fileId', withDb(async (db, req, res) => {
        res.set('X-Robots-Tag', 'noindex');
        const comic = await findShared(db, req.params.token);
        if (!comic || !publicFileIds(comic.story).has(req.params.fileId)) return notFound(res);
        const { rows } = await db.query('SELECT mime_type, bytes FROM comic_files WHERE comic_id = $1 AND id = $2', [comic.id, req.params.fileId]);
        return sendFile(res, rows[0]);
    }));

    /** The picture chat apps and social sites show with the link */
    router.get('/shared/:token/preview.jpg', withDb(async (db, req, res) => {
        res.set('X-Robots-Tag', 'noindex');
        const comic = await findShared(db, req.params.token);
        const picture = comic && previewPicture(comic.story);
        if (!picture) return notFound(res);
        const { rows: [file] } = await db.query('SELECT mime_type, bytes FROM comic_files WHERE comic_id = $1 AND id = $2', [comic.id, picture]);
        if (!file) return notFound(res);
        try {
            return sendFile(res, { mime_type: 'image/jpeg', bytes: await previewImage(Buffer.from(file.bytes)) });
        } catch (e: any) {
            console.error('[comics] preview picture sent as drawn:', e.message);
            return sendFile(res, file);
        }
    }));

    // ── The owner's comics ──────────────────────────────────────────────────

    router.use(requireUser);
    router.param('id', (_req, res, next, id) => isUuid(id) ? next() : notFound(res));

    router.get('/', withDb(async (db, req, res) => {
        const { rows } = await db.query(
            'SELECT id, title, revision, updated_at, share_token IS NOT NULL AS shared FROM comics WHERE owner_email = $1 ORDER BY updated_at DESC LIMIT $2',
            [owner(req), MAX_STORIES]);
        return res.json(rows.map(row => ({ id: row.id, title: row.title, revision: row.revision, updatedAt: row.updated_at, shared: row.shared })));
    }));

    /** Everyone in the owner's comics, so a character can be used again without opening every comic */
    router.get('/cast', withDb(async (db, req, res) => {
        const { rows } = await db.query(
            "SELECT id, title, updated_at, story->'cast' AS \"cast\", story->>'artStyle' AS art_style, story->'minors' AS minors FROM comics WHERE owner_email = $1 ORDER BY updated_at DESC LIMIT $2",
            [owner(req), MAX_STORIES]);
        return res.json(rows.map(row => ({ id: row.id, title: row.title, updatedAt: row.updated_at, artStyle: row.art_style || '', minors: row.minors === true, cast: Array.isArray(row.cast) ? row.cast : [] })));
    }));

    router.get('/:id', withDb(async (db, req, res) => {
        const { rows } = await db.query('SELECT story, revision, share_token FROM comics WHERE id = $1 AND owner_email = $2', [req.params.id, owner(req)]);
        if (!rows[0]) return notFound(res);
        const files = await db.query('SELECT id FROM comic_files WHERE comic_id = $1', [req.params.id]);
        return res.json({ story: rows[0].story, revision: rows[0].revision, shareToken: rows[0].share_token, files: files.rows.map(f => f.id) });
    }));

    /** Saves a story. `revision` is the one the browser last saw (0 for a new story), so two devices never overwrite each other silently. */
    router.put('/:id', withDb(async (db, req, res) => {
        const { story, revision } = req.body || {};
        if (!story || typeof story !== 'object' || Array.isArray(story) || !Number.isInteger(revision)) {
            return res.status(400).json({ error: 'The story could not be read.', code: 'bad_request' });
        }
        const json = JSON.stringify(story);
        if (Buffer.byteLength(json) > MAX_STORY_BYTES) return res.status(413).json({ error: 'This story is too long to save.', code: 'too_large' });
        const [id, email, title] = [req.params.id, owner(req), text(story.title, 200)];

        if (revision === 0) {
            const { rows: [{ count }] } = await db.query('SELECT COUNT(*)::int AS count FROM comics WHERE owner_email = $1', [email]);
            if (count >= MAX_STORIES) return res.status(409).json({ error: `You can keep up to ${MAX_STORIES} comics. Delete one to save this.`, code: 'too_many' });
            const created = await db.query(
                'INSERT INTO comics (id, owner_email, title, story) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING RETURNING revision',
                [id, email, title, json]);
            if (created.rows[0]) return res.json({ revision: created.rows[0].revision });
        } else {
            const saved = await db.query(
                'UPDATE comics SET title = $3, story = $4, revision = revision + 1, updated_at = NOW() WHERE id = $1 AND owner_email = $2 AND revision = $5 RETURNING revision',
                [id, email, title, json, revision]);
            if (saved.rows[0]) return res.json({ revision: saved.rows[0].revision });
        }
        const { rows } = await db.query('SELECT revision FROM comics WHERE id = $1 AND owner_email = $2', [id, email]);
        if (!rows[0]) return notFound(res);
        return res.status(409).json({ error: 'This comic was changed on another device.', code: 'changed_elsewhere', revision: rows[0].revision });
    }));

    router.delete('/:id', withDb(async (db, req, res) => {
        const { rowCount } = await db.query('DELETE FROM comics WHERE id = $1 AND owner_email = $2', [req.params.id, owner(req)]);
        if (!rowCount) return notFound(res);
        await db.query('DELETE FROM news_pieces WHERE id = $1 AND owner_email = $2', [req.params.id, owner(req)]);
        return res.json({ deleted: true });
    }));

    router.put('/:id/share', withDb(async (db, req, res) => {
        const token = req.body?.on === true ? crypto.randomBytes(24).toString('base64url') : null;
        // Turning sharing on twice keeps the link people already have.
        const { rows } = await db.query(
            'UPDATE comics SET share_token = CASE WHEN $3::text IS NULL THEN NULL ELSE COALESCE(share_token, $3::text) END WHERE id = $1 AND owner_email = $2 RETURNING share_token',
            [req.params.id, owner(req), token]);
        return rows[0] ? res.json({ shareToken: rows[0].share_token }) : notFound(res);
    }));

    router.get('/:id/files/:fileId', withDb(async (db, req, res) => {
        const { rows } = await db.query(
            'SELECT f.mime_type, f.bytes FROM comic_files f JOIN comics c ON c.id = f.comic_id WHERE c.id = $1 AND c.owner_email = $2 AND f.id = $3',
            [req.params.id, owner(req), req.params.fileId]);
        return sendFile(res, rows[0]);
    }));

    router.put('/:id/files/:fileId', withDb(async (db, req, res) => {
        const { mimeType, base64 } = req.body || {};
        const { id, fileId } = req.params;
        const looksRight = typeof mimeType === 'string' && Object.hasOwn(FILE_TYPES, mimeType) && FILE_TYPES[mimeType];
        if (!FILE_ID.test(fileId) || !looksRight || typeof base64 !== 'string') return res.status(400).json({ error: 'That file cannot be saved.', code: 'bad_request' });
        const bytes = Buffer.from(base64, 'base64');
        if (bytes.length > MAX_FILE_BYTES) return res.status(413).json({ error: 'That file is too large to save.', code: 'too_large' });
        if (!looksRight(bytes)) return res.status(400).json({ error: 'That file cannot be saved.', code: 'bad_request' });

        const { rows } = await db.query(
            'SELECT (SELECT COUNT(*)::int FROM comic_files WHERE comic_id = c.id) AS files FROM comics c WHERE id = $1 AND owner_email = $2', [id, owner(req)]);
        if (!rows[0]) return notFound(res);
        if (rows[0].files >= MAX_FILES) return res.status(409).json({ error: 'This comic has too many saved drawings.', code: 'too_many' });
        await db.query(
            'INSERT INTO comic_files (comic_id, id, mime_type, bytes) VALUES ($1, $2, $3, $4) ON CONFLICT (comic_id, id) DO UPDATE SET mime_type = EXCLUDED.mime_type, bytes = EXCLUDED.bytes',
            [id, fileId, mimeType, bytes]);
        return res.json({ saved: true });
    }));

    /**
     * Removes drawings and narration the story no longer uses. Only from the revision the browser knows,
     * and never anything recent, because another device uploads a drawing just before it saves the story.
     */
    router.post('/:id/tidy', withDb(async (db, req, res) => {
        const keep = Array.isArray(req.body?.keep) ? req.body.keep.filter((f: unknown) => typeof f === 'string') : null;
        if (!keep || !Number.isInteger(req.body.revision)) return res.status(400).json({ error: 'Say which files to keep.', code: 'bad_request' });
        const { rowCount } = await db.query(
            'DELETE FROM comic_files f USING comics c WHERE c.id = f.comic_id AND c.id = $1 AND c.owner_email = $2 AND c.revision = $4 AND f.created_at < NOW() - INTERVAL \'1 day\' AND NOT (f.id = ANY($3::text[]))',
            [req.params.id, owner(req), keep, req.body.revision]);
        return res.json({ removed: rowCount || 0 });
    }));

    return router;
};
