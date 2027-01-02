// @vitest-environment jsdom
/** The admin Prompt sandbox page, with stand-in answers from the server */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SandboxView } from '../components/admin/SandboxView';

const PHOTO = 'data:image/jpeg;base64,/9j/SEVSTw==';
vi.mock('../studio/pictures', async (original) => ({ ...(await original<any>()), readPhoto: async (f: File) => f, shrink: async (b: Blob) => b, toDataUrl: async () => PHOTO }));

const image = [['bfl', 'FLUX', 0.024], ['openai', 'OpenAI', 0.06], ['google', 'Google', 0.047]].map(([id, name, cost], i) => ({ id, name, cost, model: `${id}-model`, default: !i, childPhotos: id === 'openai' }));
let sent: { path: string; body: any }[];
beforeEach(() => {
    sent = [];
    vi.stubGlobal('fetch', async (url: string, init: any = {}) => {
        const path = url.split('/').pop()!, body = init.body && JSON.parse(init.body);
        sent.push({ path, body });
        if (path === 'sandbox-services') return new Response(JSON.stringify({ image, text: [{ id: 'openai', name: 'OpenAI', model: 'm', default: true, childPhotos: false }] }));
        if (path === 'sandbox-words') return new Response(JSON.stringify({ instructions: 'The Studio’s words', added: 'Rules that stay', pictures: [] }));
        if (path === 'sandbox-draw' && body.provider === 'google') return new Response(JSON.stringify({ error: 'Google is busy' }), { status: 502 });
        return new Response(JSON.stringify({ imageUrl: PHOTO, model: `${body.provider}-model`, seconds: 8, cost: 0.06, tokens: 12 }));
    });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const draws = () => sent.filter(s => s.path === 'sandbox-draw').map(s => s.body);

async function open() {
    render(<SandboxView />);
    await screen.findByRole('heading', { name: '3. Draw and compare' });
}
const addPhoto = async () => {
    fireEvent.change(screen.getAllByLabelText('Close-up photo, if you like')[0], { target: { files: [new File(['x'], 'nora.jpg', { type: 'image/jpeg' })] } });
    return screen.findByRole('group', { name: 'Is anyone in this photo under 18?' });
};

describe('the prompt sandbox page', () => {
    it('offers today’s three formats, and neither Mint nor Leonardo', async () => {
        await open();
        expect(within(screen.getByRole('combobox', { name: 'Format' })).getAllByRole('option').map(o => o.textContent)).toEqual(['Short story', 'Picture book', 'Comic']);
        fireEvent.change(screen.getByRole('combobox', { name: 'Format' }), { target: { value: 'comic' } });
        expect(button('Write the comic')).toBeTruthy();
        expect(document.body.textContent).not.toMatch(/mint|leonardo/i);
    });
    it('draws the same picture with every service, side by side with costs, and one failure leaves the others', async () => {
        await open();
        fireEvent.click(button(/^Draw with 3 services, about \$0\.13/));
        expect(await screen.findByAltText('Drawn by FLUX')).toBeTruthy();
        expect(screen.getByAltText('Drawn by OpenAI')).toBeTruthy();
        expect(await screen.findByText('Google is busy')).toBeTruthy();
        expect(screen.getByText('openai-model, 8 seconds. Cost us about $0.06, or 12 tokens.')).toBeTruthy();
        const bodies = draws().map(({ provider, ...rest }) => rest);
        expect(bodies).toHaveLength(3);
        expect(bodies[1]).toEqual(bodies[0]);
    });
    it('will not draw until it knows if anyone in the photo is under 18, and then leaves the photo out where it may not go', async () => {
        await open();
        const question = await addPhoto();
        fireEvent.click(button(/^Draw with 3/));
        expect((await screen.findByRole('alert')).textContent).toBe('Say whether anyone in the photo of Nora is under 18.');
        expect(draws()).toHaveLength(0);
        fireEvent.click(within(question).getByRole('radio', { name: 'Yes' }));
        await waitFor(() => expect(button(/^Draw with 3/).disabled).toBe(false));
        fireEvent.click(button(/^Draw with 3/));
        await waitFor(() => expect(draws()).toHaveLength(3));
        for (const { provider, references, containsMinors } of draws()) expect([references.length, containsMinors]).toEqual(provider === 'openai' ? [1, true] : [0, false]);
        expect(await screen.findAllByText(/was left out/)).toHaveLength(2);
    });
    it('shows the words that are sent, and uses changed ones for this test until told not to', async () => {
        await open();
        fireEvent.click(button('Show and change the drawing instructions'));
        const words = await screen.findByRole('textbox', { name: 'Instructions for this test' }) as HTMLTextAreaElement;
        expect(words.value).toBe('The Studio’s words');
        expect(screen.getByText('Rules that stay')).toBeTruthy();
        fireEvent.change(words, { target: { value: 'My words' } });
        fireEvent.click(button(/^Draw with 3/));
        await waitFor(() => expect(draws().map(d => d.instructions)).toEqual(['My words', 'My words', 'My words']));
        expect(await screen.findByText('With your instructions')).toBeTruthy();
        fireEvent.click(button('Go back to the Studio’s instructions'));
        expect(words.value).toBe('The Studio’s words');
    });
});
