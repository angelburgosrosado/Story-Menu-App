// @vitest-environment jsdom
/** The privacy and terms pages: their addresses, who they name, and the numbers they quote */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
vi.mock('heic2any', () => ({ default: vi.fn() }));
import '../siteText';
import { FREE_TOKENS } from '../checkoutPrices';
import { COOKIE_PREFIX } from '../auth/session';
import { MainLayout } from '../MainLayout';
import { SignupPage } from '../SignupPage';

/** Opens an address and waits for its page, which is downloaded when it is opened */
const open = async (address: string) => {
    window.history.replaceState(null, '', address);
    window.scrollTo = vi.fn() as any;
    const page = render(<HelmetProvider><MainLayout {...({ StudioComponent: null } as any)} /></HelmetProvider>);
    await screen.findByRole('heading', { level: 1 }, { timeout: 10000 });
    return page;
};
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });

describe('the legal pages', () => {
    it.each([['/privacy', 'Privacy Policy'], ['/terms/', 'Terms of Service'], ['/cookies', 'Cookie Policy'], ['/dmca', 'Copyright and DMCA Policy']])('%s opens the page and names who runs the site', async (address, title) => {
        const { container } = await open(address);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
        expect(container.textContent).toContain('AB Global Consulting LLC, doing business as Story.Menu');
        expect(container.querySelector('a[href="mailto:admin@story.menu"]')).toBeTruthy();
        expect(container.textContent).not.toMatch(/placeholder/i);
    });
    it('quotes the free tokens a new account really gets', async () => {
        expect((await open('/terms')).container.textContent).toContain(`New accounts get ${FREE_TOKENS} free tokens`);
    });
    it('describe the app as it is now, under Florida law', async () => {
        const privacy = (await open('/privacy')).container.textContent;
        cleanup();
        const terms = (await open('/terms')).container.textContent;
        for (const text of [privacy, terms]) {
            expect(text).toContain('choose “Delete my account”');
            expect(text).not.toMatch(/earlier Studio|SendPut|Tailwind/);
        }
        expect(terms).toContain('laws of the State of Florida');
    });
    it('say that it is for people aged 18 and over, everywhere', async () => {
        const read = [];
        for (const page of ['/privacy', '/terms', '/cookies']) { read.push((await open(page)).container.textContent); cleanup(); }
        expect(read[0]).toContain('Story.Menu is for people aged 18 and over');
        expect(read[1]).toContain('You must be at least 18 to use Story.Menu');
        for (const text of read) expect(text).not.toMatch(/\b13 (and|to|or)|under 13|parent or guardian’s permission/);
    });
    it('agree with each other that cookies are only for signing in', async () => {
        const { container } = await open('/cookies');
        expect(container.textContent).toContain('We use cookies only to sign you in and keep you signed in');
        expect(container.textContent).toContain(`${COOKIE_PREFIX}.session_token`);
        expect(container.textContent).not.toMatch(/may also use analytics/);
        cleanup();
        expect((await open('/privacy')).container.textContent).toContain('one kind of cookie, to keep you signed in');
    });
    it('list what a copyright notice and a counter-notice need', async () => {
        const { container } = await open('/dmca');
        expect([...container.querySelectorAll('ol')].map(list => list.children.length)).toEqual([6, 5]);
        expect(container.textContent).toContain('not less than 10 and not more than 14 business days');
        expect(container.textContent).toContain('PO Box 1500, Palm Coast, FL 32137');
        expect(container.querySelector('a[href="tel:+18888873585"]')).toBeTruthy();
    });
    it('get their address from the footer, and give it up on the way home', async () => {
        await open('/');
        fireEvent.click(screen.getByRole('button', { name: 'Privacy' }));
        expect(window.location.pathname).toBe('/privacy');
        expect((await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' }))).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Story.Menu' }));
        expect(window.location.pathname).toBe('/');
    });
    it('are linked where an account is made', async () => {
        const { container } = render(<SignupPage onSuccess={vi.fn()} onSwitchToLogin={vi.fn()} />);
        expect(container.querySelector('a[href="/terms"]')).toBeTruthy();
        expect(container.querySelector('a[href="/privacy"]')).toBeTruthy();
    });
});
