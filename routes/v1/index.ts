/**
 * Developer API — Task 3.6
 * REST API with API key auth, rate limiting, and OpenAPI docs.
 * Mount at /api/v1/*
 */

import { Router, Request, Response, NextFunction } from 'express';
import { getDbPool } from '../../db';

const router = Router();

// ─── API Key Validation Middleware ─────────────────────────────────────

interface ApiKeyRecord {
    key: string;
    ownerEmail: string;
    plan: 'free' | 'pro' | 'enterprise';
    rateLimit: number;
    createdAt: string;
    lastUsedAt?: string;
}

const apiKeyStore = new Map<string, ApiKeyRecord>();

export function registerApiKey(key: string, ownerEmail: string, plan: 'free' | 'pro' | 'enterprise' = 'free') {
    const limits = { free: 60, pro: 600, enterprise: 6000 };
    apiKeyStore.set(key, {
        key,
        ownerEmail,
        plan,
        rateLimit: limits[plan],
        createdAt: new Date().toISOString(),
    });
}

async function validateApiKey(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing API key. Send Authorization: Bearer <key>' });
    }

    const key = authHeader.split(' ')[1];
    const record = apiKeyStore.get(key);

    if (!record) {
        return res.status(401).json({ error: 'Invalid API key' });
    }

    // Update last used
    record.lastUsedAt = new Date().toISOString();

    // Attach to request
    (req as any).apiKey = record;
    next();
}

// ─── Rate Limiter for API Key ─────────────────────────────────────────

const apiCallCounts = new Map<string, { count: number; windowStart: number }>();

function apiKeyRateLimit(req: Request, res: Response, next: NextFunction) {
    const record = (req as any).apiKey as ApiKeyRecord;
    if (!record) return next();

    const now = Date.now();
    const entry = apiCallCounts.get(record.key);

    if (!entry || now - entry.windowStart > 60000) {
        apiCallCounts.set(record.key, { count: 1, windowStart: now });
        return next();
    }

    entry.count++;
    if (entry.count > record.rateLimit) {
        res.set('Retry-After', String(Math.ceil((entry.windowStart + 60000 - now) / 1000)));
        return res.status(429).json({
            error: 'Rate limit exceeded',
            limit: record.rateLimit,
            plan: record.plan,
            retryAfter: Math.ceil((entry.windowStart + 60000 - now) / 1000),
        });
    }

    next();
}

// ─── Apply middleware to all /api/v1 routes ────────────────────────────

router.use(validateApiKey);
router.use(apiKeyRateLimit);

// ─── Stories: a key only ever reaches its own account's stories ────────

