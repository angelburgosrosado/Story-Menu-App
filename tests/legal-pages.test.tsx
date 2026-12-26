// @vitest-environment jsdom
/** The privacy and terms pages: their addresses, who they name, and the numbers they quote */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
vi.mock('heic2any', () => ({ default: vi.fn() }));
import '../i18n';
import { FREE_TOKENS } from '../checkoutPrices';
import { MainLayout } from '../MainLayout';
import { SignupPage } from '../SignupPage';

const open = (address: string) => {
    window.history.replaceState(null, '', address);
    window.scrollTo = vi.fn() as any;
    return render(<HelmetProvider><MainLayout {...({ StudioComponent: null } as any)} /></HelmetProvider>);
};
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });

describe('the legal pages', () => {
    it.each([['/privacy', 'Privacy Policy'], ['/terms/', 'Terms of Service']])('%s opens the page and names who runs the site', (address, title) => {
        const { container } = open(address);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
        expect(container.textContent).toContain('AB Global Consulting, doing business as Story.Menu');
        expect(container.querySelector('a[href="mailto:admin@story.menu"]')).toBeTruthy();
        expect(container.textContent).not.toMatch(/placeholder/i);
    });
    it('quotes the free tokens a new account really gets', () => {
        expect(open('/terms').container.textContent).toContain(`New accounts get ${FREE_TOKENS} free tokens`);
    });
    it('describe the app as it is now, under Florida law', () => {
        const privacy = open('/privacy').container.textContent;
        cleanup();
        const terms = open('/terms').container.textContent;
        for (const text of [privacy, terms]) {
            expect(text).toContain('choose “Delete my account”');
            expect(text).not.toMatch(/earlier Studio|SendPut/);
        }
        expect(terms).toContain('laws of the State of Florida');
    });
    it('get their address from the footer, and give it up on the way home', () => {
        open('/');
        fireEvent.click(screen.getByRole('button', { name: 'Privacy' }));
        expect(window.location.pathname).toBe('/privacy');
        fireEvent.click(screen.getByRole('button', { name: 'Story.Menu' }));
        expect(window.location.pathname).toBe('/');
    });
    it('are linked where an account is made', () => {
        const { container } = render(<SignupPage onSuccess={vi.fn()} onSwitchToLogin={vi.fn()} />);
        expect(container.querySelector('a[href="/terms"]')).toBeTruthy();
        expect(container.querySelector('a[href="/privacy"]')).toBeTruthy();
    });
});
