/** The start page: say what happens, choose how it looks, and start. Everything here fills in a draft that becomes the story or the comic. */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isCartoonOnly, portraitOf } from '../publicPeople';
import { Account, refreshAccount } from './account';
import { getChoices, Job, Providers, setChoice } from './api';
import { Characters } from './Characters';
import { ComicCard, useComics } from './comics';
import { applyIdea, Idea, IDEAS, SAMPLE } from './ideas';
import { findCast, minorsAllowed, suggestCast } from './make';
import { NewsOptions, NewsStage, PRICE, useToday } from './NewsScreens';
import { lookUpFacts } from './newsJobs';
import { SatireNote, styleArt, StoryOptions, StyleStrip } from './Options';
import { Problem } from './parts';
import { PhotoTray, Under18, usePhotoPicker } from './PhotoTray';
import type { Session } from './session';
import { ART_STYLES, inFormat, maySend, isSatire, isShortStory, formatOf, isNews, lengthId, lengthsOf, MOODS, nameOf, needsAnswer, PANEL_COUNTS, picturesNeeded, styleOf } from './story';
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

const KINDS = [
    { id: 'story', name: 'Short story', about: 'Words to read, with pictures between them', art: '/studio/kinds/story.webp' },
    { id: 'picture-book', name: 'Picture book', about: 'A picture on every page, and a few words', art: '/studio/kinds/book.webp' },
    { id: 'comic', name: 'Comic', about: 'Drawn panels with speech bubbles', art: '/studio/kinds/comic.webp' },
    { id: 'news', name: 'News short', about: 'Today’s news on four cards to post', art: '/studio/kinds/news.webp' },
] as const;

interface Props {
    draft: Session;
    account: Account | null;
    providers: Providers | null;
    /** Turns the draft into the open comic and shows it at a step */
    begin: (step: Step) => void;
    open: (id: string) => void;
    signIn: () => void;
    go: (page: 'mine' | 'people' | 'styles') => void;
}

