/** The Studio: a page to start from, then photos or an idea in and a finished comic out, one step at a time. */
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/comic-neue/700.css';
import './studio.css';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FREE_TOKENS } from '../checkoutPrices';
import { ConfirmEmail } from '../ConfirmEmail';
import { takeIdea } from '../homeIdea';
import { Account, refreshAccount, signOut, useAccount } from './account';
import { AccountPage } from './AccountPage';
import { AgeGate } from './AgeGate';
import { AiServices } from './AiServices';
import { ApiError, getProviders, Providers } from './api';
import { PLANS_EVENT } from './billing';
import { BoardStep } from './BoardStep';
import { CastStep } from './CastStep';
import { Characters } from './Characters';
import { downloadPdf } from './download';
import { DrawStep } from './DrawStep';
import { Drop } from './Drop';
import { Home } from './Home';
import { applyIdea, SAMPLE } from './ideas';
import { Icon } from './Icon';
import { collectDrawings } from './make';
import { MyComics } from './MyComics';
import { SatireNote, StyleGallery } from './Options';
import { Problem, ScreenProps } from './parts';
import { PublicPeople } from './PublicPeople';
import { Plans } from './Plans';
import { PhotosStep } from './PhotosStep';
import { CardsStep, FactsStep, NewsShare, TopicStep } from './NewsScreens';
import { Sample } from './Sample';
import { SaveState, Session, syncAll } from './session';
import { ShareStep } from './ShareStep';
import { StoryShare } from './StoryShare';
import { WriteStep } from './WriteStep';
import { ART_STYLES, formatOf, inFormat, isNews, isSatire, isShortStory, nameOf, progressOf, styleOf } from './story';
import type { Step, Story } from './types';

const STEPS: { id: Step; name: string; screen: React.FC<ScreenProps> }[] = [
    { id: 'photos', name: 'Photos', screen: PhotosStep }, { id: 'cast', name: 'Cast', screen: CastStep }, { id: 'board', name: 'Storyboard', screen: BoardStep },
    { id: 'draw', name: 'Draw', screen: DrawStep }, { id: 'share', name: 'Share', screen: ShareStep },
];
/** A short story is written and drawn on one page */
const STORY_STEPS: typeof STEPS = [
    { id: 'photos', name: 'Photos', screen: PhotosStep }, { id: 'cast', name: 'People', screen: CastStep }, { id: 'write', name: 'Story', screen: WriteStep }, { id: 'share', name: 'Share', screen: StoryShare },
];
const NEWS_STEPS: typeof STEPS = [
    { id: 'topic', name: 'News', screen: TopicStep }, { id: 'facts', name: 'Facts', screen: FactsStep }, { id: 'cards', name: 'Cards', screen: CardsStep }, { id: 'share', name: 'Share', screen: NewsShare },
];
const stepsOf = (story: Story): typeof STEPS => isNews(story) ? NEWS_STEPS : isShortStory(story) ? STORY_STEPS : STEPS;
const ALL_STEPS = [...STEPS, ...STORY_STEPS, ...NEWS_STEPS];
const isStep = (page: Page): page is Step => ALL_STEPS.some(s => s.id === page);
/** The step to show. The page this tab was on may belong to the other kind of story. */
const stepOf = (story: Story, page: Page) => {
    const steps = stepsOf(story);
    return steps.find(s => s.id === page) || steps.find(s => s.id === (isNews(story) ? progressOf(story).step : isShortStory(story) ? 'write' : 'board'))!;
};
type Hub = 'start' | 'mine' | 'people' | 'styles' | 'sample' | 'ai' | 'plans' | 'account';
type Page = Step | Hub;
/** The first ones are in the bar. The rest are under More, and on a small screen all of them are. */
const HUBS: { id: Hub; name: string; inBar?: boolean }[] = [
    { id: 'start', name: 'New story', inBar: true }, { id: 'mine', name: 'My stories', inBar: true }, { id: 'people', name: 'Characters', inBar: true }, { id: 'styles', name: 'Styles', inBar: true },
    { id: 'sample', name: 'Sample comic' }, { id: 'ai', name: 'AI services' }, { id: 'plans', name: 'Plans and tokens' }, { id: 'account', name: 'Account' },
];

