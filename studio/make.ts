/** The steps that call an AI service. Each one saves its result into the session it started from. */
import type { PublicPerson } from '../publicPeople';
import * as api from './api';
import { comicFile } from './comics';
import { cutOut, fromDataUrl, shrink, sizeOf, toDataUrl, toWav } from './pictures';
import { applyWriting, around, changeBlock, undrawn } from './prose';
import type { Awaited } from './localStore';
import type { Session } from './session';
import {
    addCharacter, addPerson, applyReading, applyStoryboard, applySuggestion, applyTranslation, artDirection, audienceFor, bestFaces, changePanel, Character, childNote, facesFor, figuresIn, findPanel, fromChildPhoto, isCover, isSatire, isShortStory, lengthId, linesToTranslate, MAX_PHOTOS, maySend, missingForPlan, needsAnswer, needsDrawing, newId, newPicture, newSheet, numberLines,
    planOf, portraitIn, portray, ratioOf, readNumberedLines, referencesFor, replaceIn, spokenWords, unportrayed, withRoom,
} from './story';
import type { Area, CastMember, MadeFrom, Panel, Place, Story } from './types';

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
type SentPhoto = { role: 'face' | 'photo'; photo: string; image: string };
/** Photos of someone for their sheet: their face, large, and the rest of them without the people around them. Whole photos when it is not known where they are. */
const photosOf = async (session: Session, given: CastMember | Place, may: (photo: string) => boolean): Promise<SentPhoto[]> => {
    const item = { ...given, photos: given.photos.filter(may), seen: 'seen' in given ? given.seen?.filter(s => may(s.photo)) : undefined };
    const seen = bestFaces(item as CastMember, 2);
    const cuts = seen.flatMap(s => [{ role: 'face' as const, photo: s.photo, area: s.head, room: 0.35 }, ...(s.body.h > s.head.h ? [{ role: 'photo' as const, photo: s.photo, area: s.body, room: 0.05 }] : [])]);
    const images = cuts.length ? await Promise.all(cuts.map(async c => ({ role: c.role, photo: c.photo, image: await closeUp(session, c.photo, c.area, c.room) })))
        : await Promise.all(item.photos.slice(0, 3).map(async p => ({ role: 'photo' as const, photo: p, image: await sendable(session.photo, p) })));
    return images.filter((i): i is SentPhoto => !!i.image);
};

const keyOf = ({ kind, of }: Pick<Awaited, 'kind' | 'of'>) => `${kind === 'panel' ? 'panel' : 'sheet'}:${of}`;

