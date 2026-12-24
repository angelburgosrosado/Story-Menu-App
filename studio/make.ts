/** The steps that call an AI service. Each one saves its result into the session it started from. */
import * as api from './api';
import { fromDataUrl, shrink, toDataUrl, toWav } from './pictures';
import type { Session } from './session';
import {
    applyReading, applyStoryboard, applySuggestion, applyTranslation, artDirection, audienceFor, childNote, linesToTranslate, MAX_PHOTOS, missingForPlan, newPicture, newSheet, numberLines,
    planOf, ratioOf, readNumberedLines, referencesFor, replaceIn, spokenWords,
} from './story';
import type { CastMember, Place, Story } from './types';

const LONGEST_SENT = 1024;
const languageName = (code: string) => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
const need = (message: string | null) => { if (message) throw new api.ApiError(message, 0, 'incomplete'); };

const sendable = async (load: (id: string) => Promise<Blob | null>, file: string): Promise<string | null> => {
    const blob = await load(file);
    return blob && toDataUrl(await shrink(blob, LONGEST_SENT, 0.85));
};

const keepDrawing = async (session: Session, dataUrl: string): Promise<string> =>
    session.addFile(await shrink(fromDataUrl(dataUrl), 1600, 0.9, true));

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

type Kind = 'cast' | 'places';
export const drawSheet = (session: Session, kind: Kind, id: string, providers: api.Providers | null) => session.run(`sheet:${id}`, async () => {
    const { story } = session;
    const item = (story[kind] as (CastMember | Place)[]).find(x => x.id === id);
    if (!item) return;
    need(item.description.trim() || item.photos.length ? null : 'Describe it first.');
    // Photos are left out, and the words used instead, when no service may see them
    const mayUsePhotos = !story.minors || minorsAllowed(providers, 'image');
    const photos = mayUsePhotos ? (await Promise.all(item.photos.slice(0, 3).map(p => sendable(session.photo, p)))).filter((p): p is string => !!p) : [];
    const cast = kind === 'cast' ? [item as CastMember] : [];
    const url = await api.drawPicture({
        type: kind === 'cast' ? 'character-sheet' : 'place-sheet',
        artStyle: artDirection(story), aspectRatio: '4:3',
        ...(kind === 'places' && { places: [{ id, name: item.name, description: item.description, landmarks: (item as Place).landmarks }] }),
        prompt: kind === 'cast' ? [`CHARACTER: ${item.name}. ${item.description}`, safetyFor(cast)].filter(Boolean).join('\n') : `Name of the place: ${item.name}.`,
        ...(photos.length && { references: photos.map(image => ({ role: 'photo', id, name: item.name, image })) }),
        containsMinors: photos.length > 0 && !!story.minors,
    });
    const sheet = await keepDrawing(session, url);
    const change = <T extends CastMember | Place>(items: T[]) => items.map(x => x.id === id ? newSheet(x, sheet, photos.length > 0) : x);
    session.update(s => kind === 'cast' ? { ...s, cast: change(s.cast) } : { ...s, places: change(s.places) });
});

/** Draws every person and place that has no drawing yet, one after another. Stops at the first problem. */
export const drawSheets = (session: Session, providers: api.Providers | null) => session.run('sheets', async () => {
    const todo = (s: Story) => [...s.cast.map(c => ['cast', c] as const), ...s.places.map(p => ['places', p] as const)].filter(([, x]) => !x.sheet);
    for (const [kind, { id }] of todo(session.story)) if (!await drawSheet(session, kind, id, providers)) return;
});

/** Names and describes who and where from the idea alone, for a story without photos */
export const suggestCast = (session: Session) => session.run('suggest', async () => {
    const { story } = session;
    need(story.premise.trim() ? null : 'Say what happens in the story first.');
    const suggestion = await api.suggestCast({ premise: story.premise, genre: story.genre, tone: story.mood, language: languageName(story.language) });
    session.update(s => applySuggestion(s, suggestion));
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

export const drawPanel = (session: Session, id: string) => session.run(`panel:${id}`, async () => {
    const { story } = session;
    const panel = story.panels.find(p => p.id === id);
    if (!panel || panel.kept) return;
    need(panel.action.trim() ? null : 'Say what the picture shows in the storyboard first.');
    const plan = planOf(story, panel);
    const images = await Promise.all(referencesFor(story, panel).map(async ({ file, ...ref }) => ({ ...ref, image: await sendable(session.file, file) })));
    const references = images.filter(r => r.image);
    const fromPhoto = references.some(r => r.fromPhoto);
    const people = panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m);
    const url = await api.drawPicture({
        type: 'panel', artStyle: artDirection(story), aspectRatio: ratioOf(story.panels, id),
        panel: { placeId: panel.placeId, shot: panel.shot, time: panel.time, characters: panel.characters, action: panel.action },
        cast: people.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.filter(p => p.id === panel.placeId).map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        prompt: safetyFor(people),
        references: references.map(({ fromPhoto: _, ...ref }) => ref),
        containsMinors: fromPhoto && !!story.minors,
    });
    const picture = await keepDrawing(session, url);
    session.update(s => ({ ...s, panels: s.panels.map(p => p.id === id ? newPicture(p, picture, fromPhoto, plan) : p) }));
});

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
