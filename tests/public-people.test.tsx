// @vitest-environment jsdom
/** The library of public people: the list itself, finding someone, putting them in a story, and telling readers it is fiction */
import 'fake-indexeddb/auto';
import { existsSync } from 'fs';
import React, { useSyncExternalStore } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findPeople, GROUPS, LIBRARY, PEOPLE, peopleNamedIn, personById, personNamed, portraitOf } from '../publicPeople';
import { PublicPeople } from '../studio/PublicPeople';
import { RealPeople } from '../studio/RealPeople';
import { suggestCast } from '../studio/make';
import { Session } from '../studio/session';
import * as S from '../studio/story';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const lincoln = personById('abraham-lincoln')!;
const withLincoln = (format?: 'story') => S.addPerson({ ...S.newStory(format), title: 'T' }, lincoln, 'portrait');

describe('the list', () => {
    it('has everything each person needs', () => {
        expect(new Set(PEOPLE.map(p => p.id)).size).toBe(PEOPLE.length);
        for (const p of PEOPLE) {
            expect([p.id, /^[a-z0-9-]+$/.test(p.id), !!p.role, p.look.length > 60 && p.look.length <= 600, GROUPS.includes(p.group), (p.group === 'Today') === !p.years]).toEqual([p.id, true, true, true, true, true]);
            expect([p.id, existsSync(`public${portraitOf(p.id)}`)]).toEqual([p.id, LIBRARY.includes(p)]);
        }
    });
    it('finds people by part of a name, without accents, and by what they did', () => {
        expect(findPeople('peron').map(p => p.id)).toEqual(['eva-peron']);
        expect(findPeople('mexico').map(p => p.id)).toEqual(['benito-juarez', 'claudia-sheinbaum']);
        expect(findPeople('', 'Today').every(p => p.group === 'Today')).toBe(true);
    });
    it('knows who is meant, and who is only a namesake', () => {
        expect(peopleNamedIn('A letter to simon bolivar, and JFK’s answer.').map(p => p.id)).toEqual(['simon-bolivar', 'john-f-kennedy']);
        expect(peopleNamedIn('Queen Elizabeth II smiled').map(p => p.id)).toEqual(['elizabeth-ii']);
        expect(personNamed('Cleopatra')).toBeUndefined(); // may be a cat
        expect(personNamed('Lincoln')).toBeUndefined();
    });
});

describe('in a story', () => {
    it('has them once, with the portrait as the drawing, and redraws them only for another style', () => {
        const story = withLincoln('story'), [member] = story.cast;
        expect(member).toMatchObject({ name: 'Abraham Lincoln', figure: 'abraham-lincoln', sheet: 'portrait', fromPhoto: false });
        expect(S.addPerson(story, lincoln, 'again')).toBe(story);
        expect([S.needsDrawing(story, member), S.needsDrawing({ ...story, artStyle: 'Pixel art' }, member)]).toEqual([false, true]);
        expect(S.collectCharacters([S.castSource(story, 1)])).toEqual([]);
    });
    it('always tells readers that it is fiction, in short stories and comics', () => {
        expect(S.publicStory(withLincoln('story')).prose!.realPeople).toBe(true);
        expect(S.publicStory(withLincoln()).realPeople).toBe(true);
        expect(S.publicStory({ ...S.newStory(), cast: [S.newMember({ name: 'Joe Biden' })] }).realPeople).toBe(true);
        expect('realPeople' in S.publicStory(S.newStory())).toBe(false);
        render(<RealPeople session={{} as any} view={{ story: withLincoln() } as any} />);
        const box = screen.getByRole('checkbox') as HTMLInputElement;
        expect([box.checked, box.disabled]).toEqual([true, true]);
    });
    it('gives somebody the writer suggested the portrait from the library', async () => {
        vi.stubGlobal('fetch', async (url: string) => url.startsWith('/studio/people/') ? new Response(new Blob(['x'], { type: 'image/webp' }), { headers: { 'content-type': 'image/webp' } })
            : new Response(JSON.stringify({ people: [{ name: 'Abraham Lincoln', description: 'A man', under18: false }, { name: 'Ann', description: 'A clerk', under18: false }], places: [{ name: 'Hall', description: 'Big', landmarks: [] }] })));
        const session = Session.create('story');
        session.update(s => ({ ...s, premise: 'Abraham Lincoln loses his hat' }));
        await suggestCast(session);
        expect(session.story.cast.map(c => [c.name, c.figure, !!c.sheet])).toEqual([['Abraham Lincoln', 'abraham-lincoln', true], ['Ann', undefined, false]]);
    });
    it('is picked with a click, and a portrait that does not load says so', async () => {
        const session = Session.create('story');
        const Shown = () => <PublicPeople session={session} view={useSyncExternalStore(session.subscribe, session.getView)} everyone />;
        render(<Shown />);
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lincoln' } });
        vi.stubGlobal('fetch', async () => new Response('no', { status: 404 }));
        fireEvent.click(screen.getByRole('button', { name: /^Add Abraham Lincoln/ }));
        expect(await screen.findByText(/portrait of Abraham Lincoln didn’t load/)).toBeTruthy();
        vi.stubGlobal('fetch', async () => new Response(new Blob(['x']), { headers: { 'content-type': 'image/webp' } }));
        fireEvent.click(screen.getByRole('button', { name: /^Add Abraham Lincoln/ }));
        await waitFor(() => expect((screen.getByRole('button', { name: 'Abraham Lincoln is in the story' }) as HTMLButtonElement).disabled).toBe(true));
    });
});