/** The stories worked on last, kept in this browser. The title of the open one lists the others. */
interface Tab { id: string; title: string }
const TABS = 'story_menu_tabs', MAX_TABS = 4;
const savedTabs = (): Tab[] => { try { const tabs = JSON.parse(localStorage.getItem(TABS) || '[]'); return Array.isArray(tabs) ? tabs.filter(t => typeof t?.id === 'string' && typeof t.title === 'string').slice(0, MAX_TABS) : []; } catch { return []; } };
const tabTitle = (s: Story) => s.title.trim() || s.premise.trim().slice(0, 40) || 'New story';

const CURRENT = 'story_menu_current_comic';
const recall = (): { id?: string; step?: Step } => { try { return JSON.parse(localStorage.getItem(CURRENT) || '{}') || {}; } catch { return {}; } };
/** The page this tab was on, so a reload or a sign-in comes back to it. A new visit starts on the dashboard. */
const PAGE = 'story_menu_page';
const lastPage = (): Page => { const saved = sessionStorage.getItem(PAGE); return [...HUBS, ...ALL_STEPS].find(p => p.id === saved)?.id || 'start'; };
const DRAFT = 'story_menu_draft';

const SAVE_TEXT: Record<SaveState, string> = {
    device: 'Saved on this device', saving: 'Saving', saved: 'Saved to your account', waiting: 'Saved on this device. Trying your account again soon', conflict: 'Not saved to your account', failed: 'Not saved',
};

export const Studio: React.FC<{ onNavigate: (view: string) => void }> = ({ onNavigate }) => <AgeGate onNavigate={onNavigate}><Rooms onNavigate={onNavigate} /></AgeGate>;

