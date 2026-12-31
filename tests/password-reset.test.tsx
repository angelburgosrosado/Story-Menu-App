// @vitest-environment jsdom
/** Choosing a new password: the screen and the sign-in module together, against stand-in answers */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

let answer: { status: number; body: unknown };
const sent = vi.fn();
const reply = (status: number, body: unknown) => { answer = { status, body }; };

/** Opens the page at an address, the way the link in the email does */
async function open(address: string) {
    window.history.replaceState(null, '', address);
    vi.resetModules();
    await import('../siteText');
    const { viewAfterSignIn } = await import('../signIn');
    const { ForgotPasswordPage, ResetPasswordPage } = await import('../PasswordResetPages');
    const onDone = vi.fn(), onAskAgain = vi.fn();
    const view = viewAfterSignIn();
    render(view === 'reset' ? <ResetPasswordPage onDone={onDone} onAskAgain={onAskAgain} /> : <ForgotPasswordPage email="" onBack={vi.fn()} />);
    return { view, onDone, onAskAgain };
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    sent.mockReset();
    reply(200, { status: true });
    vi.stubGlobal('fetch', async (url: string, init: any) => {
        sent(url, JSON.parse(init.body));
        return new Response(JSON.stringify(answer.body), { status: answer.status });
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the link in the email', () => {
    it('opens the new password screen and takes the token off the address', async () => {
        const { view } = await open('/reset-password?token=abc');
        expect(view).toBe('reset');
        expect(window.location.pathname + window.location.search).toBe('/');
    });
    it('leads back to asking when it has expired', async () => {
        expect((await open('/reset-password?error=INVALID_TOKEN')).view).toBe('forgot');
        expect(screen.getByRole('alert').textContent).toMatch(/expired or was already used/);
    });
    it('leaves a token on any other address alone', async () => {
        expect((await open('/?token=abc')).view).toBe('');
        expect(window.location.search).toBe('?token=abc');
    });
});

describe('a new password', () => {
    it('is saved with the token from the link', async () => {
        const { onDone } = await open('/reset-password?token=abc');
        fill('New password', 'tidepools-2');
        fill('Repeat new password', 'tidepools-2');
        fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
        await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
        expect(sent).toHaveBeenCalledWith('/api/auth/reset-password', { token: 'abc', newPassword: 'tidepools-2' });
    });
    it('is not sent when the two do not match', async () => {
        await open('/reset-password?token=abc');
        fill('New password', 'tidepools-2');
        fill('Repeat new password', 'tidepools-3');
        fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
        expect((await screen.findByRole('alert')).textContent).toMatch(/do not match/);
        expect(sent).not.toHaveBeenCalled();
    });
    it('offers a new link when the server says this one is used up', async () => {
        reply(400, { code: 'INVALID_TOKEN', message: 'Invalid token' });
        const { onDone, onAskAgain } = await open('/reset-password?token=abc');
        fill('New password', 'tidepools-2');
        fill('Repeat new password', 'tidepools-2');
        fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
        expect((await screen.findByRole('alert')).textContent).toMatch(/expired or was already used/);
        fireEvent.click(screen.getByRole('button', { name: 'Get a new link' }));
        expect(onAskAgain).toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });
});

describe('asking for a link', () => {
    it('does not reveal whether the address has an account', async () => {
        await open('/');
        fill('Email address', ' a@b.c ');
        fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
        expect((await screen.findByRole('status')).textContent).toContain('If a@b.c has an account');
        expect(sent).toHaveBeenCalledWith('/api/auth/request-password-reset', { email: 'a@b.c', redirectTo: `${window.location.origin}/reset-password` });
    });
    it('says so when the email could not be sent', async () => {
        reply(502, { code: 'UNREACHABLE', message: 'Sign-in is not answering right now. Try again in a minute.' });
        await open('/');
        fill('Email address', 'a@b.c');
        fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
        expect((await screen.findByRole('alert')).textContent).toMatch(/not answering/);
    });
});