/** Puts a drawing into the story once it arrives. False when the server never got the request for it. */
const receive = async (session: Session, awaited: Awaited, arriving: Promise<string | null>): Promise<boolean> => {
    const { id, kind, of, fromPhoto, plan, madeFrom } = awaited;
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
    const sheets = <T extends CastMember | Place>(items: T[]) => items.map(x => x.id === of ? newSheet(x, id, fromPhoto, madeFrom) : x);
    await session.settle(id, s => kind === 'panel' ? changePanel(s, of, p => newPicture(p, id, fromPhoto, plan, madeFrom)) : { ...s, [kind]: sheets(s[kind] as (CastMember | Place)[]) });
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

export const findCast = (session: Session, providers: api.Providers | null) => session.run('read', async () => {
    const { story } = session;
    const picked = story.photos.filter(p => p.on).slice(0, MAX_PHOTOS);
    need(picked.length ? null : 'Add at least one photo.');
    need(needsAnswer(story) ? 'Say whether anyone in the photos is under 18.' : null);
    // A photo with a child in it stays here, and the others are still read
    const chosen = minorsAllowed(providers, 'text') ? picked : picked.filter(p => maySend(story, p.id));
    need(chosen.length ? null : 'Someone in every photo is under 18, so none of them can be sent. Describe the cast in words instead.');
    const pictures = await Promise.all(chosen.map(p => sendable(session.photo, p.id)));
    const sent = chosen.filter((_, i) => pictures[i]);
    need(sent.length ? null : 'These photos are on another device. Add them again here.');
    const reading = await api.readPhotos({ photos: pictures.filter(Boolean), containsMinors: sent.some(p => !maySend(story, p.id)), language: languageName(story.language) });
    session.update(s => applyReading(s, reading, sent));
});

/** Who can be seen in one photo that may be sent, for giving it to someone in the cast */
export const lookAtPhoto = async (photo: Blob, language: string): Promise<any[]> => {
    const reading = await api.readPhotos({ photos: [await toDataUrl(await shrink(photo, LONGEST_SENT, 0.85))], containsMinors: false, language: languageName(language) });
    return reading.people || [];
};

const safetyFor = (people: CastMember[]) => childNote(people.filter(p => p.under18).map(p => p.name || 'This person'));

/** Puts someone from an earlier comic in this one, with a copy of their drawing, so either comic can be deleted */
export const reuseCharacter = (session: Session, character: Character) => session.run('reuse', async () => {
    const drawing = await comicFile(character.comic, character.member.sheet!);
    if (!drawing) throw new api.ApiError(`The drawing of ${character.member.name} is still on the device it was made on.`, 0, 'elsewhere');
    const file = await session.addFile(drawing);
    session.update(s => addCharacter(s, character, file));
});

const copyPortrait = async (session: Session, person: PublicPerson): Promise<{ file: string; artStyle: string }> => {
    const { url, artStyle } = portraitIn(session.story, person);
    const answer = await fetch(url).catch(() => null);
    const picture = answer?.ok ? await answer.blob() : null;
    if (!picture?.type.startsWith('image/')) throw new api.ApiError(`The portrait of ${person.name} didn’t load. Check your connection and try again.`, 0, 'offline');
    return { file: await session.addFile(picture), artStyle };
};
/** Puts someone from the library of public people in the story */
export const castPerson = (session: Session, person: PublicPerson) => session.run('reuse', async () => {
    const { file, artStyle } = await copyPortrait(session, person);
    session.update(s => addPerson(s, person, file, artStyle));
});

type Kind = 'cast' | 'places';
export const drawSheet = (session: Session, kind: Kind, id: string, providers: api.Providers | null) => session.run(`sheet:${id}`, async () => {
    if (await collectFirst(session, kind, id)) return;
    const { story } = session;
    const item = (story[kind] as (CastMember | Place)[]).find(x => x.id === id);
    if (!item) return;
    // Photos with a child in them are left out, and the words used instead, when no service may see them
    const minorsOk = !isSatire(story) && minorsAllowed(providers, 'image');
    const photos = await photosOf(session, item, photo => minorsOk || maySend(story, photo));
    need(item.description.trim() || photos.length ? null : 'Describe it first.');
    const cast = kind === 'cast' ? [item as CastMember] : [];
    // Someone from an earlier comic is redrawn from how they looked there, unless they were given a photo here
    const reused = photos.length ? undefined : cast[0]?.reused;
    const lookIsChild = !!reused?.fromPhoto && (fromChildPhoto(story, reused) || cast[0].under18);
    const look = reused && (!lookIsChild || minorsOk) ? await sendable(session.file, reused.file) : null;
    const fromPhoto = photos.length > 0 || (!!look && reused!.fromPhoto);
    const child = lookIsChild && !!look || photos.some(p => !maySend(story, p.photo));
    const madeFrom = fromPhoto ? { ids: [...new Set([...cast.map(c => c.id), ...photos.map(p => p.photo)])], child } : undefined;
    await draw(session, { kind, of: id, fromPhoto, plan: null, madeFrom }, {
        type: kind === 'cast' ? 'character-sheet' : 'place-sheet',
        artStyle: artDirection(story), aspectRatio: '4:3',
        ...(kind === 'places' && { places: [{ id, name: item.name, description: item.description, landmarks: (item as Place).landmarks }] }),
        prompt: kind === 'cast' ? [`CHARACTER: ${item.name}. ${item.description}`,
            look && 'Redraw the same character from the reference, now in the art style above. Where the words here differ from the reference, follow the words.', safetyFor(cast)].filter(Boolean).join('\n') : `Name of the place: ${item.name}.`,
        ...((photos.length || look) && { references: [...(look ? [{ role: 'character', id, name: item.name, image: look }] : []), ...photos.map(({ role, image }) => ({ role, image, id, name: item.name }))] }),
        ...(isSatire(story) && { provider: 'google' }), containsMinors: child, figures: figuresIn(cast),
    });
});

/** Draws every person and place that has no drawing yet, one after another. Stops at the first problem. */
export const drawSheets = (session: Session, providers: api.Providers | null) => session.run('sheets', async () => {
    const todo = (s: Story) => [...s.cast.map(c => ['cast', c] as const), ...s.places.map(p => ['places', p] as const)].filter(([, x]) => needsDrawing(s, x));
    for (const [kind, { id }] of todo(session.story)) if (!await drawSheet(session, kind, id, providers)) return;
});

/** Names and describes who and where from the idea alone, around the people already in it */
export const suggestCast = (session: Session, providers: api.Providers | null = null) => session.run('suggest', async () => {
    const { story } = session;
    need(story.premise.trim() ? null : 'Say what happens in the story first.');
    const known = story.cast.length > 0;
    const suggestion = await api.suggestCast({ cast: story.cast.map(({ name, description }) => ({ name, description })), premise: story.premise, genre: story.genre, tone: story.mood, language: languageName(story.language), figures: figuresIn(story.cast) });
    session.update(s => applySuggestion(s, suggestion, known));
    // Somebody from the library looks the way they do there. Without the portrait they can still be drawn from the words.
    for (const { id, person } of unportrayed(session.story, api.drawsCartoons(providers))) {
        const copy = await copyPortrait(session, person).catch(() => null);
        if (copy) session.update(s => portray(s, id, person, copy.file, copy.artStyle));
    }
});

export const planStory = (session: Session) => session.run('plan', async () => {
    const { story } = session;
    need(missingForPlan(story));
    const board = await api.planStoryboard({
        premise: story.premise, panelCount: story.panelCount, figures: figuresIn(story.cast), language: languageName(story.language),
        cast: story.cast.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        genre: story.genre, tone: story.mood, audience: audienceFor(story),
    });
    session.update(s => applyStoryboard(s, board));
});

/** Writes the whole short story and plans its pictures */
export const writeStory = (session: Session) => session.run('plan', async () => {
    const { story } = session;
    need(missingForPlan(story));
    const written = await api.writeStory({
        premise: story.premise, figures: figuresIn(story.cast), length: lengthId(story), pictureBook: !!story.pictureBook, toldByCharacter: !!story.toldByCharacter, language: languageName(story.language),
        cast: story.cast.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        genre: story.genre, tone: story.mood, audience: audienceFor(story),
    });
    session.update(s => applyWriting(s, written));
});

export type Change = 'shorter' | 'funnier' | 'detail';
/** Changes one paragraph. It can be undone like anything typed by hand. */
export const rewriteBlock = (session: Session, id: string, change: Change) => session.run(`words:${id}`, async () => {
    const { story } = session;
    const text = story.prose?.find(b => b.id === id)?.text.trim();
    need(text ? null : 'There are no words to change yet.');
    const changed = await api.rewrite({
        text, change, ...around(story, id), premise: story.premise, figures: figuresIn(story.cast), cast: story.cast.map(({ name }) => ({ name })),
        genre: story.genre, tone: story.mood, audience: audienceFor(story),
    });
    session.edit(s => changeBlock(s, id, { text: changed }));
});

/** Pictures in a short story: wide ones span the page, the others stand beside the words */
const pictureShape = (story: Story, id: string) => !isShortStory(story) ? ratioOf(story.panels, id)
    : isCover(id) ? '2:3' : story.pictureBook ? '1:1' : story.prose?.find(b => b.panel === id)?.beside ? '3:4' : '3:2';

/** Draws a panel, or a cover with the id front or back */
export const drawPanel = (session: Session, id: string, providers: api.Providers | null) => session.run(`panel:${id}`, async () => {
    if (await collectFirst(session, 'panel', id)) return;
    const { story } = session;
    const panel = findPanel(story, id);
    if (!panel || panel.kept) return;
    need(panel.action.trim() ? null : isCover(id) ? 'Say what the picture shows first.' : isShortStory(story) ? 'Say what the picture shows first.' : 'Say what the picture shows in the storyboard first.');
    const plan = planOf(story, panel);
    // Drawings made from a photo of a child are left out as well when the service may not see such photos
    const minorsOk = !isSatire(story) && minorsAllowed(providers, 'image');
    const images = await Promise.all(referencesFor(story, panel).filter(ref => minorsOk || !fromChildPhoto(story, ref))
        .map(async ({ file, ...ref }) => ({ ...ref, image: await sendable(session.file, file) })));
    // The sheet is already a copy, so the real faces go along too. They stay on the device they were added on, and are left out elsewhere.
    const faces = await Promise.all(facesFor(story, panel, minorsOk).map(async ({ member, face }) =>
        ({ role: 'face' as const, id: member.id, name: member.name, fromPhoto: true, madeFrom: { ids: [member.id, face.photo], child: !maySend(story, face.photo) }, image: await closeUp(session, face.photo, face.head, 0.35) })));
    const references = [...images, ...faces].filter(r => r.image);
    const real = references.filter(r => r.fromPhoto);
    const fromPhoto = real.length > 0;
    const child = real.some(r => fromChildPhoto(story, r));
    // Older drawings don't say which photos they were made from, so it could be any of them
    const madeFrom: MadeFrom | undefined = fromPhoto ? { ids: [...new Set(real.flatMap(r => r.madeFrom?.ids || [...(r.id ? [r.id] : []), ...story.photos.map(p => p.id)]))], child } : undefined;
    const people = panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m);
    await draw(session, { kind: 'panel', of: id, fromPhoto, plan, madeFrom }, {
        type: isCover(id) ? `${id}-cover` : isShortStory(story) ? 'illustration' : 'panel', artStyle: artDirection(story), aspectRatio: pictureShape(story, id), ...(isShortStory(story) && { shortStory: true, pictureBook: !!story.pictureBook }),
        panel: { placeId: panel.placeId, shot: panel.shot, time: panel.time, characters: panel.characters, action: panel.action },
        cast: people.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.filter(p => p.id === panel.placeId).map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        prompt: safetyFor(people),
        references: references.map(({ fromPhoto: _, madeFrom: __, ...ref }) => ref),
        ...(isSatire(story) && { provider: 'google' }), containsMinors: child, figures: figuresIn(people),
    });
});

