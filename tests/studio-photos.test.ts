import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ai = vi.hoisted(() => ({ read: [] as any[], drawn: [] as any[], heads: [] as any[], reading: { people: [], places: [], photos: [] } as any }));
vi.mock('../studio/api', async original => ({
    ...await original<typeof import('../studio/api')>(),
    readPhotos: async (body: any) => { ai.read.push(body); return ai.reading; },
    drawPicture: async (body: any) => { ai.drawn.push(body); return 'data:image/png;base64,ZHJhd24='; },
    findHeads: async (body: any) => { ai.heads.push(body); return { heads: [] }; },
}));
// Pictures are plain text here, so a request shows which files went into it
vi.mock('../studio/pictures', () => ({
    toDataUrl: (b: Blob) => b.text(), shrink: async (b: Blob) => b, sizeOf: async () => ({ width: 4, height: 3 }),
    cutOut: async (b: Blob) => new Blob([`face of ${await b.text()}`]), fromDataUrl: () => new Blob(['drawing']), toWav: () => new Blob([]),
}));

import { drawPanel, drawSheet, findCast } from '../studio/make';
import { closeAll, Session, setUser } from '../studio/session';
import * as S from '../studio/story';
import type { CastMember, Photo, Story } from '../studio/types';

const service = (allowed: boolean) => { const one = [{ id: 'x', name: 'X', configured: true, minorsPhotos: { allowed } }]; return { text: one, image: one, speech: [] } as any; };
const NONE = service(false);
const area = { x: 0, y: 0, w: 0.2, h: 0.2 };
const photo = (id: string, over: Partial<Photo> = {}): Photo => ({ id, label: id, on: true, ...over });
const person = (id: string, photos: string[], over: Partial<CastMember> = {}) =>
    S.newMember({ id, name: id, description: `${id} in words`, photos, seen: photos.map(p => ({ photo: p, head: area, body: { ...area, h: 0.6 } })), ...over });
const open = async (over: Partial<Story>) => {
    const session = Session.create();
    for (const p of over.photos || []) await session.addFile(new Blob([p.id]), p.id);
    session.update(s => ({ ...s, ...over }));
    return session;
};
const sentIn = (requests: any[]) => JSON.stringify(requests);
const member = (s: Session, id: string) => s.story.cast.find(c => c.id === id)!;

beforeEach(() => { closeAll(); setUser(null); Object.assign(ai, { read: [], drawn: [], heads: [], reading: { people: [], places: [], photos: [] } }); });

describe('which photos may be sent', () => {
    it('sends nothing after a yes until a photo is said to have only adults in it', () => {
        const s: Story = { ...S.newStory(), minors: true, photos: [photo('a'), photo('b', { adults: true })] };
        expect(S.maySend(s, 'a')).toBe(false);
        expect(S.maySend(s, 'b')).toBe(true);
        expect(S.maySend(s, 'gone')).toBe(false);
        expect(S.maySend({ ...s, minors: null }, 'a')).toBe(false);
    });
    it('holds a photo with a child in it whatever was said about it', () => {
        const s: Story = { ...S.newStory(), minors: false, photos: [photo('a', { adults: true })], cast: [person('mum', ['a']), person('kid', ['a'], { under18: true })] };
        expect(S.maySend(s, 'a')).toBe(false);
    });
    it('asks again about photos added after a no, and keeps what is known about the others', () => {
        const s = S.addPhoto({ ...S.newStory(), minors: false, photos: [photo('a')] }, photo('b'));
        expect(S.needsAnswer(s)).toBe(true);
        const yes = S.answerMinors(s, true);
        expect([S.maySend(yes, 'a'), S.maySend(yes, 'b')]).toEqual([true, false]);
        expect(S.maySend(S.answerMinors(s, false), 'b')).toBe(true);
    });
    it('forgets the ticks when a no becomes a yes', () => {
        const s = S.answerMinors({ ...S.newStory(), minors: false, photos: [photo('a', { adults: true })] }, true);
        expect(S.maySend(s, 'a')).toBe(false);
    });
    it('holds only the photos a child is in when someone is marked as a child', () => {
        const s: Story = { ...S.newStory(), minors: false, photos: [photo('a'), photo('b')], cast: [person('mum', ['a']), person('kid', ['b']), S.newMember({ id: 'words' })] };
        const marked = S.markChild(s, 'kid', true);
        expect([S.maySend(marked, 'a'), S.maySend(marked, 'b')]).toEqual([true, false]);
        // Taking the mark off is not the same as saying everyone in the photo is an adult
        expect(S.maySend(S.markChild(marked, 'kid', false), 'b')).toBe(false);
        expect(S.maySend(S.markChild(s, 'words', true), 'b')).toBe(true);
    });
    it('is not loosened by an answer given on another device', () => {
        const here: Story = { ...S.newStory(), minors: true, photos: [photo('a')] };
        expect(S.maySend(S.withDeviceParts({ ...here, minors: false, photos: [] }, here), 'a')).toBe(false);
        const unanswered: Story = { ...here, minors: null };
        const merged = S.withDeviceParts({ ...here, minors: false, photos: [] }, unanswered);
        expect([S.maySend(merged, 'a'), S.needsAnswer(merged)]).toEqual([false, true]);
    });
});

