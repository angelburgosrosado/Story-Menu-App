// @vitest-environment jsdom
/** The account page in the Studio, with the sign-in module and stand-in answers from the server */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const me = { id: 'u1', email: 'robin@example.com', displayName: 'Robin', image: '', emailVerified: true, role: 'Creator', tier: 'Free', tokenBalance: 40, hasPassword: true };
let answers: Record<string, { status: number; body: unknown }>;
const sent = vi.fn();
beforeEach(() => {
    sent.mockReset();
    localStorage.clear();
    answers = { '/api/me': { status: 200, body: me } };
    vi.stubGlobal('fetch', async (url: string, init?: any) => {
        if (init?.body) sent(url, JSON.parse(init.body));
        const answer = answers[url] || { status: 200, body: { status: true } };
        return new Response(JSON.stringify(answer.body), { status: answer.status });
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const account = { id: 'u1', name: 'Robin', email: 'robin@example.com', tokens: 40, plan: 'Free', hasPassword: true };
async function open(over = {}) {
    const { AccountPage } = await import('../studio/AccountPage');
    const signOut = vi.fn(), deleted = vi.fn();
    render(<AccountPage account={{ ...account, ...over }} signIn={vi.fn()} signOut={signOut} showPlans={vi.fn()} deleted={deleted} />);
    return { signOut, deleted };
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the account page', () => {
    it('saves a new name on the server', async () => {
        await open();
        expect((screen.getByRole('button', { name: 'Save name' }) as HTMLButtonElement).disabled).toBe(true);
        fill('Name', 'Robin Reader');
        press('Save name');
        expect(await screen.findByText('Your name is saved.')).toBeTruthy();
        expect(sent).toHaveBeenCalledWith('/api/auth/update-user', { name: 'Robin Reader' });
    });
    it('says so when the name was not saved', async () => {
        answers['/api/auth/update-user'] = { status: 502, body: { code: 'UNREACHABLE', message: 'Sign-in is not answering right now. Try again in a minute.' } };
        await open();
        fill('Name', 'Robin Reader');
        press('Save name');
        expect((await screen.findByRole('alert')).textContent).toContain('not answering');
        expect(screen.queryByText('Your name is saved.')).toBeNull();
    });
    it('changes the password, and explains a wrong one', async () => {
        answers['/api/auth/change-password'] = { status: 400, body: { code: 'INVALID_PASSWORD', message: 'Invalid password' } };
        await open();
        fill('Current password', 'tidepools-0');
        fill('New password', 'tidepools-2');
        press('Change password');
        expect((await screen.findByRole('alert')).textContent).toBe('The current password is not right.');
        delete answers['/api/auth/change-password'];
        press('Change password');
        expect(await screen.findByText(/Your password is changed/)).toBeTruthy();
        expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('');
    });
    it('offers someone who uses Google a link by email instead of a password form', async () => {
        await open({ hasPassword: false });
        expect(screen.queryByLabelText('Current password')).toBeNull();
        press('Email me a link');
        expect(await screen.findByText(/A link is on its way to robin@example.com/)).toBeTruthy();
        expect(sent.mock.calls[0][1].email).toBe('robin@example.com');
    });
    it('signs out', async () => {
        const { signOut } = await open();
        press('Sign out');
        expect(signOut).toHaveBeenCalled();
    });
});

describe('deleting the account', () => {
    const start = async () => { const opened = await open(); press('Delete my account'); return opened; };
    const last = () => screen.getByRole('button', { name: 'Delete my account for good' }) as HTMLButtonElement;
    const label = 'Type your email address to confirm';
    it('needs the right email address, and forgets the person here', async () => {
        const { deleted } = await start();
        expect(last().disabled).toBe(true);
        fill(label, 'robin@example.co');
        expect(last().disabled).toBe(true);
        localStorage.setItem('infinite_heroes_creator', 'theirs');
        fill(label, 'Robin@example.com');
        fireEvent.click(last());
        await vi.waitFor(() => expect(deleted).toHaveBeenCalled());
        expect(sent).toHaveBeenCalledWith('/api/user/delete', { email: 'Robin@example.com' });
        expect(localStorage.getItem('infinite_heroes_creator')).toBeNull();
    });
    it('says so when it did not work, and keeps the sign-in', async () => {
        answers['/api/user/delete'] = { status: 502, body: { error: 'Your account was not deleted.' } };
        const { deleted } = await start();
        localStorage.setItem('infinite_heroes_creator', 'theirs');
        fill(label, 'robin@example.com');
        fireEvent.click(last());
        expect((await screen.findByRole('alert')).textContent).toContain('was not deleted');
        expect(deleted).not.toHaveBeenCalled();
        expect(localStorage.getItem('infinite_heroes_creator')).toBe('theirs');
    });
    it('can be called off', async () => {
        await start();
        press('Keep my account');
        expect(screen.getByRole('button', { name: 'Delete my account' })).toBeTruthy();
        expect(sent).not.toHaveBeenCalled();
    });
});

describe('signing out', () => {
    it('leaves nothing of the person in this browser', async () => {
        const { signOut } = await import('../signIn');
        for (const key of ['infinite_heroes_creator', 'story_menu_tabs', 'story_menu_current_comic', 'story_menu_draft']) localStorage.setItem(key, 'theirs');
        localStorage.setItem('story_menu_skin', 'comic');
        await signOut();
        expect(Object.keys(localStorage)).toEqual(['story_menu_skin']);
    });
    it('keeps everything when the server did not sign them out', async () => {
        answers['/api/auth/sign-out'] = { status: 502, body: { message: 'down' } };
        const { signOut } = await import('../signIn');
        localStorage.setItem('infinite_heroes_creator', 'theirs');
        await expect(signOut()).rejects.toThrow('down');
        expect(localStorage.getItem('infinite_heroes_creator')).toBe('theirs');
    });
});
