// @vitest-environment jsdom
/** The library of public people: the list itself, finding someone, putting them in a story, and telling readers it is fiction */
import 'fake-indexeddb/auto';
import { existsSync } from 'fs';
import React, { useSyncExternalStore } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SATIRE_LOOK, SATIRE_STYLE, editorialPortraitOf, findPeople, GROUPS, isCartoonOnly, PEOPLE, peopleNamedIn, personById, personNamed, portraitOf } from '../publicPeople';
import { PublicPeople } from '../studio/PublicPeople';
import { RealPeople } from '../studio/RealPeople';
import { castPerson, drawPanel, suggestCast } from '../studio/make';
import { StoryOptions } from '../studio/Options';
import { labelBox } from '../studio/paint';
import { picturePrice } from '../studio/price';
import { Session } from '../studio/session';
import * as S from '../studio/story';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const google = { text: [], speech: [], image: [{ id: 'bfl', configured: true, default: true }, { id: 'google', configured: true }] } as any;
const lincoln = personById('abraham-lincoln')!;
const withLincoln = (format?: 'story') => S.addPerson({ ...S.newStory(format), title: 'T' }, lincoln, 'portrait');

describe('the list', () => {
    it('has everything each person needs', () => {
        expect(new Set(PEOPLE.map(p => p.id)).size).toBe(PEOPLE.length);
        for (const p of PEOPLE) {
            expect([p.id, /^[a-z0-9-]+$/.test(p.id), !!p.role, p.look.length > 60 && p.look.length <= 600, GROUPS.includes(p.group), (p.group === 'Today') === !p.years]).toEqual([p.id, true, true, true, true, true]);
            expect([p.id, existsSync(`public${portraitOf(p.id)}`), existsSync(`public${editorialPortraitOf(p.id)}`)]).toEqual([p.id, true, !isCartoonOnly(p.id)]);
        }
    });
    it('finds people by part of a name, without accents, and by what they did', () => {
        expect(findPeople('peron').map(p => p.id)).toEqual(['eva-peron']);
        expect(findPeople('mexico').map(p => p.id)).toEqual(['benito-juarez']);
        expect(findPeople('', 'Today').every(p => p.group === 'Today')).toBe(true);
    });
    it('offers the people who are only drawn as cartoons where Google can draw them, and nowhere else', () => {
        expect(findPeople('obama')).toEqual([]);
        expect(findPeople('obama', undefined, true).map(p => p.id)).toEqual(['barack-obama']);
        expect(findPeople('', undefined, true)).toHaveLength(PEOPLE.length);
    });
    it('knows who is meant, and who is only a namesake', () => {
        expect(peopleNamedIn('A letter to simon bolivar, and JFK’s answer.').map(p => p.id)).toEqual(['simon-bolivar', 'john-f-kennedy']);
        expect(peopleNamedIn('Queen Elizabeth II smiled').map(p => p.id)).toEqual(['elizabeth-ii']);
        expect(peopleNamedIn('Indira Gandhi met Erdogan').map(p => p.id)).toEqual(['indira-gandhi', 'recep-tayyip-erdogan']);
        expect(peopleNamedIn('Gandhi wrote to Indira Gandhi').map(p => p.id).sort()).toEqual(['indira-gandhi', 'mahatma-gandhi']);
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
    it('starts from the portrait that suits the story, so nobody is redrawn without need', async () => {
        const asked: string[] = [];
        vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return new Response(new Blob(['x']), { headers: { 'content-type': 'image/webp' } }); });
        const [plain, satire] = [Session.create('story'), Session.create('story')];
        await castPerson(plain, lincoln);
        await castPerson(satire, personById('joe-biden')!);
        await castPerson(satire, lincoln);
        expect(asked).toEqual(['/studio/people/editorial/abraham-lincoln.webp', '/studio/people/joe-biden.webp', '/studio/people/abraham-lincoln.webp']);
        for (const { story } of [plain, satire]) expect(story.cast.map(c => S.needsDrawing(story, c))).toEqual(story.cast.map(() => false));
    });
    it('puts the satire label back where a picture is cropped', () => {
        const cast = (id: string) => S.publicStory(S.addPerson(S.newStory('story'), personById(id)!, 'file'));
        expect([cast('emmanuel-macron').satire, cast('abraham-lincoln').satire]).toEqual([true, undefined]);
        // The label is still in the picture when nothing is cut off its foot
        expect(labelBox('foot', 400, 600, 0)).toBeNull();
        expect(labelBox(undefined, 400, 500, 100)).toBeNull();
        const foot = labelBox('foot', 400, 500, 100)!, top = labelBox('top', 400, 500, 0)!;
        expect([foot.x, foot.w, foot.y + foot.h, top.y]).toEqual([116, 168, 490, 10]);
    });
    it('draws the whole story as a satire cartoon while someone is in it who is only drawn that way', () => {
        const before = withLincoln('story'), story = S.addPerson(before, personById('joe-biden')!, 'cartoon'), [abe, joe] = story.cast;
        expect([S.styleOf(story), S.artDirection(story)]).toEqual([SATIRE_STYLE, SATIRE_LOOK]);
        expect([S.needsDrawing(story, abe), S.needsDrawing(story, joe)]).toEqual([true, false]);
        expect([picturePrice(google, story), picturePrice(google, before)]).toEqual([10, 5]);
        expect(S.styleOf(S.removeMember(story, joe.id))).toBe('Modern editorial');
        expect(S.castSource(story, 1).artStyle).toBe(SATIRE_STYLE);
    });
    it('shows them, says so, and has Google draw them', async () => {
        const session = Session.create('story');
        const Shown = () => { const view = useSyncExternalStore(session.subscribe, session.getView);
            return <><PublicPeople session={session} view={view} providers={google} everyone /><StoryOptions session={session} view={view} withStyle /></>; };
        const sent: any[] = [];
        vi.stubGlobal('fetch', async (url: string, init?: any) => { if (init?.body) sent.push(JSON.parse(init.body)); return url.startsWith('/studio/people/') ? new Response(new Blob(['x']), { headers: { 'content-type': 'image/webp' } }) : new Response('{"error":"no"}', { status: 422 }); });
        render(<Shown />);
        fireEvent.click(screen.getByRole('button', { name: 'Add Joe Biden, 46th US president, as a satire cartoon' }));
        await waitFor(() => expect(session.story.cast[0]?.figure).toBe('joe-biden'));
        const style = screen.getByLabelText('Picture style') as HTMLSelectElement;
        expect([style.value, style.disabled]).toEqual([SATIRE_STYLE, true]);
        // jsdom can't shrink a picture, so this drawing is made without the portrait
        session.update(s => ({ ...s, cast: s.cast.map(c => ({ ...c, sheet: null })), panels: [S.newPanel({ id: 'p', action: 'He eats ice cream', characters: [{ id: s.cast[0].id, side: 'left' }] })] }));
        await drawPanel(session, 'p', google);
        expect(sent.find(b => b.figures)).toMatchObject({ provider: 'google', artStyle: SATIRE_LOOK, figures: ['joe-biden'] });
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
        const Shown = () => <PublicPeople session={session} view={useSyncExternalStore(session.subscribe, session.getView)} providers={null} everyone />;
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