const Rooms: React.FC<{ onNavigate: (view: string) => void }> = ({ onNavigate }) => {
    const account = useAccount();
    const [session, setSession] = useState<Session | null>(null);
    const [page, setPage] = useState<Page>(lastPage);
    const [draft, setDraft] = useState<Session | null>(null);
    const [providers, setProviders] = useState<Providers | null>(null);
    const [providersFailed, setProvidersFailed] = useState(false);
    const [error, setError] = useState<ApiError>();
    const [tabs, setTabs] = useState(savedTabs);
    const lastAccount = useRef<string | null | undefined>(undefined);

    useEffect(() => { localStorage.setItem(TABS, JSON.stringify(tabs)); }, [tabs]);
    const closeTab = useCallback((id: string) => setTabs(all => all.filter(t => t.id !== id)), []);
    const keepTab = useCallback((id: string, title: string) => setTabs(all => all.some(t => t.id === id) ? all.map(t => t.id === id ? { id, title } : t) : [...all, { id, title }].slice(-MAX_TABS)), []);
    const go = useCallback((next: Page) => { setPage(next); window.scrollTo(0, 0); }, []);
    const show = useCallback(async (id: string | undefined) => {
        let next: Session;
        try {
            next = id ? await Session.load(id) : Session.create();
            setError(undefined);
        } catch (e) {
            if (e instanceof ApiError && e.status !== 404 && e.status !== 401) setError(e);
            if (id) closeTab(id);
            next = Session.create();
            setPage(now => isStep(now) ? 'start' : now);
        }
        setSession(next);
        void next.tidy();
        return next;
    }, [closeTab]);

    /** The comic being set up on the dashboard. It becomes a real one when it is started. */
    const newDraft = useCallback((session = Session.create('story')) => { localStorage.setItem(DRAFT, session.id); setDraft(session); return session; }, []);
    const recallDraft = useCallback(async () => {
        const id = localStorage.getItem(DRAFT);
        const saved = id && id !== recall().id ? await Session.load(id).catch(() => null) : null;
        const idea = takeIdea();
        // A line from the homepage is a new story. The draft it replaces stays in My stories.
        const draft = newDraft(saved && !saved.story.panels.length && !saved.story.prose?.length && !idea?.premise ? saved : undefined);
        if (idea) draft.update(old => { const s = inFormat(old, idea.format || formatOf(old)); return { ...s, premise: idea.premise || s.premise, artStyle: idea.artStyle && idea.artStyle in ART_STYLES ? idea.artStyle : s.artStyle }; });
    }, [newDraft]);

    // Opens the last comic once it is known who is here, and lets go of it when someone else signs in
    useEffect(() => {
        if (account === undefined) return;
        const who = account?.id ?? null, before = lastAccount.current;
        lastAccount.current = who;
        if (before === who) return;
        if (before) { setTabs([]); setPage('start'); newDraft(); void show(undefined); } else if (before === undefined) { void show(recall().id); void recallDraft(); }
    }, [account, show, newDraft, recallDraft]);

    useEffect(() => {
        const plans = () => go('plans');
        window.addEventListener(PLANS_EVENT, plans);
        return () => window.removeEventListener(PLANS_EVENT, plans);
    }, [go]);

    const loadProviders = useCallback(() => {
        setProvidersFailed(false);
        getProviders().then(setProviders, () => setProvidersFailed(true));
    }, []);
    useEffect(loadProviders, [loadProviders]);

    useEffect(() => {
        if (session) localStorage.setItem(CURRENT, JSON.stringify({ id: session.id, step: isStep(page) ? page : recall().step }));
    }, [session, page]);

    useEffect(() => { sessionStorage.setItem(PAGE, page); }, [page]);

    // A drawing that was on its way when the phone locked, the page closed or the connection dropped
    const signedIn = !!account;
    useEffect(() => {
        if (!session || !signedIn) return;
        const collect = () => { if (document.visibilityState === 'visible') void collectDrawings(session); };
        collect();
        window.addEventListener('online', collect);
        document.addEventListener('visibilitychange', collect);
        return () => { window.removeEventListener('online', collect); document.removeEventListener('visibilitychange', collect); };
    }, [session, signedIn]);

    const signIn = () => onNavigate('login');
    const [leaving, setLeaving] = useState(false);
    const [gone, setGone] = useState(false);
    const leave = async () => {
        setLeaving(true); setError(undefined);
        try {
            // A slow connection doesn't keep anyone signed in: what isn't sent stays in this browser
            await Promise.race([syncAll(), new Promise(resolve => setTimeout(resolve, 8000))]);
            await signOut();
        } catch (e: any) { setError(new ApiError(`You are still signed in. ${e.message}`, 0, 'failed')); window.scrollTo(0, 0); }
        setLeaving(false);
    };
    const open = (id: string) => { void show(id).then(s => { if (s.id === id) go(progressOf(s.story).step); else go('start'); }); };
    const begin = (step: Step) => { if (draft) setSession(draft); newDraft(); go(step); };
    const inComic = isStep(page);
    const openTab = (id: string) => { if (session?.id === id) go(recall().step || progressOf(session.story).step); else open(id); };
    const drop = (id: string) => { closeTab(id); if (session?.id === id) void show(undefined); if (draft?.id === id) newDraft(); };

    return (
        <div className={`studio ${inComic ? 'making' : 'hub'}`}>
            <header className="bar">
                <button type="button" className="brand display" onClick={() => onNavigate('home')}>Story.Menu</button>
                <nav className="menu" aria-label="Your Studio">
                    {HUBS.filter(h => h.inBar).map(h => <button key={h.id} type="button" aria-current={page === h.id ? 'page' : undefined} onClick={() => go(h.id)}>{h.name}</button>)}
                </nav>
                <div className="me">
                    {account ? <button type="button" className="tokens" title="Plans and tokens" onClick={() => go('plans')}>{account.tokens} tokens</button>
                        : account === null && <button type="button" className="btn" onClick={signIn}>Sign in</button>}
                    <Drop className="more" disabled={leaving} label={leaving ? 'Signing out' : <><span className="wide-only">More</span><span className="small-only">Menu</span></>}>
                        {HUBS.filter(h => account || h.id !== 'account').map(h => <li key={h.id} className={h.inBar ? 'small-only' : ''}><button type="button" aria-current={page === h.id ? 'page' : undefined} onClick={() => go(h.id)}>{h.name}</button></li>)}
                        {account && <li><button type="button" onClick={() => { void leave(); }}>Sign out</button></li>}
                    </Drop>
                    {account && <button type="button" className="who" title="Your account" aria-label={`Your account, ${account.name}`} onClick={() => go('account')}>{[...account.name.trim()][0]?.toUpperCase() || <Icon name="account" />}</button>}
                </div>
            </header>
            <div className="screen">
                {gone && !account && <div className="strip"><p className="notice" role="status">Your account is deleted, with everything saved in it.</p></div>}
                {account?.confirm && <ConfirmStrip account={account} />}
                {error && <div className="strip"><Problem error={error} /></div>}
                {page === 'ai' ? <AiServices providers={providers} failed={providersFailed} retry={loadProviders} />
                    : page === 'plans' && account !== undefined ? <Plans account={account} signIn={signIn} />
                    : page === 'account' && account !== undefined ? <AccountPage key={account?.id} account={account} signIn={signIn} signOut={() => { void leave(); }} showPlans={() => go('plans')} deleted={() => setGone(true)} />
                    : page === 'sample' ? <Sample use={() => { draft?.update(s => ({ ...applyIdea(s, SAMPLE), format: 'comic' })); go('start'); }} />
                        : page === 'mine' && account !== undefined ? <MyComics account={account} signIn={signIn} open={open} create={() => go('start')} deleted={drop} />
                            : (page === 'people' || page === 'styles') && draft && account !== undefined ? <Shelf key={draft.id} page={page} draft={draft} account={account} providers={providers} done={() => go('start')} />
                                : page === 'start' && draft && account !== undefined ? <Home key={draft.id} draft={draft} account={account} providers={providers} begin={begin} open={open} signIn={signIn} go={go} />
                                    : inComic && session && account !== undefined ? <Open key={session.id} page={page} session={session} account={account} providers={providers} go={go} signIn={signIn} keepTab={keepTab} others={tabs.filter(t => t.id !== session.id)} openTab={openTab} showAll={() => go('mine')} />
                                        : <main aria-busy="true"><p role="status">Opening your Studio</p></main>}
            </div>
        </div>
    );
};

