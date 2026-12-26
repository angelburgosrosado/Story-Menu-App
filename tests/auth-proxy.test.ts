/** Passing sign-in on to Neon Auth, against a stand-in for its server */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import { createAuthProxy, neonAuthUrl } from '../auth/proxy';

const neon = vi.fn<typeof fetch>();
let server: Server, base = '';
const saved = process.env.DATABASE_URL;
beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://me:pw@ep-quiet-sea-a1b2-pooler.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require';
    const app = express().use(express.json()).use('/api/auth', createAuthProxy(neon));
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => { server.close(); if (saved === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = saved; });
beforeEach(() => { neon.mockReset(); });

describe('sign-in', () => {
    it('finds the sign-in server of the database in use', () => {
        expect(neonAuthUrl()).toBe('https://ep-quiet-sea-a1b2.neonauth.c-5.us-east-2.aws.neon.tech/neondb/auth');
    });
    it('passes on only our cookies, and hands back a cookie for this site without showing the token', async () => {
        neon.mockResolvedValue(new Response(JSON.stringify({ token: 'secret', user: { email: 'a@b.c' }, session: { token: 'secret', id: 1 } }), {
            headers: { 'Content-Type': 'application/json', 'Set-Cookie': '__Secure-neon-auth.session_token=t.s; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Domain=neon.tech' },
        }));
        const res = await fetch(`${base}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://story.menu', Cookie: 'other=1; __Secure-neon-auth.x=2' }, body: '{"email":"a@b.c","password":"p"}' });
        expect(await res.json()).toEqual({ user: { email: 'a@b.c' }, session: { id: 1 } });
        expect(res.headers.get('set-cookie')).toBe('__Secure-neon-auth.session_token=t.s; Path=/; HttpOnly; SameSite=Lax; Secure');
        const [url, init] = neon.mock.calls[0] as any;
        expect(String(url)).toBe(`${neonAuthUrl()}/sign-in/email`);
        expect(init.headers).toMatchObject({ Cookie: '__Secure-neon-auth.x=2', Origin: 'https://story.menu' });
    });
    it.each(['request-password-reset', 'reset-password'])('passes on %s', async path => {
        neon.mockResolvedValue(new Response('{"status":true}', { headers: { 'Content-Type': 'application/json' } }));
        const sent = path === 'reset-password' ? { token: 'from-the-email', newPassword: 'tidepools-2' } : { email: 'a@b.c', redirectTo: 'https://story.menu/reset-password' };
        const res = await fetch(`${base}/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://story.menu' }, body: JSON.stringify(sent) });
        expect(res.status).toBe(200);
        const [url, init] = neon.mock.calls[0] as any;
        expect(String(url)).toBe(`${neonAuthUrl()}/${path}`);
        expect(JSON.parse(init.body)).toEqual(sent);
    });
    describe('changing a profile', () => {
        const change = (path: string, sent: object) => fetch(`${base}/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://story.menu' }, body: JSON.stringify(sent) });
        const passedOn = () => JSON.parse((neon.mock.calls[0] as any)[1].body);
        beforeEach(() => { neon.mockResolvedValue(new Response('{"status":true,"token":"secret"}', { headers: { 'Content-Type': 'application/json' } })); });

        it('passes on the name, tidied, and nothing else', async () => {
            expect((await change('update-user', { name: '  Robin   Reader ', image: 'https://elsewhere.example/x.png', role: 'admin' })).status).toBe(200);
            expect(passedOn()).toEqual({ name: 'Robin Reader' });
        });
        it.each(['', '   ', 'x'.repeat(81), 7, undefined])('refuses %j as a name', async name => {
            const res = await change('update-user', { name });
            expect(res.status).toBe(400);
            expect((await res.json()).code).toBe('INVALID_NAME');
            expect(neon).not.toHaveBeenCalled();
        });
        it('always signs out the other devices with a new password', async () => {
            const res = await change('change-password', { currentPassword: 'a', newPassword: 'b', revokeOtherSessions: false });
            expect(await res.json()).toEqual({ status: true });
            expect(passedOn()).toEqual({ currentPassword: 'a', newPassword: 'b', revokeOtherSessions: true });
        });
    });
    it('answers for nothing else, and not for other websites', async () => {
        expect((await fetch(`${base}/api/auth/admin/list-users`)).status).toBe(404);
        expect((await fetch(`${base}/api/auth/constructor`)).status).toBe(404);
        expect((await fetch(`${base}/api/auth/sign-out`)).status).toBe(405);
        expect((await fetch(`${base}/api/auth/sign-out`, { method: 'POST', headers: { Origin: 'https://elsewhere.example' } })).status).toBe(403);
        expect(neon).not.toHaveBeenCalled();
    });
    it('says so when Neon Auth cannot be reached', async () => {
        neon.mockRejectedValue(new Error('down'));
        expect((await fetch(`${base}/api/auth/get-session`)).status).toBeGreaterThanOrEqual(500);
    });
});
