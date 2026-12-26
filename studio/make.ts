/** The steps that call an AI service. Each one saves its result into the session it started from. */
import * as api from './api';
import { comicFile } from './comics';
import { cutOut, fromDataUrl, shrink, sizeOf, toDataUrl, toWav } from './pictures';
import type { Awaited } from './localStore';
import type { Session } from './session';
import {
    addCharacter, applyReading, applyStoryboard, applySuggestion, applyTranslation, artDirection, audienceFor, bestFaces, changePanel, Character, childNote, facesFor, findPanel, isCover, linesToTranslate, MAX_PHOTOS, missingForPlan, needsDrawing, newId, newPicture, newSheet, numberLines,
    planOf, ratioOf, readNumberedLines, referencesFor, replaceIn, spokenWords, withRoom,
} from './story';
import type { Area, CastMember, Panel, Place, Story } from './types';

const LONGEST_SENT = 1024;
const languageName = (code: string) => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
const need = (message: string | null) => { if (message) throw new api.ApiError(message, 0, 'incomplete'); };

const sendable = async (load: (id: string) => Promise<Blob | null>, file: string): Promise<string | null> => {
    const blob = await load(file);
    return blob && toDataUrl(await shrink(blob, LONGEST_SENT, 0.85));
};

const CLOSE_UP = 768;
const closeUp = async (session: Session, photo: string, area: Area, room: number): Promise<string | null> => {
    const blob = await session.photo(photo);
    return blob && toDataUrl(await cutOut(blob, withRoom(area, room), CLOSE_UP));
};
/** Photos of someone for their sheet: their face, large, and the rest of them without the people around them. Whole photos when it is not known where they are. */
const photosOf = async (session: Session, item: CastMember | Place): Promise<{ role: 'face' | 'photo'; image: string }[]> => {
    const seen = 'seen' in item ? bestFaces(item, 2) : [];
    const cuts = seen.flatMap(s => [{ role: 'face' as const, photo: s.photo, area: s.head, room: 0.35 }, ...(s.body.h > s.head.h ? [{ role: 'photo' as const, photo: s.photo, area: s.body, room: 0.05 }] : [])]);
    const images = cuts.length ? await Promise.all(cuts.map(async c => ({ role: c.role, image: await closeUp(session, c.photo, c.area, c.room) })))
        : await Promise.all(item.photos.slice(0, 3).map(async p => ({ role: 'photo' as const, image: await sendable(session.photo, p) })));
    return images.filter((i): i is { role: 'face' | 'photo'; image: string } => !!i.image);
};

const keyOf = ({ kind, of }: Pick<Awaited, 'kind' | 'of'>) => `${kind === 'panel' ? 'panel' : 'sheet'}:${of}`;

/** Puts a drawing into the story once it arrives. False when the server never got the request for it. */
const receive = async (session: Session, awaited: Awaited, arriving: Promise<string | null>): Promise<boolean> => {
    const { id, kind, of, fromPhoto, plan } = awaited;
    let drawing: Blob;
    try {
        const url = await arriving;
        if (!url) { await session.settle(id); return false; }
        drawing = await shrink(fromDataUrl(url), 1600, 0.9, true);
    } catch (e) {
        // Everything else is final. This one can still be collected later.
        if (!(e instanceof api.ApiError && e.code === 'waiting')) await session.settle(id);
        throw e;
    }
    await session.addFile(drawing, id);
    const sheets = <T extends CastMember | Place>(items: T[]) => items.map(x => x.id === of ? newSheet(x, id, fromPhoto) : x);
    await session.settle(id, s => kind === 'panel' ? changePanel(s, of, p => newPicture(p, id, fromPhoto, plan)) : { ...s, [kind]: sheets(s[kind] as (CastMember | Place)[]) });
    if (kind === 'panel') void findHeads(session);
    return true;
};
const draw = async (session: Session, about: Omit<Awaited, 'id'>, body: object) => {
    const awaited = { ...about, id: newId() };
    await session.expect(awaited);
    await receive(session, awaited, api.drawPicture(body, awaited.id));
};
/** A drawing that was asked for earlier and is already paid for comes before a new one */
const collectFirst = async (session: Session, kind: Awaited['kind'], of: string): Promise<boolean> => {
    const earlier = session.awaited.find(a => a.kind === kind && a.of === of);
    return !!earlier && receive(session, earlier, api.collectDrawing(earlier.id));
};
/** Collects the drawings that were still on their way when the phone locked or the page closed */
export const collectDrawings = (session: Session) =>
    Promise.all(session.awaited.map(a => session.run(keyOf(a), async () => { await collectFirst(session, a.kind, a.of); })));

/** Can the chosen service be sent real photos of children? The server decides again on every request. */
export const minorsAllowed = (providers: api.Providers | null, job: api.Job): boolean => {
    const ready = (providers?.[job] || []).filter(p => p.configured);
    const chosen = api.getChoices()[job];
    return (chosen ? ready.filter(p => p.id === chosen) : ready).some(p => p.minorsPhotos?.allowed);
};