/** For a new account: the free tokens wait until its email address is confirmed */
const ConfirmStrip: React.FC<{ account: Account }> = ({ account }) => {
    const [asked, setAsked] = useState(false);
    return (
        <div className="strip"><section className="notice confirm-email" aria-label="Confirm your email">
            <p><strong>Confirm your email to get your {FREE_TOKENS} free tokens.</strong></p>
            {asked ? <ConfirmEmail email={account.email} onDone={() => undefined} /> : <button type="button" className="btn main" onClick={() => setAsked(true)}>Email me a code</button>}
        </section></div>
    );
};

/** Everyone drawn so far, or every picture style, to put into the new comic */
const Shelf: React.FC<{ page: 'people' | 'styles'; draft: Session; account: Account | null; providers: Providers | null; done: () => void }> = ({ page, draft, account, providers, done }) => {
    const view = useSyncExternalStore(draft.subscribe, draft.getView);
    const { cast, artStyle } = view.story;
    const names = cast.map(c => c.name || 'someone').join(', ');
    return page === 'people' ? (
        <main>
            <div className="intro"><h1 className="display small">Characters</h1><p>Pick who should be in the new story: someone you have drawn before, or a public person from history or today.</p></div>
            {cast.length > 0 && <div className="picked"><p>In the new story: {names}</p><button type="button" className="btn main" onClick={done}>Go on with the new story</button></div>}
            <Characters session={draft} view={view} account={account} everyone empty={!cast.length && <p>None of your own yet. They show up here as soon as a cast is drawn in one of your stories.</p>} />
            <PublicPeople session={draft} view={view} providers={providers} everyone />
        </main>
    ) : (
        <main>
            <div className="intro"><h1 className="display small">Styles</h1><p>The same scene, drawn by the app in each style.</p></div>
            <div className="picked"><p>For the new story: {styleOf(view.story)}</p><button type="button" className="btn main" onClick={done}>Go on with the new story</button></div>
            {isSatire(view.story) && <SatireNote story={view.story} />}
            <StyleGallery value={artStyle} onPick={style => draft.update(s => ({ ...s, artStyle: style }))} />
        </main>
    );
};

