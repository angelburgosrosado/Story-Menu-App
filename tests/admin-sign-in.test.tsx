// @vitest-environment jsdom
/** Getting into /admin: with Google, with an account's own password, with the admin password, and with a reset link */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

let answers: Record<string, [number, unknown]>;
const sent = vi.fn();
const onAdminPassword = vi.fn();

async function open(signedInAs = '') {
    vi.resetModules();
    const { AdminSignIn } = await import('../components/admin/AdminSignIn');
    render(<AdminSignIn signedInAs={signedInAs} onAdminPassword={onAdminPassword} />);
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
    sent.mockReset();
    onAdminPassword.mockReset();
    window.history.replaceState(null, '', '/admin');
    answers = { '/api/admin/login': [401, { error: 'Invalid credentials' }] };
    vi.stubGlobal('fetch', async (url: string, init?: any) => {
        sent(url, init?.body && JSON.parse(init.body));
        const [status, body] = answers[url] || [404, {}];
        return new Response(JSON.stringify(body), { status });
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the admin sign-in page', () => {
    it('asks Google to come back to /admin', async () => {
        await open();
        press('Continue with Google');
        const back = `${window.location.origin}/admin`;
        await vi.waitFor(() => expect(sent).toHaveBeenCalledWith('/api/auth/sign-in/social', { provider: 'google', callbackURL: back, errorCallbackURL: back }));
    });
    it('emails a reset link to the address typed', async () => {
        answers['/api/auth/request-password-reset'] = [200, { status: true }];
        await open();
        press('Forgot password?');
        expect((await screen.findByRole('alert')).textContent).toMatch(/Type your email address first/);
        fill('Email address', 'admin@example.com');
        press('Forgot password?');
        expect((await screen.findByRole('status')).textContent).toMatch(/If admin@example.com has an account/);
        expect(sent).toHaveBeenCalledWith('/api/auth/request-password-reset', { email: 'admin@example.com', redirectTo: `${window.location.origin}/reset-password` });
    });
    it('takes the admin password', async () => {
        answers['/api/admin/login'] = [200, { token: 'key', username: 'admin@example.com' }];
        await open();
        fill('Email address', 'admin@example.com');
        fill('Password', 'the-admin-password');
        press('Sign in');
        await vi.waitFor(() => expect(onAdminPassword).toHaveBeenCalledWith('admin@example.com'));
        expect(sent).toHaveBeenCalledTimes(1);
    });
    it('takes the password of an account, and explains a wrong one', async () => {
        answers['/api/auth/sign-in/email'] = [401, { code: 'INVALID_EMAIL_OR_PASSWORD' }];
        await open();
        fill('Email address', 'admin@example.com');
        fill('Password', 'tidepools-1');
        press('Sign in');
        expect((await screen.findByRole('alert')).textContent).toMatch(/do not match an account.*Continue with Google/);
        answers['/api/auth/sign-in/email'] = [200, { user: {} }];
        answers['/api/me'] = [200, { email: 'admin@example.com', role: 'Admin' }];
        press('Sign in');
        await vi.waitFor(() => expect(sent).toHaveBeenCalledWith('/api/me', undefined));
        expect(screen.queryByRole('alert')).toBeNull();
        expect(onAdminPassword).not.toHaveBeenCalled();
    });
    it('says when the account that is signed in is not an admin', async () => {
        await open('reader@example.com');
        expect(screen.getByText(/signed in as reader@example.com, which is not an admin/)).toBeTruthy();
    });
});