const looking = new WeakMap<Session, Map<string, Promise<void>>>();
const lookFor = async (session: Session, panel: Panel) => {
    const { id, picture, characters } = panel;
    const [{ story }, file] = [session, await session.file(picture!)];
    if (!file) return;
    const { width, height } = await sizeOf(file);
    const people = story.cast.filter(m => characters.some(c => c.id === m.id));
    const { heads } = await api.findHeads({
        image: await toDataUrl(await shrink(file, LONGEST_SENT, 0.85)), cast: people.map(({ id, name, description }) => ({ id, name, description })),
        containsMinors: fromChildPhoto(story, panel),
    });
    if (!Array.isArray(heads)) return;
    session.update(s => changePanel(s, id, p => p.picture === picture ? { ...p, heads: { picture: picture!, ratio: width / height, found: heads } } : p));
};
/** Looks where the heads are in every drawing that has not been looked at, so the words can stay off them.
    Each drawing gets one try. When it fails, the words are placed from the plan instead. */
export const findHeads = async (session: Session): Promise<void> => {
    // Nothing is lettered on the pictures of a short story
    if (isShortStory(session.story)) return;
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
export const drawRest = (session: Session, providers: api.Providers | null) => session.run('rest', async () => {
    stopping.delete(session);
    const { story } = session;
    for (const id of isShortStory(story) ? undrawn(story) : story.panels.filter(p => !p.picture).map(p => p.id)) {
        // Drawn or taken out while the others were being made
        const panel = findPanel(session.story, id);
        if (!panel || panel.picture) continue;
        if (stopping.has(session) || !await drawPanel(session, id, providers)) return;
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
