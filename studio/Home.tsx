/** The dashboard: say what happens, choose how it looks, and start. Everything here fills in a draft that becomes the story or the comic. */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Account, refreshAccount } from './account';
import { getChoices, Job, Providers, setChoice } from './api';
import { Characters } from './Characters';
import { ComicCard, useComics } from './comics';
import { applyIdea, Idea, IDEAS, SAMPLE } from './ideas';
import { findCast, minorsAllowed, suggestCast } from './make';
import { StoryOptions, StylePicker } from './Options';
import { Problem } from './parts';
import { PhotoTray, Under18, usePhotoPicker } from './PhotoTray';
import type { Session } from './session';
import { inFormat, maySend, isShortStory, formatOf, lengthId, lengthsOf, MOODS, nameOf, needsAnswer, PANEL_COUNTS, picturesNeeded } from './story';
import { picturePrice } from './price';
import type { Step, StoryLength } from './types';

const Service: React.FC<{ job: Job; label: string; providers: Providers | null; changed: () => void }> = ({ job, label, providers, changed }) => {
    const ready = (providers?.[job] || []).filter(p => p.configured);
    const chosen = getChoices()[job];
    return (
        <label className="field">{label}
            <select value={ready.some(p => p.id === chosen) ? chosen : ''} onChange={e => { setChoice(job, e.target.value || undefined); changed(); }}>
                <option value="">Automatic</option>
                {ready.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
        </label>
    );
};

interface Props {
    draft: Session;
    account: Account | null;
    providers: Providers | null;
    /** Turns the draft into the open comic and shows it at a step */
    begin: (step: Step) => void;
    open: (id: string) => void;
    signIn: () => void;
    showAll: () => void;
}

export const Home: React.FC<Props> = ({ draft, account, providers, begin, open, signIn, showAll }) => {
    const view = useSyncExternalStore(draft.subscribe, draft.getView);
    const { story, busy, errors } = view;
    const { note, picker } = usePhotoPicker(draft, story);
    const { items } = useComics(account);
    const [, redraw] = useState(0);
    const top = useRef<HTMLElement>(null);
    useEffect(() => { void refreshAccount(); }, []);

    const photos = story.photos.filter(p => p.on);
    const reading = busy.has('read');
    const mustDescribe = photos.length > 0 && !needsAnswer(story) && !!providers && !minorsAllowed(providers, 'text') && !photos.some(p => maySend(story, p.id));
    const usePhotos = photos.length > 0 && !mustDescribe;
    const hasCast = story.cast.length > 0;
    const recent = (items || []).filter(i => i.id !== draft.id).slice(0, 4);
    const pictures = picturesNeeded(story), price = picturePrice(providers);
    const missing = !story.premise.trim() && !photos.length ? 'Write a line or add a photo to start.'
        : usePhotos && needsAnswer(story) ? 'Say whether anyone in the photos is under 18.' : '';

    const start = async () => {
        // Ready-made ideas already know who and where, so nothing has to be asked of an AI service yet
        if (!usePhotos && hasCast && story.places.length) return begin('cast');
        if (!account) return signIn();
        if (usePhotos) { if (await findCast(draft, providers)) begin('cast'); return; }
        begin('cast');
        if (story.premise.trim()) void suggestCast(draft);
    };
    const take = (idea: Idea) => {
        draft.update(s => applyIdea(s, idea));
        top.current?.scrollIntoView({ block: 'start' });
        top.current?.querySelector('textarea')?.focus({ preventScroll: true });
    };

    const prose = isShortStory(story);
    const set = (change: Partial<typeof story>) => draft.update(s => ({ ...s, ...change }));

    return (
        <main ref={top} className="desk">
            <div className="work">
                <section className="stack maker" aria-label="New story">
                    <h1 className="display">New story</h1>
                    <label className="field">What happens in it?
                        <textarea rows={3} maxLength={4000} value={story.premise} placeholder={SAMPLE.premise} onChange={e => set({ premise: e.target.value })} />
                    </label>
                    {hasCast && <p className="with"><span>With {story.cast.map(c => c.name || 'someone').join(', ')}{story.places[0]?.name && `, at ${story.places[0].name}`}.</span>
                        <button type="button" className="link" onClick={() => set({ title: '', cast: [], places: [] })}>Choose someone else</button></p>}
                    <div className="formats" role="group" aria-label="Tell it as">
                        <button type="button" aria-pressed={formatOf(story) === 'story'} onClick={() => draft.update(s => inFormat(s, 'story'))}><ReadIcon /><span><strong>Short story</strong><span>Words to read, with pictures between them</span></span></button>
                        <button type="button" aria-pressed={formatOf(story) === 'picture-book'} onClick={() => draft.update(s => inFormat(s, 'picture-book'))}><BookIcon /><span><strong>Picture book</strong><span>A picture on every page, and a few words</span></span></button>
                        <button type="button" aria-pressed={!prose} onClick={() => draft.update(s => inFormat(s, 'comic'))}><PageIcon panels={6} /><span><strong>Comic</strong><span>Drawn panels with speech bubbles</span></span></button>
                    </div>
                    <div className={`lengths ${prose ? 'of-three' : ''}`} role="group" aria-label="Length">
                        {prose ? (Object.entries(lengthsOf(story)) as [StoryLength, ReturnType<typeof lengthsOf>[StoryLength]][]).map(([id, size]) => (
                            <button key={id} type="button" aria-pressed={lengthId(story) === id} onClick={() => set({ length: id })}>
                                <span><strong>{size.name}</strong><span>{story.pictureBook ? `About ${size.words} words` : `${size.words.toLocaleString('en-US')} words, ${size.pictures} pictures`}</span><span>{picturesNeeded({ ...story, length: id }) * price} tokens</span></span>
                            </button>
                        )) : PANEL_COUNTS.map(n => (
                            <button key={n} type="button" aria-pressed={story.panelCount === n} onClick={() => set({ panelCount: n })}>
                                <PageIcon panels={n} /><span><strong>{n} panels</strong><span>{picturesNeeded({ ...story, panelCount: n }) * price} tokens</span></span>
                            </button>
                        ))}
                        {picker(story.photos.length ? 'Add more photos' : 'Add photos', 'photo-drop')}
                    </div>
                    <PhotoTray session={draft} story={story} />
                    {note && <p className="notice" role="status">{note}</p>}
                    {story.photos.length > 0 && <Under18 session={draft} story={story} />}
                    {mustDescribe && <p className="notice">Someone in every photo is under 18, so your photos stay on this device and the cast is made from your words.</p>}
                </section>

                {recent.length > 0 && (
                    <section className="stack">
                        <div className="heading"><h2>Open a story</h2><button type="button" className="link" onClick={showAll}>All my stories</button></div>
                        <ul className="comics">{recent.map(c => <ComicCard key={c.id} comic={c} open={open} />)}</ul>
                    </section>
                )}
                <Characters session={draft} view={view} account={account} />
                <section className="stack">
                    <div className="heading"><h2>Start from an idea</h2><p className="quiet">Each one fills in the story, the cast, the place and the style. Change anything.</p></div>
                    <div className="ideas">
                        {IDEAS.map(idea => (
                            <button key={idea.id} type="button" className="idea" onClick={() => take(idea)}>
                                <img src={idea.art} alt={idea.alt} width="640" height="480" loading="lazy" />
                                <strong>{idea.title}</strong><span>{idea.genre}</span>
                            </button>
                        ))}
                    </div>
                </section>
            </div>
            <aside className="settings" aria-label="Look of the new story">
                <div className="settings-body">
                    <h2>Picture style</h2>
                    <StylePicker value={story.artStyle} onPick={artStyle => set({ artStyle })} />
                    <fieldset className="choice"><legend>Mood</legend>
                        <div className="chips">{MOODS.map(mood => <button key={mood} type="button" className="chip" aria-pressed={story.mood === mood} onClick={() => set({ mood: story.mood === mood ? '' : mood })}>{mood}</button>)}</div>
                    </fieldset>
                    <StoryOptions session={draft} view={view} dashboard>
                        <Service job="image" label="Drawn by" providers={providers} changed={() => redraw(n => n + 1)} />
                        <Service job="text" label="Written by" providers={providers} changed={() => redraw(n => n + 1)} />
                    </StoryOptions>
                </div>
                <div className="settings-foot start">
                    <Problem error={errors.read} signIn={signIn} />
                    <p className="cost"><span>About {pictures} pictures</span><strong>{pictures * price} tokens</strong></p>
                    <button type="button" className="btn main big" disabled={!!missing || reading} onClick={() => { void start(); }}>{reading ? 'Looking through your photos' : `Start the ${nameOf(story)}`}</button>
                    <p className="quiet" role="status">{missing || (account ? 'You approve the people before anything else is drawn.' : 'You’ll sign in first, and this draft stays here.')}</p>
                </div>
            </aside>
        </main>
    );
};

/** A page of words with a picture in it */
const BookIcon: React.FC = () => (
    <svg width="40" height="44" viewBox="0 0 40 44" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="4" width="32" height="36" rx="2" /><path d="M4 28h32M10 34h20M9 23l7-9 6 7 4-4 5 6" />
    </svg>
);
const ReadIcon: React.FC = () => (
    <svg aria-hidden="true" width="46" height="62" viewBox="0 0 46 62" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="1" y="1" width="44" height="60" /><rect x="7" y="19" width="32" height="18" /><path d="M7 8h32M7 13h24M7 43h32M7 48h32M7 53h18" />
    </svg>
);

/** A page, or two for the longer comics, split into panels */
const PageIcon: React.FC<{ panels: number }> = ({ panels }) => {
    const rows = panels > 12 ? panels / 4 : [1, 2, 2, 1].slice(0, panels === 4 ? 3 : 4).map(n => panels === 4 || panels === 6 ? n : panels / 4);
    const each = Array.isArray(rows) ? rows : Array<number>(rows).fill(4), h = 60 / each.length;
    return (
        <svg aria-hidden="true" width="46" height="62" viewBox="0 0 46 62" fill="none" stroke="currentColor" strokeWidth="1.5">
            {each.flatMap((n, r) => Array.from({ length: n }, (_, i) => <rect key={`${r}-${i}`} x={1 + i * 45 / n} y={1 + r * h} width={45 / n - 2.5} height={h - 2.5} />))}
        </svg>
    );
};