const Open: React.FC<Omit<ScreenProps, 'view'> & { page: Page; keepTab: (id: string, title: string) => void; others: Tab[]; openTab: (id: string) => void; showAll: () => void }> = ({ page, keepTab, others, openTab, showAll, ...props }) => {
    const [bar, setBar] = useState<HTMLElement | null>(null);
    const view = useSyncExternalStore(props.session.subscribe, props.session.getView);
    const { session, go } = props, { story, busy } = view;
    const { id: step, screen: Screen } = stepOf(story, page);
    const title = tabTitle(story), drawn = isShortStory(story) ? !!story.prose?.length : story.panels.some(p => p.picture);
    useEffect(() => keepTab(session.id, title), [keepTab, session.id, title]);
    const unsaved = view.save === 'saving' || view.save === 'failed';
    useEffect(() => {
        if (!unsaved && !view.busy.size) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [unsaved, view.busy.size]);
    // Drawing costs tokens, so the balance in the bar is asked for again after each job
    const working = useRef(false);
    useEffect(() => {
        if (working.current && !busy.size && props.account) void refreshAccount();
        working.current = busy.size > 0;
    }, [busy, props.account]);
    return (
        <>
            <div className="toolbar">
                <h1 className="story-name"><Drop name={`${title}. Open another story`} label={<span dir="auto">{title}</span>}>
                    {others.map(t => <li key={t.id}><button type="button" dir="auto" onClick={() => openTab(t.id)}>{t.title}</button></li>)}
                    <li><button type="button" onClick={showAll}>All my stories</button></li>
                </Drop></h1>
                <p className="save-state" role="status">{SAVE_TEXT[view.save]}</p>
                <nav className="steps" aria-label="Story steps">
                    {stepsOf(story).map(s => <button key={s.id} type="button" aria-current={step === s.id ? 'step' : undefined} onClick={() => go(s.id)}>{s.name}</button>)}
                </nav>
                <div className="group">
                    <button type="button" className="tool" title="Undo" aria-label="Undo" disabled={!view.canUndo} onClick={session.undo}><Icon name="undo" /></button>
                    <button type="button" className="tool" title="Redo" aria-label="Redo" disabled={!view.canRedo} onClick={session.redo}><Icon name="redo" /></button>
                </div>
                {step !== 'share' && !isNews(story) && <button type="button" className="btn read-it" disabled={!drawn} onClick={() => go('share')}>Read it</button>}
                {!isNews(story) && <button type="button" className="btn" disabled={!drawn || busy.has('pdf')} onClick={() => { void downloadPdf(session, props.account); }}>{busy.has('pdf') ? 'Making the PDF' : 'Export PDF'}</button>}
                <span className="next" ref={setBar} />
            </div>
            {step !== 'share' && view.errors.pdf && <div className="strip"><Problem error={view.errors.pdf} /></div>}
            {view.save === 'conflict' && <div className="strip"><div className="notice" role="alert"><p>This {nameOf(story)} was changed on another device too. Which version do you want to keep?</p>
                <span className="buttons"><button type="button" className="btn" onClick={() => { void props.session.resolveConflict('this'); }}>Keep this one</button><button type="button" className="btn" onClick={() => { void props.session.resolveConflict('other'); }}>Use the other one</button></span></div></div>}
            {view.saveNote && <div className="strip"><p className="notice" role="status">{view.saveNote}</p></div>}
            <Screen {...props} view={view} bar={bar} />
        </>
    );
};
