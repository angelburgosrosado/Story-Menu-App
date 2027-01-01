// @vitest-environment jsdom
/** Typing in the emailed code after signing up, with the sign-in module and stand-in answers from the server */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../siteText';
import { SignupPage } from '../SignupPage';

const SEND = '/api/auth/email-otp/send-verification-otp', CHECK = '/api/auth/email-otp/verify-email';
let waiting: boolean, answers: Record<string, { status: number; body: unknown }>;
const sent = vi.fn();
beforeEach(() => {
    sessionStorage.clear(); sent.mockReset(); answers = {}; waiting = true;
    vi.stubGlobal('fetch', async (url: string, init?: any) => {
        if (init?.body) sent(url, JSON.parse(init.body));
        const answer = url === '/api/me' ? { status: 200, body: { id: 'u1', email: 'robin@example.com', displayName: 'Robin', freeTokensWaiting: waiting, ageCheck: 'ok', tokenBalance: 0 } } : answers[url] || { status: 200, body: {} };
        return new Response(JSON.stringify(answer.body), { status: answer.status });
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const signUp = () => {
    const onSuccess = vi.fn();
    render(<SignupPage onSuccess={onSuccess} onSwitchToLogin={vi.fn()} />);
    fill('Month', '4'); fill('Day', '23'); fill('Year', '1990'); fill('Name', 'Robin'); fill('Email address', 'robin@example.com'); fill(/^Password/, 'tidepools-1');
    press('Create account');
    return onSuccess;
};

describe('after signing up', () => {
    it('sends one code, and opens the Studio once it is right', async () => {
        const onSuccess = signUp();
        expect(await screen.findByText(/We sent a code to robin@example.com/)).toBeTruthy();
        expect(screen.getByText(/to get your 100 free tokens/)).toBeTruthy();
        expect(sent.mock.calls.filter(([url]) => url === SEND)).toHaveLength(1);
        answers[CHECK] = { status: 400, body: { code: 'INVALID_OTP', message: 'Invalid OTP' } };
        fill('Code from the email', '111111');
        press('Confirm email');
        expect((await screen.findByRole('alert')).textContent).toContain('That code is not right');
        expect(onSuccess).not.toHaveBeenCalled();
        delete answers[CHECK];
        fill('Code from the email', '123456');
        press('Confirm email');
        await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
        expect(sent).toHaveBeenLastCalledWith(CHECK, { otp: '123456' });
    });
    it('can be left for later, also when no code could be sent', async () => {
        answers[SEND] = { status: 429, body: { code: 'NO_CODES_LEFT', message: 'We can’t send more codes today.' } };
        const onSuccess = signUp();
        expect((await screen.findByRole('alert')).textContent).toContain('more codes today');
        press('Do this later');
        expect(onSuccess).toHaveBeenCalledOnce();
    });
    it('goes straight on when there is nothing to confirm', async () => {
        waiting = false;
        const onSuccess = signUp();
        await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
        expect(sent.mock.calls.some(([url]) => url === SEND)).toBe(false);
    });
});