export const findCast = (session: Session) => session.run('read', async () => {
    const { story } = session;
    const chosen = story.photos.filter(p => p.on).slice(0, MAX_PHOTOS);
    need(chosen.length ? null : 'Add at least one photo.');
    need(story.minors === null ? 'Say whether anyone in the photos is under 18.' : null);
    const pictures = await Promise.all(chosen.map(p => sendable(session.photo, p.id)));
    const sent = chosen.filter((_, i) => pictures[i]);
    need(sent.length ? null : 'These photos are on another device. Add them again here.');
    const reading = await api.readPhotos({ photos: pictures.filter(Boolean), containsMinors: story.minors, language: languageName(story.language) });
    session.update(s => applyReading(s, reading, sent));
});

const safetyFor = (people: CastMember[]) => childNote(people.filter(p => p.under18).map(p => p.name || 'This person'));

/** Puts someone from an earlier comic in this one, with a copy of their drawing, so either comic can be deleted */
export const reuseCharacter = (session: Session, character: Character) => session.run('reuse', async () => {
    const drawing = await comicFile(character.comic, character.member.sheet!);
    if (!drawing) throw new api.ApiError(`The drawing of ${character.member.name} is still on the device it was made on.`, 0, 'elsewhere');
    const file = await session.addFile(drawing);
    session.update(s => addCharacter(s, character, file));
});

type Kind = 'cast' | 'places';
export const drawSheet = (session: Session, kind: Kind, id: string, providers: api.Providers | null) => session.run(`sheet:${id}`, async () => {
    if (await collectFirst(session, kind, id)) return;
    const { story } = session;
    const item = (story[kind] as (CastMember | Place)[]).find(x => x.id === id);
    if (!item) return;
    need(item.description.trim() || item.photos.length ? null : 'Describe it first.');
    // Photos are left out, and the words used instead, when no service may see them
    const mayUsePhotos = !story.minors || minorsAllowed(providers, 'image');
    const photos = mayUsePhotos ? await photosOf(session, item) : [];
    const cast = kind === 'cast' ? [item as CastMember] : [];
    // Someone from an earlier comic is redrawn from how they looked there
    const reused = cast[0]?.reused;
    const lookIsChild = !!reused?.fromPhoto && (!!story.minors || cast[0].under18);
    const look = reused && (!lookIsChild || minorsAllowed(providers, 'image')) ? await sendable(session.file, reused.file) : null;
    const fromPhoto = photos.length > 0 || (!!look && reused!.fromPhoto);
    await draw(session, { kind, of: id, fromPhoto, plan: null }, {
        type: kind === 'cast' ? 'character-sheet' : 'place-sheet',
        artStyle: artDirection(story), aspectRatio: '4:3',
        ...(kind === 'places' && { places: [{ id, name: item.name, description: item.description, landmarks: (item as Place).landmarks }] }),
        prompt: kind === 'cast' ? [`CHARACTER: ${item.name}. ${item.description}`,
            look && 'Redraw the same character from the reference, now in the art style above. Where the words here differ from the reference, follow the words.', safetyFor(cast)].filter(Boolean).join('\n') : `Name of the place: ${item.name}.`,
        ...((photos.length || look) && { references: [...(look ? [{ role: 'character', id, name: item.name, image: look }] : []), ...photos.map(photo => ({ ...photo, id, name: item.name }))] }),
        containsMinors: lookIsChild && !!look || photos.length > 0 && !!story.minors,
    });
});

/** Draws every person and place that has no drawing yet, one after another. Stops at the first problem. */
export const drawSheets = (session: Session, providers: api.Providers | null) => session.run('sheets', async () => {
    const todo = (s: Story) => [...s.cast.map(c => ['cast', c] as const), ...s.places.map(p => ['places', p] as const)].filter(([, x]) => needsDrawing(s, x));
    for (const [kind, { id }] of todo(session.story)) if (!await drawSheet(session, kind, id, providers)) return;
});

/** Names and describes who and where from the idea alone, around the people already in it */
export const suggestCast = (session: Session) => session.run('suggest', async () => {
    const { story } = session;
    need(story.premise.trim() ? null : 'Say what happens in the story first.');
    const known = story.cast.length > 0;
    const suggestion = await api.suggestCast({ cast: story.cast.map(({ name, description }) => ({ name, description })), premise: story.premise, genre: story.genre, tone: story.mood, language: languageName(story.language) });
    session.update(s => applySuggestion(s, suggestion, known));
});

export const planStory = (session: Session) => session.run('plan', async () => {
    const { story } = session;
    need(missingForPlan(story));
    const board = await api.planStoryboard({
        premise: story.premise, panelCount: story.panelCount, language: languageName(story.language),
        cast: story.cast.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        genre: story.genre, tone: story.mood, audience: audienceFor(story),
    });
    session.update(s => applyStoryboard(s, board));
});

