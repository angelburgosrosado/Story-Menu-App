/**
 * Everything kept under someone's account: profile, tokens, projects, characters, drafts and
 * personas. The owner is always the signed-in caller. Ids sent by the browser only choose
 * between that caller's own things, and a failed save is reported, never hidden.
 */
import { Router } from 'express';
import crypto from 'crypto';
import { isAdult } from '../ageRule';
import { getDbPool } from '../db';
import type { DbPool } from '../db';
import { isBootstrapAdmin } from '../db/store';
import { authCookies } from '../auth/session';
import { deleteAccount } from './deleteAccount';

const text = (value: unknown, fallback = '') => (typeof value === 'string' && value ? value : fallback);
const asJson = (value: unknown) => (value === undefined || value === null ? null : typeof value === 'string' ? value : JSON.stringify(value));
const newId = (given: unknown) => (typeof given === 'string' && /^[\w-]{1,100}$/.test(given) ? given : crypto.randomUUID());

const PROJECT_SUMMARY = `id, title, genre, language, current_page AS "currentPage", art_style AS "artStyle", hero_id AS "heroId", friend_id AS "friendId",
    villain_id AS "villainId", is_global AS "isGlobal", created_at AS "createdAt", updated_at AS "updatedAt"`;
const PROJECT = `${PROJECT_SUMMARY}, comic_faces AS "comicFaces", story_html AS "storyHtml"`;
const CHARACTER = `id, character_name AS name, role_type AS "roleType", description, image_url AS "imageUrl", is_global AS "isGlobal", created_at AS "createdAt"`;
const DRAFT = `content || jsonb_build_object('id', id, 'title', title, 'genre', genre, 'createdAt', created_at, 'updatedAt', updated_at) AS draft`;

/** The role as the pages name it. Admin screens open for the same people the admin routes answer. */
function roleName({ email, role }: { email: string; role: string | null }, emailVerified: boolean): string {
    if (isBootstrapAdmin(email) || ['admin', 'super_admin'].includes(role || '')) return emailVerified ? 'Admin' : 'Creator';
    return !role || role === 'viewer' ? 'Creator' : role[0].toUpperCase() + role.slice(1);
}

/** What someone may set on their own persona. The names go into the SQL, so nothing outside this list may. */
const PERSONA_FIELDS = ['displayName', 'shortDescription', 'longDescription', 'personaType', 'roleDefaults', 'ageGroup', 'audience_tags', 'language_tags',
    'stylePreference', 'visualSummary', 'generationSafeDescription', 'usageMode', 'referenceImageId', 'referenceImageStatus', 'recurringCharacter',
    'visibilityScope', 'consentStatus'];
const PERSONA_LISTS = new Set(['roleDefaults', 'audience_tags', 'language_tags']);

