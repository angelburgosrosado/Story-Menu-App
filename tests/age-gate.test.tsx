// @vitest-environment jsdom
/** The question in front of the Studio and on the sign-up page, with stand-in answers from the server */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../siteText';

let me: any;
const sent = vi.fn();
beforeEach(() => {
    vi.resetModules(); sent.mockReset(); sessionStorage.clear(); localStorage.clear(); me = null;
    vi.stubGlobal('fetch', async (url: string, init?: any) => {
        if (init?.body) sent(url, JSON.parse(init.body));
        if (url === '/api/me') return new Response(JSON.stringify(me || {}), { status: me ? 200 : 401 });
        if (url === '/api/user/age') {
            const adult = Number(JSON.parse(init.body).birthDate.slice(0, 4)) < 2000;
            me = { ...me, ageCheck: adult ? 'ok' : 'under18' };
            return new Response(JSON.stringify(adult ? {} : { code: 'under_18', error: 'no' }), { status: adult ? 200 : 403 });
        }
        return new Response('{}');
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const robin = { id: 'u1', email: 'robin@example.com', displayName: 'Robin', tokenBalance: 40, tier: 'Free', ageCheck: 'needed' };
const born = (month: string, day: string, year: string) => {
    for (const [label, value] of [['Month', month], ['Day', day], ['Year', year]]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const openStudio = async () => { const { AgeGate } = await import('../studio/AgeGate'); return render(<AgeGate onNavigate={vi.fn()}><p>The Studio</p></AgeGate>); };

describe('the Studio', () => {
    it('opens straight away for an account that passed', async () => {
        me = { ...robin, ageCheck: 'ok' };
        await openStudio();
        expect(await screen.findByText('The Studio')).toBeTruthy();
    });
    it('asks an account from before once, and opens for an adult', async () => {
        me = robin;
        await openStudio();
        await screen.findByText('When were you born?');
        expect(screen.queryByText('The Studio')).toBeNull();
        born('2', '31', '1990'); press('Continue');
        expect((await screen.findByRole('alert')).textContent).toBe('Check the date of birth.');
        born('4', '3', '1990'); press('Continue');
        expect(await screen.findByText('The Studio')).toBeTruthy();
        expect(sent).toHaveBeenCalledWith('/api/user/age', { birthDate: '1990-04-03' });
    });
    it('stays closed for an account under 18, which can take a copy or be deleted', async () => {
        me = robin;
        await openStudio();
        await screen.findByText('When were you born?');
        born('1', '1', '2015'); press('Continue');
        expect(await screen.findByText('This account is locked')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Download a copy' }).getAttribute('href')).toBe('/api/user/export');
        expect(screen.getByRole('button', { name: 'Delete my account' })).toBeTruthy();
        expect(screen.queryByText('The Studio')).toBeNull();
    });
    it('asks someone without an account too, sends nothing, and does not ask a child twice', async () => {
        await openStudio();
        await screen.findByText('When were you born?');
        born('1', '1', '2015'); press('Continue');
        expect(await screen.findByText('You can’t use Story.Menu yet')).toBeTruthy();
        cleanup();
        await openStudio();
        expect(await screen.findByText('You can’t use Story.Menu yet')).toBeTruthy();
        expect(sent).not.toHaveBeenCalled();
    });
});

describe('the sign-up page', () => {
    const open = async () => { const { SignupPage } = await import('../SignupPage'); render(<SignupPage onSuccess={vi.fn()} onSwitchToLogin={vi.fn()} />); };
    it.each(['Create account', 'Continue with Google'])('sends nothing about someone under 18 (%s)', async button => {
        await open();
        for (const [label, value] of [['Name', 'Kit'], ['Email address', 'kit@example.com'], [/^Password/, 'tidepools-1']] as const) fireEvent.change(screen.getByLabelText(label), { target: { value } });
        born('1', '1', '2015'); press(button);
        expect(await screen.findByText('You can’t sign up yet')).toBeTruthy();
        expect(sent).not.toHaveBeenCalled();
    });
    it('does not go to Google without a date', async () => {
        await open();
        press('Continue with Google');
        expect((await screen.findByRole('alert')).textContent).toBe('Check the date of birth.');
        expect(sent).not.toHaveBeenCalled();
    });
});