describe('reading photos', () => {
    it('leaves out the ones with a child and still reads the others', async () => {
        const session = await open({ minors: true, photos: [photo('kid-photo'), photo('adult-photo', { adults: true })] });
        ai.reading = { people: [{ description: 'tall', photos: [1], seen: [{ photo: 1, head: area, body: area }] }], places: [], photos: [{ summary: 'A man' }] };
        await findCast(session, NONE);
        expect(ai.read).toMatchObject([{ photos: ['adult-photo'], containsMinors: false }]);
        expect(session.story.cast[0].photos).toEqual(['adult-photo']);
        expect(session.story.photos.map(p => p.label)).toEqual(['kid-photo', 'A man']);
    });
    it('sends nothing when every photo has a child in it', async () => {
        const session = await open({ minors: true, photos: [photo('kid-photo')] });
        expect(await findCast(session, NONE)).toBe(false);
        expect(ai.read).toEqual([]);
    });
    it('says so when a service that is approved for it is sent a photo of a child', async () => {
        const session = await open({ minors: true, photos: [photo('kid-photo')] });
        await findCast(session, service(true));
        expect(ai.read).toMatchObject([{ photos: ['kid-photo'], containsMinors: true }]);
    });
    it('holds back only the photos of someone who looks under 18, or all when it can’t tell which', () => {
        const sent = [photo('a'), photo('b')], s: Story = { ...S.newStory(), minors: false, photos: sent };
        const read = (photos: number[]) => S.applyReading(s, { people: [{ description: 'x', looksUnder18: true, photos }] }, sent);
        expect(sent.map(p => S.maySend(read([2]), p.id))).toEqual([true, false]);
        expect(sent.map(p => S.maySend(read([]), p.id))).toEqual([false, false]);
    });
});

describe('drawing a comic with an adult and a child', () => {
    const family = () => open({
        minors: true, photos: [photo('adult-photo', { adults: true }), photo('kid-photo'), photo('both-photo')],
        cast: [person('dad', ['adult-photo', 'both-photo']), person('kid', ['kid-photo', 'both-photo'], { under18: true })],
        places: [S.newPlace({ id: 'beach', name: 'beach', description: 'sand', photos: ['adult-photo'] })],
        panels: [S.newPanel({ id: 'p1', placeId: 'beach', action: 'They walk', characters: [{ id: 'dad', side: 'left' }, { id: 'kid', side: 'right' }] })],
    });
    const drawAll = async (session: Session) => {
        await drawSheet(session, 'cast', 'dad', NONE);
        await drawSheet(session, 'cast', 'kid', NONE);
        await drawSheet(session, 'places', 'beach', NONE);
    };

    it('uses the photos of the adult and the place, and never one with the child', async () => {
        const session = await family();
        await drawAll(session);
        expect(await drawPanel(session, 'p1', NONE)).toBe(true);
        expect(ai.drawn.map(d => (d.references || []).map((r: any) => r.role))).toEqual([['face', 'photo'], [], ['photo'], ['character', 'character', 'place', 'face']]);
        expect(ai.drawn.every(d => d.containsMinors === false)).toBe(true);
        await vi.waitFor(() => expect(ai.heads).toMatchObject([{ containsMinors: false }]));
        expect(sentIn([...ai.drawn, ...ai.heads])).not.toMatch(/kid-photo|both-photo/);
    });
    it('stops using a drawing once someone in its photo turns out to be a child', async () => {
        const session = await family();
        await drawAll(session);
        session.update(s => S.markChild(s, 'dad', true));
        await drawPanel(session, 'p1', NONE);
        // The kid was drawn from words, so that drawing can go along
        expect(ai.drawn[3].references.map((r: any) => [r.role, r.name])).toEqual([['character', 'kid']]);
        expect(ai.drawn[3].containsMinors).toBe(false);
    });
    it('remembers that after the photo or the person is removed, on this device and in the account', async () => {
        const session = await family();
        await drawAll(session);
        session.update(s => S.removePhoto(S.holdBack(s, ['adult-photo']), 'adult-photo'));
        expect(S.fromChildPhoto(session.story, member(session, 'dad'))).toBe(true);
        const saved = S.forAccount(session.story);
        expect(S.fromChildPhoto(saved, saved.cast[0])).toBe(true);
        expect(JSON.stringify(saved)).not.toMatch(/-photo/);
    });
    it('keeps the old rule for drawings that don’t say which photo they came from', () => {
        const s: Story = { ...S.newStory(), minors: true };
        expect(S.fromChildPhoto(s, { fromPhoto: true })).toBe(true);
        expect(S.fromChildPhoto({ ...s, minors: false }, { fromPhoto: true })).toBe(false);
        expect(S.fromChildPhoto(s, { fromPhoto: false })).toBe(false);
    });
});