/** Draws a panel, or a cover with the id front or back */
export const drawPanel = (session: Session, id: string) => session.run(`panel:${id}`, async () => {
    if (await collectFirst(session, 'panel', id)) return;
    const { story } = session;
    const panel = findPanel(story, id);
    if (!panel || panel.kept) return;
    need(panel.action.trim() ? null : isCover(id) ? 'Say what the picture shows first.' : 'Say what the picture shows in the storyboard first.');
    const plan = planOf(story, panel);
    const images = await Promise.all(referencesFor(story, panel).map(async ({ file, ...ref }) => ({ ...ref, image: await sendable(session.file, file) })));
    // The sheet is already a copy, so the real faces go along too. They stay on the device they were added on, and are left out elsewhere.
    const faces = await Promise.all(facesFor(story, panel).map(async ({ member, face }) =>
        ({ role: 'face' as const, id: member.id, name: member.name, fromPhoto: true, image: await closeUp(session, face.photo, face.head, 0.35) })));
    const references = [...images, ...faces].filter(r => r.image);
    const fromPhoto = references.some(r => r.fromPhoto);
    const people = panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m);
    await draw(session, { kind: 'panel', of: id, fromPhoto, plan }, {
        type: isCover(id) ? `${id}-cover` : 'panel', artStyle: artDirection(story), aspectRatio: ratioOf(story.panels, id),
        panel: { placeId: panel.placeId, shot: panel.shot, time: panel.time, characters: panel.characters, action: panel.action },
        cast: people.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.filter(p => p.id === panel.placeId).map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        prompt: safetyFor(people),
        references: references.map(({ fromPhoto: _, ...ref }) => ref),
        containsMinors: fromPhoto && (!!story.minors || people.some(p => p.under18)),
    });
});

const looking = new WeakMap<Session, Map<string, Promise<void>>>();
const lookFor = async (session: Session, { id, picture, fromPhoto, characters }: Panel) => {
    const [{ story }, file] = [session, await session.file(picture!)];
    if (!file) return;
    const { width, height } = await sizeOf(file);
    const people = story.cast.filter(m => characters.some(c => c.id === m.id));
    const { heads } = await api.findHeads({
        image: await toDataUrl(await shrink(file, LONGEST_SENT, 0.85)), cast: people.map(({ id, name, description }) => ({ id, name, description })),
        containsMinors: fromPhoto && (!!story.minors || people.some(p => p.under18)),
    });
    if (!Array.isArray(heads)) return;
    session.update(s => changePanel(s, id, p => p.picture === picture ? { ...p, heads: { picture: picture!, ratio: width / height, found: heads } } : p));
};
/** Looks where the heads are in every drawing that has not been looked at, so the words can stay off them.
    Each drawing gets one try. When it fails, the words are placed from the plan instead. */
export const findHeads = async (session: Session): Promise<void> => {
    const tried = looking.get(session) || new Map<string, Promise<void>>();
    looking.set(session, tried);
    const waiting = session.story.panels.filter(p => p.picture && p.heads?.picture !== p.picture);
    for (const panel of waiting) if (!tried.has(panel.picture!)) tried.set(panel.picture!, lookFor(session, panel).catch(() => {}));
    await Promise.all(waiting.map(p => tried.get(p.picture!)));
};

const stopping = new WeakSet<Session>();
/** Finishes the panel being drawn, then stops */
export const stopDrawing = (session: Session) => { stopping.add(session); };
/** Draws every pencil panel in order, so each one can follow the panel before it */
export const drawRest = (session: Session) => session.run('rest', async () => {
    stopping.delete(session);
    for (const { id, picture } of session.story.panels) {
        if (picture) continue;
        if (stopping.has(session) || !await drawPanel(session, id)) return;
    }
});

export const readIn = (session: Session, language: string) => session.run('translate', async () => {
    const { story } = session;
    const lines = linesToTranslate(story);
    if (language === story.language) return session.update(s => ({ ...s, readIn: language }));
    const answer = await api.translate(numberLines(lines), story.language, language);
    const translated = readNumberedLines(answer || '', lines);
    if (!translated) throw new api.ApiError('The translation came back incomplete. Please try again.', 0, 'failed');
    session.update(s => applyTranslation(s, language, translated));
});

/** Records the panels whose words have no narration yet, so nothing is paid for twice */
export const narrate = (session: Session) => session.run('narrate', async () => {
    for (const { id } of session.story.panels) {
        const panel = session.story.panels.find(p => p.id === id);
        const words = panel && spokenWords(session.story, panel);
        if (!panel || !words || !panel.picture || panel.narration?.words === words) continue;
        const file = await session.addFile(toWav(await api.speak(words)));
        session.update(s => ({ ...s, panels: replaceIn(s.panels, id, { narration: { file, words } }) }));
    }
});
