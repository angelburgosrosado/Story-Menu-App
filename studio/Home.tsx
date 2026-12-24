/** The dashboard: say what happens, choose how it looks, and start. Everything here fills in a draft that becomes the comic. */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { calculateTokenCost } from '../pricingIntelligence';
import { Account, refreshAccount } from './account';
import { getChoices, Job, Providers, setChoice } from './api';
import { Characters } from './Characters';
import { ComicCard, useComics } from './comics';
import { applyIdea, Idea, IDEAS, SAMPLE } from './ideas';
import { findCast, minorsAllowed, suggestCast } from './make';
import { styleArt, StoryOptions, StyleGallery } from './Options';
import { Problem } from './parts';
import { PhotoTray, Under18, usePhotoPicker } from './PhotoTray';
import type { Session } from './session';
import { picturesNeeded } from './story';
import type { Step } from './types';

const picturePrice = (providers: Providers | null): number => {
    const ready = (providers?.image || []).filter(p => p.configured);
    const service = ready.find(p => p.id === getChoices().image) || ready.find(p => p.default);
    return calculateTokenCost(service?.id === 'openai' ? 'gpt-image-2.6-flare' : 'flux-3.1-image');
};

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
    showSample: () => void;
    showAll: () => void;
}

export const Home: React.FC<Props> = ({ draft, account, providers, begin, open, signIn, showSample, showAll }) => {
    const view = useSyncExternalStore(draft.subscribe, draft.getView);
    const { story, busy, errors } = view;
    const { note, picker } = usePhotoPicker(draft, story);
    const { items } = useComics(account);
    const [, redraw] = useState(0);
    const top = useRef<HTMLElement>(null);
    useEffect(() => { void refreshAccount(); }, []);

    const photos = story.photos.filter(p => p.on);
    const reading = busy.has('read');
    const mustDescribe = !!story.minors && !!providers && !minorsAllowed(providers, 'text');
    const usePhotos = photos.length > 0 && !mustDescribe;
    const hasCast = story.cast.length > 0;
    const recent = (items || []).filter(i => i.id !== draft.id).slice(0, 4);
    const pictures = picturesNeeded(story);
    const missing = !story.premise.trim() && !photos.length ? 'Write a line or add a photo to start.'
        : usePhotos && story.minors === null ? 'Say whether anyone in the photos is under 18.' : '';

    const start = async () => {
        // Ready-made ideas already know who and where, so nothing has to be asked of an AI service yet
        if (!usePhotos && hasCast && story.places.length) return begin('cast');
        if (!account) return signIn();
        if (usePhotos) { if (await findCast(draft)) begin('cast'); return; }
        begin('cast');
        if (story.premise.trim()) void suggestCast(draft);
    };
    const take = (idea: Idea) => {
        draft.update(s => applyIdea(s, idea));
        top.current?.scrollIntoView({ block: 'start' });
        top.current?.querySelector('textarea')?.focus({ preventScroll: true });
    };

    return (
        <main ref={top}>
            <h1 className="display small">Make a comic</h1>
            <section className="card flush maker" aria-label="New comic">
                <div className="maker-words">
                    <label className="field">What happens in it?
                        <textarea rows={4} maxLength={4000} value={story.premise} placeholder={SAMPLE.premise} onChange={e => draft.update(s => ({ ...s, premise: e.target.value }))} />
                    </label>
                    {hasCast && <p className="with"><span>With {story.cast.map(c => c.name || 'someone').join(', ')}{story.places[0]?.name && `, at ${story.places[0].name}`}.</span>
                        <button type="button" className="link" onClick={() => draft.update(s => ({ ...s, title: '', cast: [], places: [] }))}>Choose someone else</button></p>}
                    <PhotoTray session={draft} photos={story.photos} />
                    {note && <p className="notice" role="status">{note}</p>}
                    <div className="buttons">{picker(story.photos.length ? 'Add more photos' : 'Add photos', '')}<span className="quiet">Of the people and places, if you have them.</span></div>
                    <Characters session={draft} view={view} account={account} />
                    {story.photos.length > 0 && <Under18 session={draft} minors={story.minors} />}
                    {mustDescribe && photos.length > 0 && <p className="notice">None of the connected AI services may see photos of children yet, so your photos stay on this device and the cast is made from your words.</p>}
                </div>
                <figure className="maker-look">
                    <img src={styleArt(story.artStyle)} alt={`A sample panel in the style ${story.artStyle}`} width="640" height="480" />
                    <figcaption>{story.artStyle}</figcaption>
                </figure>
                <div className="maker-options">
                    <StoryOptions session={draft} view={view}>
                        <Service job="image" label="Drawn by" providers={providers} changed={() => redraw(n => n + 1)} />
                        <Service job="text" label="Written by" providers={providers} changed={() => redraw(n => n + 1)} />
                    </StoryOptions>
                </div>
                <div className="maker-go">
                    <Problem error={errors.read} signIn={signIn} />
                    <button type="button" className="btn main big" disabled={!!missing || reading} onClick={() => { void start(); }}>{reading ? 'Looking through your photos' : 'Start the comic'}</button>
                    <span role="status">{missing || `About ${pictures} pictures, ${pictures * picturePrice(providers)} tokens. You approve the cast before anything else is drawn.`}{!missing && !account && ' You’ll sign in first, and this draft stays here.'}</span>
                </div>
            </section>

            {recent.length > 0 && (
                <section className="stack">
                    <div className="heading"><h2>Carry on with</h2><button type="button" className="link" onClick={showAll}>All my comics</button></div>
                    <ul className="comics">{recent.map(c => <ComicCard key={c.id} comic={c} open={open} />)}</ul>
                </section>
            )}

            <section className="stack">
                <div className="heading"><h2>Pick a picture style</h2><p className="quiet">The same scene, drawn by the app in each style.</p></div>
                <StyleGallery value={story.artStyle} onPick={artStyle => draft.update(s => ({ ...s, artStyle }))} />
            </section>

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

            <section className="card flush sample">
                <img src={SAMPLE.art} alt={SAMPLE.alt} loading="lazy" />
                <div className="card-body"><h2>Read one first</h2><p>“{SAMPLE.title}” is a short comic made here, start to finish.</p><div><button type="button" className="btn" onClick={showSample}>Read the sample comic</button></div></div>
            </section>
        </main>
    );
};