describe('a photo for someone who was only described', () => {
    const seen = [{ photo: 1, head: area, body: { ...area, h: 0.6 } }];
    it('is used for their drawing, and the words they had stay', async () => {
        const session = await open({ cast: [S.newMember({ id: 'ana', name: 'Ana', description: 'my words', sheet: 'old' })] });
        await session.addFile(new Blob(['ana-photo']), 'ana-photo');
        session.update(s => S.attachPhoto(s, 'cast', 'ana', photo('ana-photo', { adults: true }), { description: 'read words', seen }));
        expect(member(session, 'ana')).toMatchObject({ description: 'my words', photos: ['ana-photo'], seen: [{ photo: 'ana-photo' }] });
        expect(session.story.minors).toBe(false);
        expect(S.photoWaiting(session.story, member(session, 'ana'))).toBe(true);
        await drawSheet(session, 'cast', 'ana', NONE);
        expect(ai.drawn[0].references.map((r: any) => r.image)).toEqual(['face of ana-photo', 'face of ana-photo']);
        expect(S.photoWaiting(session.story, member(session, 'ana'))).toBe(false);
    });
    it('fills in an empty description, and stays through an undo', async () => {
        const session = await open({ cast: [S.newMember({ id: 'ana' })] });
        session.edit(s => ({ ...s, title: 'New' }));
        session.update(s => S.attachPhoto(s, 'cast', 'ana', photo('p', { adults: true }), { description: 'read words', seen }));
        expect(member(session, 'ana').description).toBe('read words');
        session.undo();
        expect(member(session, 'ana')).toMatchObject({ photos: ['p'], seen: [{ photo: 'p' }] });
    });
    it('does not let go of photos that are held back', () => {
        const s = S.attachPhoto({ ...S.newStory(), minors: true, photos: [photo('kid-photo')], cast: [S.newMember({ id: 'ana' })] }, 'cast', 'ana', photo('p', { adults: true }));
        expect([S.maySend(s, 'p'), S.maySend(s, 'kid-photo'), s.minors]).toEqual([true, false, true]);
    });
});

describe('someone from an earlier comic', () => {
    it('brings along whether they were drawn from a photo of a child, and leaves the rest of the comic alone', () => {
        const from = (cast: CastMember[], over: Partial<Story> = {}) => S.collectCharacters([S.castSource({ ...S.newStory(), id: 'c', minors: true, cast, ...over }, 1)])[0];
        const dad = from([S.newMember({ name: 'Dad', sheet: 'x', fromPhoto: true, madeFrom: { ids: ['a'], child: false } })], { photos: [photo('a', { adults: true })] });
        const held = from([S.newMember({ name: 'Dad', sheet: 'x', fromPhoto: true, madeFrom: { ids: ['a'], child: false } })], { photos: [photo('a')] });
        const old = from([S.newMember({ name: 'Dad', sheet: 'x', fromPhoto: true })]);
        const check = (c: S.Character) => { const s = S.addCharacter({ ...S.newStory(), minors: false }, c, 'copy'); return [s.minors, S.fromChildPhoto(s, s.cast[0]), S.fromChildPhoto(s, s.cast[0].reused!)]; };
        expect([check(dad), check(held), check(old)]).toEqual([[false, false, false], [false, true, true], [false, true, true]]);
    });
});
