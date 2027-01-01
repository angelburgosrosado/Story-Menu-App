// @vitest-environment jsdom
/** The Studio's menu, start page and story editor, with stand-in answers from the server */
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const me = { id: 'u1', email: 'robin@example.com', displayName: 'Robin', emailVerified: true, role: 'Creator', tier: 'Free', tokenBalance: 40, hasPassword: true, ageCheck: 'ok' };
beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    window.scrollTo = vi.fn() as any;
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('fetch', async (url: string) => url === '/api/me' ? new Response(JSON.stringify(me)) : url.startsWith('/api/stories') ? new Response('[]') : new Response('{}', { status: 404 }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

async function openStudio() {
    const { Studio } = await import('../studio/Studio');
    render(<Studio onNavigate={vi.fn()} />);
    await screen.findByRole('heading', { name: 'What happens?' });
}

describe('the menu', () => {
    it('reaches every page, and closes with Escape or a choice', async () => {
        await openStudio();
        expect(button('New story').getAttribute('aria-current')).toBe('page');
        const more = button(/More/);
        fireEvent.click(more);
        for (const name of ['Sample comic', 'AI services', 'Plans and tokens', 'Account', 'Sign out']) expect(button(name)).toBeTruthy();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
        fireEvent.click(more);
        fireEvent.click(button('Sample comic'));
        expect(more.getAttribute('aria-expanded')).toBe('false');
        expect(await screen.findByRole('button', { name: 'Make your own version' })).toBeTruthy();
        fireEvent.click(button('Styles'));
        expect(await screen.findByRole('heading', { name: 'Styles' })).toBeTruthy();
    });
});

describe('the start page', () => {
    it('waits for a line, and keeps a style picked on the full page in the strip', async () => {
        await openStudio();
        expect(button('Start the story').disabled).toBe(true);
        fireEvent.change(screen.getByRole('textbox', { name: 'What happens?' }), { target: { value: 'A whale comes at night.' } });
        expect(button('Start the story').disabled).toBe(false);
        fireEvent.click(button(/^All \d+ styles$/));
        fireEvent.click(await screen.findByRole('button', { name: 'Pixel art' }));
        fireEvent.click(button('Go on with the new story'));
        const strip = await screen.findByRole('group', { name: 'Picture style' });
        expect(within(strip).getByRole('button', { name: 'Pixel art' }).getAttribute('aria-pressed')).toBe('true');
    });

    it('offers panels for a comic, and hides the finer choices until asked', async () => {
        await openStudio();
        fireEvent.click(button(/^Comic/));
        fireEvent.click(button('12 panels'));
        expect(button('12 panels').getAttribute('aria-pressed')).toBe('true');
        expect(button('Start the comic')).toBeTruthy();
        expect(screen.queryByLabelText('Written in')).toBeNull();
        fireEvent.click(button('Mood and language'));
        expect(screen.getByLabelText('Written in')).toBeTruthy();
    });
});

describe('the story editor', () => {
    it('lists the cover and every picture, and a click opens its settings', async () => {
        const { Session } = await import('../studio/session');
        const { WriteStep } = await import('../studio/WriteStep');
        const { newPanel } = await import('../studio/story');
        const session = Session.create('story');
        const one = newPanel({ action: 'A whale' }), two = newPanel({ action: 'A boat' });
        session.update(s => ({ ...s, panels: [one, two], prose: [{ id: 'a', kind: 'text', text: 'Hi' }, { id: 'b', kind: 'picture', text: '', panel: one.id }, { id: 'c', kind: 'picture', text: '', panel: two.id }] }));
        const bar = document.body.appendChild(document.createElement('div'));
        render(<WriteStep session={session} view={session.getView()} account={null} providers={null} go={vi.fn()} signIn={vi.fn()} bar={bar} />);
        const strip = within(screen.getByRole('navigation', { name: 'Pictures' }));
        expect(strip.getAllByRole('button').map(b => b.textContent)).toEqual(['PlannedCover', 'PlannedPicture 1', 'PlannedPicture 2']);
        expect(within(bar).getByRole('button', { name: /^Draw all 3 pictures, \d+ tokens$/ })).toBeTruthy();
        fireEvent.click(strip.getByRole('button', { name: /Picture 2/ }));
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Picture 2' })).toBeTruthy());
        expect((screen.getByLabelText(/What the picture shows/) as HTMLTextAreaElement).value).toBe('A boat');
        bar.remove();
    });
});

describe('who a story is made for', () => {
    it('no longer offers children, and keeps the choice in a story that already has it', async () => {
        const { Session } = await import('../studio/session');
        const { StoryOptions } = await import('../studio/Options');
        const choices = (readers: string) => {
            const session = Session.create('story');
            session.update(s => ({ ...s, readers }));
            render(<StoryOptions session={session} view={session.getView()} />);
            const list = screen.getByLabelText('Made for') as HTMLSelectElement;
            const seen = [list.value, ...Array.from(list.options).map(o => o.text)];
            cleanup();
            return seen;
        };
        expect(choices('')).toEqual(['', 'Everyone', 'Teenagers', 'Grown-ups']);
        expect(choices('Young children')).toEqual(['Young children', 'Everyone', 'Young children', 'Teenagers', 'Grown-ups']);
    });
});
