/**
 * /api/auth/*: passes sign-in requests on to Neon Auth, so its cookies belong to our own
 * address and browsers keep them. The list below is everything the app uses; anything else
 * Neon Auth offers stays closed.
 */
import { Router } from 'express';
import { databaseUrl } from '../db';
import { authCookies, isTrustedOrigin } from './session';

const ALLOWED: Record<string, string> = {
    '/get-session': 'GET',
    '/sign-in/email': 'POST',
    '/sign-up/email': 'POST',
    '/sign-in/social': 'POST',
    '/sign-out': 'POST',
    '/request-password-reset': 'POST',
    '/reset-password': 'POST',
    '/update-user': 'POST',
    '/change-password': 'POST',
};

const NAME_LENGTH = 80;
/** What goes on to Neon Auth. For a profile change that is only what our own page can change. Null for a name that can't be used. */
function bodyFor(path: string, body: any): object | null {
    if (path === '/update-user') {
        const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '';
        return name && name.length <= NAME_LENGTH ? { name } : null;
    }
    if (path === '/change-password') return { currentPassword: body.currentPassword, newPassword: body.newPassword, revokeOtherSessions: true };
    return body;
}

/** Neon Auth's address follows from the database's, so every preview uses its own copy of the accounts. */
export function neonAuthUrl(): string {
    const configured = (process.env.NEON_AUTH_BASE_URL || '').trim().replace(/\/+$/, '');
    if (/^https:\/\//.test(configured)) return configured;
    try {
        const { hostname, pathname } = new URL(databaseUrl());
        const [endpoint, ...region] = hostname.split('.');
        if (!hostname.endsWith('.neon.tech')) return '';
        return `https://${endpoint.replace(/-pooler$/, '')}.neonauth.${region.join('.')}${pathname}/auth`;
    } catch { return ''; }
}

function ourCookie(cookie: string): string {
    const parts = cookie.split(';').map(part => part.trim()).filter(part => !/^(domain|samesite|secure|partitioned)\b/i.test(part));
    return [...parts, 'SameSite=Lax', 'Secure'].join('; ');
}

/** The session token belongs in the cookie only, where scripts on the page cannot read it. */
function withoutTokens(body: any): any {
    if (!body || typeof body !== 'object') return body;
    const { token, ...rest } = body;
    if (rest.session) { const { token: _hidden, ...session } = rest.session; rest.session = session; }
    return rest;
}

export function createAuthProxy(fetchImpl: typeof fetch = (input, init) => fetch(input, init)): Router {
    const router = Router();
    router.use(async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!Object.hasOwn(ALLOWED, req.path)) return res.status(404).json({ message: 'Not found' });
        if (ALLOWED[req.path] !== req.method) return res.status(405).json({ message: 'Method not allowed' });
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
        if (!isTrustedOrigin(req.headers.origin, host)) return res.status(403).json({ message: 'This site cannot sign people in' });

        const body = bodyFor(req.path, req.body || {});
        if (!body) return res.status(400).json({ code: 'INVALID_NAME', message: `Use a name of 1 to ${NAME_LENGTH} characters.` });

        const base = neonAuthUrl();
        if (!base) return res.status(503).json({ code: 'NOT_CONFIGURED', message: 'Sign-in is not set up on this server' });

        const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
        const headers: Record<string, string> = {
            Origin: req.headers.origin || `${local ? 'http' : 'https'}://${host}`,
            Cookie: authCookies(req.headers.cookie).join('; '),
            'x-neon-auth-middleware': 'true',
        };
        if (req.headers['user-agent']) headers['User-Agent'] = req.headers['user-agent'];
        if (req.method === 'POST') headers['Content-Type'] = 'application/json';
        try {
            const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
            const answer = await fetchImpl(`${base}${req.path}${query}`, {
                method: req.method, headers, redirect: 'manual', signal: AbortSignal.timeout(15000),
                body: req.method === 'POST' ? JSON.stringify(body) : undefined,
            });
            for (const cookie of answer.headers.getSetCookie()) res.append('Set-Cookie', ourCookie(cookie));
            const text = await answer.text();
            let reply: any = null;
            try { reply = text ? JSON.parse(text) : null; } catch { reply = { message: 'Sign-in gave an unexpected answer' }; }
            return res.status(answer.status).json(withoutTokens(reply));
        } catch (error: any) {
            console.error('[auth] Neon Auth did not answer:', error.message);
            return res.status(502).json({ code: 'UNREACHABLE', message: 'Sign-in is not answering right now. Try again in a minute.' });
        }
    });
    return router;
}