export const Home: React.FC<Props> = ({ draft, account, providers, begin, open, signIn, go }) => {
    const view = useSyncExternalStore(draft.subscribe, draft.getView);
    const { story, busy, errors } = view;
    const { note, picker } = usePhotoPicker(draft, story);
    const { items } = useComics(account);
    const [, redraw] = useState(0);
    const [more, setMore] = useState(false);
    const options = useRef<HTMLElement>(null);
    useEffect(() => { if (more) options.current?.scrollIntoView({ block: 'nearest' }); }, [more]);
    const top = useRef<HTMLElement>(null);
    useEffect(() => { void refreshAccount(); }, []);

    const photos = story.photos.filter(p => p.on);
    const reading = busy.has('read');
    const mustDescribe = photos.length > 0 && !needsAnswer(story) && !!providers && !minorsAllowed(providers, 'text') && !photos.some(p => maySend(story, p.id));
    const usePhotos = photos.length > 0 && !mustDescribe;
    const hasCast = story.cast.length > 0;
    const recent = (items || []).filter(i => i.id !== draft.id).slice(0, 4);
    const pictures = picturesNeeded(story), price = picturePrice(providers, story);
    const missing = isNews(story) ? (story.premise.trim().length < 3 ? 'Pick a story or type a topic to start.' : '') : !story.premise.trim() && !photos.length ? 'Write a line or add a photo to start.'
        : usePhotos && needsAnswer(story) ? 'Say whether anyone in the photos is under 18.' : '';

    const start = async () => {
        if (news) { if (!account) return signIn(); begin('facts'); void lookUpFacts(draft); return; }
        // Ready-made ideas already know who and where, so nothing has to be asked of an AI service yet
        if (!usePhotos && hasCast && story.places.length) return begin('cast');
        if (!account) return signIn();
        if (usePhotos) { if (await findCast(draft, providers)) begin('cast'); return; }
        begin('cast');
        if (story.premise.trim()) void suggestCast(draft, providers);
    };
    const take = (idea: Idea) => {
        draft.update(s => applyIdea(s, idea));
        top.current?.scrollIntoView({ block: 'start' });
        top.current?.querySelector('textarea')?.focus({ preventScroll: true });
    };

    const satire = isSatire(story), cartoon = story.cast.find(c => isCartoonOnly(c.figure))?.figure;
    const prose = isShortStory(story), news = isNews(story);
    const { today, loading } = useToday(account, news);
    // Someone can arrive here from a news short while the site has them switched off
    const off = news && today?.on === false;
    useEffect(() => { if (off) draft.update(s => inFormat(s, 'story')); }, [off, draft]);
    const kinds = KINDS.filter(k => k.id !== 'news' || news || today?.on);
    const set = (change: Partial<typeof story>) => draft.update(s => ({ ...s, ...change }));

    const sizes = lengthsOf(story), size = sizes[lengthId(story)];
    return (
        <main ref={top} className="new-story">
            {news ? <NewsStage session={draft} view={view} today={today} loading={loading} /> : <section className="stage" aria-label="New story">
                <div className="stage-words">
                    <h1 className="display" id="what-happens">What happens?</h1>
                    <textarea aria-labelledby="what-happens" rows={4} dir="auto" maxLength={4000} value={story.premise} placeholder={SAMPLE.premise} onChange={e => set({ premise: e.target.value })} />
                    {hasCast && <p className="with"><span>With {story.cast.map(c => c.name || 'someone').join(', ')}{story.places[0]?.name && `, at ${story.places[0].name}`}.</span>
                        <button type="button" className="link" onClick={() => set({ title: '', cast: [], places: [] })}>Choose someone else</button></p>}
                    <div className="buttons">
                        {picker(story.photos.length ? 'Add more photos' : 'Add photos', '')}
                        <button type="button" className="btn" onClick={() => go('people')}>Add a character</button>
                    </div>
                </div>
                <div className="stage-art">
                    <img src={cartoon ? portraitOf(cartoon) : styleArt(story.artStyle)} alt={cartoon ? 'A sample satire cartoon' : `A sample picture in the style ${story.artStyle}`} width="640" height="480" style={cartoon ? { objectPosition: '50% 20%' } : undefined} />
                    <div>
                        <p><strong className="display">{styleOf(story)}</strong>{!satire && <button type="button" className="link" onClick={() => go('styles')}>All {Object.keys(ART_STYLES).length} styles</button>}</p>
                        {!satire && <StyleStrip value={story.artStyle} onPick={artStyle => set({ artStyle })} />}
                    </div>
                </div>
            </section>}
            {satire && !news && <SatireNote story={story} />}
            {!news && (story.photos.length > 0 || note) && <section className="stack your-photos" aria-label="Your photos">
                <PhotoTray session={draft} story={story} />
                {note && <p className="notice" role="status">{note}</p>}
                {story.photos.length > 0 && <Under18 session={draft} story={story} />}
                {mustDescribe && <p className="notice">Someone in every photo is under 18, so your photos stay on this device and the cast is made from your words.</p>}
            </section>}
            <div className={`kinds ${kinds.length > 3 ? 'four' : ''}`} role="group" aria-label="Tell it as">
                {kinds.map(k => (
                    <button key={k.id} type="button" aria-pressed={formatOf(story) === k.id} onClick={() => draft.update(s => inFormat(s, k.id))}>
                        <img src={k.art} alt="" width="360" height="440" /><span><strong className="display">{k.name}</strong><span>{k.about}</span></span>
                    </button>
                ))}
            </div>
            {news && <NewsOptions session={draft} view={view} />}
            {more && !news && <section ref={options} id="story-options" className="stack story-options" aria-label="Mood and language">
                <fieldset className="choice"><legend>Mood</legend>
                    <div className="chips">{MOODS.map(mood => <button key={mood} type="button" className="chip" aria-pressed={story.mood === mood} onClick={() => set({ mood: story.mood === mood ? '' : mood })}>{mood}</button>)}</div>
                </fieldset>
                <StoryOptions session={draft} view={view} dashboard>
                    <Service job="image" label="Drawn by" providers={providers} changed={() => redraw(n => n + 1)} />
                    <Service job="text" label="Written by" providers={providers} changed={() => redraw(n => n + 1)} />
                </StoryOptions>
            </section>}
            <div className="start-bar">
                {news ? <p className="how-long"><strong>4 cards to swipe</strong></p> : <div className="how-long">
                    <div className="sizes" role="group" aria-label={prose ? 'Length' : 'Length, in panels'}>
                        {prose ? (Object.keys(sizes) as StoryLength[]).map(id => <button key={id} type="button" aria-pressed={lengthId(story) === id} onClick={() => set({ length: id })}>{sizes[id].name}</button>)
                            : PANEL_COUNTS.map(n => <button key={n} type="button" aria-label={`${n} panels`} aria-pressed={story.panelCount === n} onClick={() => set({ panelCount: n })}>{n}</button>)}
                    </div>
                    <p className="quiet">{!prose ? 'panels' : story.pictureBook ? `About ${size.words} words` : `${size.words.toLocaleString('en-US')} words, ${size.pictures} pictures`}</p>
                    <button type="button" className="btn" aria-expanded={more} aria-controls="story-options" onClick={() => setMore(!more)}>Mood and language</button>
                </div>}
                <div className="start">
                    <Problem error={errors.read} signIn={signIn} />
                    <p><strong>{news ? PRICE.facts + PRICE.cards + price : pictures * price} tokens</strong><span className="quiet" role="status">{missing || (account ? news ? `${PRICE.facts} now, the rest after you check the facts` : 'You approve the people first' : 'You’ll sign in first, and this draft stays here')}</span></p>
                    <button type="button" className="btn main big" disabled={!!missing || reading} onClick={() => { void start(); }}>{reading ? 'Looking through your photos' : news ? 'Get the facts' : `Start the ${nameOf(story)}`}</button>
                </div>
            </div>
            <div className="work">
                {recent.length > 0 && (
                    <section className="stack">
                        <div className="heading"><h2>Open a story</h2><button type="button" className="link" onClick={() => go('mine')}>All my stories</button></div>
                        <ul className="comics">{recent.map(c => <ComicCard key={c.id} comic={c} open={open} />)}</ul>
                    </section>
                )}
                {!news && <Characters session={draft} view={view} account={account} />}
                {!news && <section className="stack">
                    <div className="heading"><h2>Start from an idea</h2><p className="quiet">Each one fills in the story, the cast, the place and the style. Change anything.</p></div>
                    <div className="ideas">
                        {IDEAS.map(idea => (
                            <button key={idea.id} type="button" className="idea" onClick={() => take(idea)}>
                                <img src={idea.art} alt={idea.alt} width="640" height="480" loading="lazy" />
                                <strong>{idea.title}</strong><span>{idea.genre}</span>
                            </button>
                        ))}
                    </div>
                </section>}
            </div>
        </main>
    );
};