const STORY = `p.id, p.title, p.genre, p.language, p.art_style AS "artStyle", p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;
const MINE = 'FROM projects p JOIN users u ON u.id = p.user_id WHERE LOWER(u.email) = LOWER($1)';

/** Answers with JSON, or with a plain failure that gives nothing away about the database. */
const storyRoute = (work: (pool: any, email: string, req: Request, res: Response) => Promise<any>) => async (req: Request, res: Response) => {
    const pool = getDbPool();
    if (!pool) return res.status(503).json({ error: 'Stories are not available right now' });
    try { await work(pool, (req as any).apiKey.ownerEmail, req, res); } catch (err: any) {
        console.error('[api/v1]', err.message);
        res.status(500).json({ error: 'The story could not be read' });
    }
};

// GET /api/v1/stories
router.get('/stories', storyRoute(async (pool, email, req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const genre = typeof req.query.genre === 'string' ? req.query.genre : null;
    const { rows } = await pool.query(
        `SELECT ${STORY}, COUNT(*) OVER () AS total ${MINE} AND ($2::text IS NULL OR p.genre = $2) ORDER BY p.created_at DESC LIMIT $3 OFFSET $4`,
        [email, genre, limit, (page - 1) * limit]
    );
    const total = Number(rows[0]?.total || 0);
    res.json({
        data: rows.map(({ total: _total, ...story }: any) => ({ ...story, _links: { self: `/api/v1/stories/${story.id}` } })),
        pagination: { page, limit, total, hasMore: page * limit < total },
    });
}));

const pagesOf = (saved: string | null) => { try { return JSON.parse(saved || '[]'); } catch { return []; } };

// GET /api/v1/stories/:id
router.get('/stories/:id', storyRoute(async (pool, email, req, res) => {
    const { rows } = await pool.query(`SELECT ${STORY}, p.comic_faces ${MINE} AND p.id = $2`, [email, req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Story not found' });
    const { comic_faces, ...story } = rows[0];
    res.json({ ...story, pages: pagesOf(comic_faces) });
}));

// POST /api/v1/stories/:id/export
router.post('/stories/:id/export', storyRoute(async (pool, email, req, res) => {
    const { rows } = await pool.query(`SELECT ${STORY}, p.comic_faces, p.story_html ${MINE} AND p.id = $2`, [email, req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Story not found' });
    res.setHeader('Content-Disposition', `attachment; filename="story-${rows[0].id.replace(/[^\w-]/g, '_')}.json"`);
    res.json({ title: rows[0].title, genre: rows[0].genre, pages: pagesOf(rows[0].comic_faces), narration: rows[0].story_html || '', exportedAt: new Date().toISOString() });
}));

// ─── GET /api/v1/genres — List available genres ─────────────────────────

router.get('/genres', (_req: Request, res: Response) => {
    const genres = [
        'Superhero Action', 'Historical Epics', 'Classic Horror', 'Dark Sci-Fi',
        'High Fantasy', 'Neon Noir Detective', 'Wasteland Apocalyse',
        'Lighthearted Comedy', 'Teen Drama / Slice of Life', 'Anime Story',
    ];
    res.json({ data: genres });
});

// ─── GET /api/v1/formats — List available formats ───────────────────────

router.get('/formats', (_req: Request, res: Response) => {
    const formats = [
        { id: 'comic', name: 'Comic Book', description: 'Classic graphic novel layout' },
        { id: 'visual-lesson', name: 'Visual Lesson', description: 'Educational step-by-step panels' },
        { id: 'bilingual-story', name: 'Bilingual Story', description: 'Side-by-side dual language' },
        { id: 'kid-story', name: 'Kid Story', description: 'Large illustrations for early readers' },
        { id: 'science-explainer', name: 'Science Explainer', description: 'Process-focused science concepts' },
        { id: 'history-lesson', name: 'History Lesson', description: 'Chronological narrative panels' },
    ];
    res.json({ data: formats });
});

// ─── GET /api/v1/usage — API usage stats ────────────────────────────────

router.get('/usage', async (req: Request, res: Response) => {
    const record = (req as any).apiKey as ApiKeyRecord;
    const entry = apiCallCounts.get(record.key);

    res.json({
        plan: record.plan,
        rateLimit: record.rateLimit,
        currentWindow: {
            calls: entry?.count || 0,
            remaining: Math.max(0, record.rateLimit - (entry?.count || 0)),
            resetsAt: new Date((entry?.windowStart || Date.now()) + 60000).toISOString(),
        },
    });
});

// ─── OpenAPI Spec ──────────────────────────────────────────────────────

router.get('/openapi.json', (_req: Request, res: Response) => {
    res.json({
        openapi: '3.0.3',
        info: {
            title: 'Story.Menu Developer API',
            version: '1.0.0',
            description: 'API for accessing Story.Menu stories, genres, and formats.',
        },
        servers: [{ url: 'https://storymenu.app', description: 'Production' }],
        security: [{ BearerAuth: [] }],
        components: {
            securitySchemes: {
                BearerAuth: { type: 'http', scheme: 'bearer', description: 'API key as Bearer token' },
            },
        },
        paths: {
            '/api/v1/stories': {
                get: {
                    summary: 'List stories',
                    parameters: [
                        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
                        { name: 'genre', in: 'query', schema: { type: 'string' } },
                    ],
                },
            },
            '/api/v1/stories/{id}': {
                get: { summary: 'Get story by ID', parameters: [{ name: 'id', in: 'path', required: true }] },
            },
            '/api/v1/genres': { get: { summary: 'List genres' } },
            '/api/v1/formats': { get: { summary: 'List formats' } },
            '/api/v1/usage': { get: { summary: 'API usage stats' } },
        },
    });
});

export default router;