export function createLibraryRouter({ requireUser, requireAccount, defaultPersonas, getSetting }: { requireUser: any; requireAccount: any; defaultPersonas: any[]; getSetting: (key: string) => Promise<string> }): Router {
    const router = Router();
    const handle = (work: (db: DbPool, req: any, res: any) => Promise<any>) => async (req: any, res: any) => {
        const db = getDbPool();
        if (!db) return res.status(503).json({ error: 'Saving is not set up on this server' });
        try { await work(db, req, res); } catch (error: any) {
            console.error(`[library] ${req.method} ${req.path} failed:`, error.message);
            if (!res.headersSent) res.status(503).json({ error: 'Your account is not answering right now. Try again in a minute.' });
        }
    };

    // ── Profile and tokens ──
    router.get('/me', requireAccount, handle(async (db, req, res) => {
        const { rows } = await db.query(
            `SELECT id, email, display_name, role, tier, tokens, subscription_id, payment_method, created_at,
                EXISTS (SELECT 1 FROM neon_auth.account c JOIN neon_auth."user" a ON a.id = c."userId" WHERE LOWER(a.email) = LOWER(users.email) AND c.password IS NOT NULL) AS has_password
             FROM users WHERE id = $1`, [req.user.id]);
        const me = rows[0];
        // The name is changed at Neon Auth. Classes and the admin screens read our own copy
        if (req.user.name && req.user.name !== me.display_name) await db.query('UPDATE users SET display_name = $2 WHERE id = $1', [me.id, req.user.name]);
        res.json({
            id: me.id, email: me.email, displayName: req.user.name || me.display_name || '', image: req.user.image, emailVerified: req.user.emailVerified, freeTokensWaiting: req.user.freeTokensWaiting, ageCheck: req.user.age,
            role: roleName(me, req.user.emailVerified), tier: me.tier || 'Free', tokenBalance: me.tokens, subscriptionId: me.subscription_id, paymentMethod: me.payment_method, createdAt: me.created_at, hasPassword: me.has_password,
        });
    }));
    /** Takes a date of birth and keeps only the answer. A date under 18 locks the account, so another one cannot be tried. */
    router.post('/user/age', requireAccount, handle(async (db, req, res) => {
        const adult = isAdult(req.body?.birthDate);
        if (adult === null) return res.status(400).json({ error: 'Check the date of birth.' });
        await db.query(`UPDATE users SET ${adult ? 'adult_at' : 'under_18_at'} = NOW() WHERE id = $1 AND adult_at IS NULL AND under_18_at IS NULL`, [req.user.id]);
        const { rows } = await db.query('SELECT under_18_at FROM users WHERE id = $1', [req.user.id]);
        if (rows[0]?.under_18_at) return res.status(403).json({ error: 'Story.Menu is for people aged 18 and over.', code: 'under_18' });
        res.json({ success: true });
    }));
    router.get('/user/tokens', requireUser, handle(async (db, req, res) => {
        const { rows } = await db.query('SELECT tokens FROM users WHERE LOWER(email) = LOWER($1)', [req.verifiedEmail]);
        res.json({ tokens: rows[0]?.tokens || 0 });
    }));

    /** Everything we hold about the caller (GDPR Art. 20) */
    router.get('/user/export', requireAccount, handle(async (db, req, res) => {
        const mine = async (sql: string, by = req.user.id) => (await db.query(sql, [by])).rows;
        const [user, projects, characters, drafts, personas, comics, news, usage, tokens] = await Promise.all([
            mine('SELECT id, email, display_name, first_name, last_name, phone, company, internal_notes, role, tier, tokens, subscription_id, payment_method, created_at FROM users WHERE id = $1'),
            mine(`SELECT ${PROJECT} FROM projects WHERE user_id = $1`), mine(`SELECT ${CHARACTER} FROM character_vault WHERE user_id = $1`),
            mine(`SELECT ${DRAFT} FROM drafts WHERE user_id = $1`), mine('SELECT * FROM personas WHERE owner_id = $1'),
            mine('SELECT id, title, story, created_at, updated_at FROM comics WHERE owner_email = LOWER($1)', req.user.email),
            mine('SELECT id, topic, headline, facts, cards, caption, created_at FROM news_pieces WHERE owner_email = LOWER($1)', req.user.email),
            mine('SELECT operation, model, tokens_in, tokens_out, created_at FROM ai_usage_logs WHERE LOWER(user_email) = LOWER($1)', req.user.email),
            mine('SELECT what, tokens, created_at FROM token_log WHERE user_id = $1 ORDER BY id'),
        ]);
        res.setHeader('Content-Disposition', `attachment; filename="story-menu-export-${Date.now()}.json"`);
        res.json({ email: req.user.email, exportedAt: new Date().toISOString(), collections: { user, projects, characters, drafts: drafts.map(row => row.draft), personas, comics, news_shorts: news, ai_usage_logs: usage, token_log: tokens } });
    }));
    /** Asks for the account to be deleted (GDPR Art. 17) */
    router.post('/user/delete-request', requireAccount, handle(async (db, req, res) => {
        await db.query('INSERT INTO deletion_requests (email, reason) VALUES ($1, $2)', [req.user.email, text(req.body?.reason, 'User requested deletion').slice(0, 2000)]);
        res.json({ success: true, message: 'Deletion request received. An admin will review within 30 days.' });
    }));

    /** Deletes the caller's account at once. They type their email address first, so a stray click never does it. */
    router.post('/user/delete', requireAccount, handle(async (db, req, res) => {
        if (text(req.body?.email).trim().toLowerCase() !== req.user.email.toLowerCase()) return res.status(400).json({ error: 'That is not the email address of this account.' });
        try { await deleteAccount(db, req.user.email, getSetting); } catch (error: any) {
            console.error('[library] Deleting an account failed:', error.message);
            return res.status(502).json({ error: 'Your account was not deleted. Please try again in a minute, or write to admin@story.menu.' });
        }
        // The sign-in no longer exists, so the browser does not need its cookies either
        for (const cookie of authCookies(req.headers.cookie)) res.append('Set-Cookie', `${cookie.split('=')[0]}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`);
        res.json({ success: true });
    }));

    // ── Projects ──
    // The list leaves the pages out: with their pictures, a few projects would be too big for one answer
    router.get('/projects', requireAccount, handle(async (db, req, res) => {
        res.json((await db.query(`SELECT ${PROJECT_SUMMARY} FROM projects WHERE user_id = $1 OR is_global ORDER BY updated_at DESC`, [req.user.id])).rows);
    }));
    router.get('/projects/:id', requireAccount, handle(async (db, req, res) => {
        const { rows } = await db.query(`SELECT ${PROJECT} FROM projects WHERE id = $1 AND (user_id = $2 OR is_global)`, [req.params.id, req.user.id]);
        rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'Project not found' });
    }));
    const saveProject = handle(async (db, req, res) => {
        const body = req.body || {};
        const { rows } = await db.query(
            `INSERT INTO projects (id, user_id, title, genre, language, comic_faces, art_style, story_html, hero_id, friend_id, villain_id, current_page)
             VALUES ($1, $2, COALESCE($3, 'Untitled Comic'), COALESCE($4, 'Action'), COALESCE($5, 'en-US'), $6, $7, $8, $9, $10, $11, COALESCE($12, 1))
             ON CONFLICT (id) DO UPDATE SET title = COALESCE($3, projects.title), genre = COALESCE($4, projects.genre), language = COALESCE($5, projects.language),
                comic_faces = COALESCE($6, projects.comic_faces), art_style = COALESCE($7, projects.art_style), story_html = COALESCE($8, projects.story_html),
                hero_id = COALESCE($9, projects.hero_id), friend_id = COALESCE($10, projects.friend_id), villain_id = COALESCE($11, projects.villain_id),
                current_page = COALESCE($12, projects.current_page), updated_at = NOW()
             WHERE projects.user_id = $2 RETURNING ${PROJECT_SUMMARY}`,
            [newId(req.params.id || body.id), req.user.id, text(body.title) || null, text(body.genre) || null, text(body.language) || null, asJson(body.comicFaces),
                body.artStyle ?? null, body.storyHtml ?? null, body.heroId ?? null, body.friendId ?? null, body.villainId ?? null, Number.isInteger(body.currentPage) ? body.currentPage : null]
        );
        rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'Project not found' });
    });
    router.post('/projects', requireAccount, saveProject);
    router.put('/projects/:id', requireAccount, saveProject);
    router.post('/project-casting', requireAccount, handle(async (db, req, res) => {
        const { projectId, characterId } = req.body || {};
        const { rowCount } = await db.query(
            `INSERT INTO project_casting (project_id, character_id) SELECT p.id, c.id FROM projects p, character_vault c
             WHERE p.id = $1 AND p.user_id = $3 AND c.id = $2 AND (c.user_id = $3 OR c.is_global) ON CONFLICT DO NOTHING`,
            [String(projectId), String(characterId), req.user.id]
        );
        res.json({ success: true, added: rowCount > 0 });
    }));
    router.get('/export/story/:id', requireAccount, handle(async (db, req, res) => {
        const { rows } = await db.query(`SELECT ${PROJECT} FROM projects WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
        if (!rows.length) return res.status(404).json({ error: 'Story not found' });
        const project = rows[0];
        let pages: any[] = [];
        try { pages = JSON.parse(project.comicFaces || '[]'); } catch { /* an unreadable project still exports its details */ }
        res.setHeader('Content-Disposition', `attachment; filename="${project.title.replace(/[^a-z0-9]/gi, '_')}.json"`);
        res.json({ title: project.title, genre: project.genre, language: project.language, exportedAt: new Date().toISOString(), pages, narration: project.storyHtml || '' });
    }));

    // ── Characters ──
    router.get('/characters', requireAccount, handle(async (db, req, res) => {
        res.json((await db.query(`SELECT ${CHARACTER} FROM character_vault WHERE user_id = $1 OR is_global ORDER BY created_at DESC`, [req.user.id])).rows);
    }));
    router.post('/characters', requireAccount, handle(async (db, req, res) => {
        const { id, name, roleType, description, imageUrl } = req.body || {};
        if (!text(name) || !text(roleType)) return res.status(400).json({ error: 'A character needs a name and a role' });
        const { rows } = await db.query(
            `INSERT INTO character_vault (id, user_id, character_name, role_type, description, image_url) VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO UPDATE SET character_name = $3, role_type = $4, description = $5, image_url = $6, updated_at = NOW()
             WHERE character_vault.user_id = $2 RETURNING ${CHARACTER}`,
            [newId(id), req.user.id, name, roleType, text(description), text(imageUrl)]
        );
        rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'Character not found' });
    }));

    // ── Drafts ──
    router.get('/drafts', requireAccount, handle(async (db, req, res) => {
        res.json((await db.query(`SELECT ${DRAFT} FROM drafts WHERE user_id = $1 ORDER BY updated_at DESC`, [req.user.id])).rows.map(row => row.draft));
    }));
    router.post('/drafts', requireAccount, handle(async (db, req, res) => {
        const { id, userId: _ignored, title, genre, ...content } = req.body || {};
        const { rows } = await db.query(
            `INSERT INTO drafts (id, user_id, title, genre, content) VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (id) DO UPDATE SET title = $3, genre = $4, content = $5, updated_at = NOW() WHERE drafts.user_id = $2 RETURNING id`,
            [newId(id), req.user.id, text(title, 'Untitled Draft'), text(genre, 'Action'), JSON.stringify(content)]
        );
        rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'Draft not found' });
    }));

    for (const [path, table] of [['projects', 'projects'], ['characters', 'character_vault'], ['drafts', 'drafts']]) {
        router.delete(`/${path}/:id`, requireAccount, handle(async (db, req, res) => {
            const { rowCount } = await db.query(`DELETE FROM ${table} WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
            rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Not found' });
        }));
    }

    // ── Personas: ours are for everyone, someone's own are theirs alone ──
    router.get('/personas', async (req: any, res) => {
        const db = getDbPool();
        if (!db) return res.json(defaultPersonas);
        try {
            res.json((await db.query("SELECT * FROM personas WHERE status = 'Active' AND (owner_id IS NULL OR owner_id = $1) ORDER BY sort_order ASC", [req.user?.id || null])).rows);
        } catch (error: any) {
            console.error('[library] Could not list personas:', error.message);
            res.json(defaultPersonas);
        }
    });
    const personaValue = (body: any, field: string) => (PERSONA_LISTS.has(field) ? JSON.stringify(Array.isArray(body[field]) ? body[field] : [])
        : field === 'recurringCharacter' ? body[field] !== false : String(body[field] ?? ''));
    router.post('/personas', requireAccount, handle(async (db, req, res) => {
        const body = { personaType: 'Custom Character', ageGroup: 'General', language_tags: ['en'], stylePreference: 'General', usageMode: 'none', referenceImageStatus: 'None', visibilityScope: 'Private', consentStatus: 'Not Granted', ...req.body };
        body.displayName = text(body.displayName, 'Unnamed Character');
        const { rows } = await db.query(
            `INSERT INTO personas (owner_id, slug, moderationStatus, approvedForGeneration, sort_order, status, ${PERSONA_FIELDS.join(', ')})
             VALUES ($1, $2, 'Unmoderated', false, 99, 'Active', ${PERSONA_FIELDS.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING *`,
            [req.user.id, body.displayName.toLowerCase().replace(/[^a-z0-9]/g, '-'), ...PERSONA_FIELDS.map(field => personaValue(body, field))]
        );
        res.json(rows[0]);
    }));
    router.put('/personas/:id', requireAccount, handle(async (db, req, res) => {
        const body = req.body || {}, fields = PERSONA_FIELDS.filter(field => body[field] !== undefined);
        if (!fields.length) return res.status(400).json({ error: 'Nothing to change' });
        const { rowCount } = await db.query(
            `UPDATE personas SET ${fields.map((field, i) => `${field} = $${i + 3}`).join(', ')} WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id, ...fields.map(field => personaValue(body, field))]
        );
        rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Not found' });
    }));
    router.delete('/personas/:id', requireAccount, handle(async (db, req, res) => {
        const { rowCount } = await db.query('DELETE FROM personas WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
        rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Not found' });
    }));
    return router;
}
