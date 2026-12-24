/** The Studio: a dashboard to start from, then photos or an idea in and a finished comic out, one step at a time. */
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import '@fontsource/comic-neue/700.css';
import './studio.css';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { takeIdea } from '../homeIdea';
import { useAccount } from './account';
import { AiServices } from './AiServices';
import { ApiError, getProviders, Providers } from './api';
import { BoardStep } from './BoardStep';
import { CastStep } from './CastStep';
import { DrawStep } from './DrawStep';
import { Home } from './Home';
import { applyIdea, SAMPLE } from './ideas';
import { MyComics } from './MyComics';
import { Problem, ScreenProps } from './parts';
import { PhotosStep } from './PhotosStep';
import { Sample } from './Sample';
import { SaveState, Session } from './session';
import { ShareStep } from './ShareStep';
import { ART_STYLES, progressOf } from './story';
import type { Step } from './types';

const STEPS: { id: Step; name: string; screen: React.FC<ScreenProps> }[] = [
    { id: 'photos', name: 'Photos', screen: PhotosStep }, { id: 'cast', name: 'Cast', screen: CastStep }, { id: 'board', name: 'Storyboard', screen: BoardStep },
    { id: 'draw', name: 'Draw', screen: DrawStep }, { id: 'share', name: 'Share', screen: ShareStep },
];
type Hub = 'start' | 'mine' | 'sample' | 'ai';
type Page = Step | Hub;
const HUBS: { id: Hub; name: string }[] = [{ id: 'start', name: 'Home' }, { id: 'mine', name: 'My comics' }, { id: 'sample', name: 'Sample comic' }, { id: 'ai', name: 'AI services' }];

const CURRENT = 'story_menu_current_comic';
const recall = (): { id?: string; step?: Step } => { try { return JSON.parse(localStorage.getItem(CURRENT) || '{}') || {}; } catch { return {}; } };
/** The page this tab was on, so a reload or a sign-in comes back to it. A new visit starts on the dashboard. */
const PAGE = 'story_menu_page';
const lastPage = (): Page => { const saved = sessionStorage.getItem(PAGE); return [...HUBS, ...STEPS].find(p => p.id === saved)?.id || 'start'; };
const DRAFT = 'story_menu_draft';

const SAVE_TEXT: Record<SaveState, string> = {
    device: 'Saved on this device', saving: 'Saving', saved: 'Saved to your account', waiting: 'Saved on this device. Trying your account again soon', conflict: 'Not saved to your account', failed: 'Not saved',
};

export const Studio: React.FC<{ onNavigate: (view: string) => void }> = ({ onNavigate }) => {
    const account = useAccount();
    const [session, setSession] = useState<Session | null>(null);
    const [page, setPage] = useState<Page>(lastPage);
    const [draft, setDraft] = useState<Session | null>(null);
    const [providers, setProviders] = useState<Providers | null>(null);
    const [providersFailed, setProvidersFailed] = useState(false);
    const [error, setError] = useState<ApiError>();
    const lastAccount = useRef<string | null | undefined>(undefined);

    const go = useCallback((next: Page) => { setPage(next); window.scrollTo(0, 0); }, []);
    const show = useCallback(async (id: string | undefined) => {
        let next: Session;
        try {
            next = id ? await Session.load(id) : Session.create();
            setError(undefined);
        } catch (e) {
            if (e instanceof ApiError && e.status !== 404 && e.status !== 401) setError(e);
            next = Session.create();
            setPage(now => STEPS.some(s => s.id === now) ? 'start' : now);
        }
        setSession(next);
        void next.tidy();
        return next;
    }, []);

    /** The comic being set up on the dashboard. It becomes a real one when it is started. */
    const newDraft = useCallback((session = Session.create()) => { localStorage.setItem(DRAFT, session.id); setDraft(session); return session; }, []);
    const recallDraft = useCallback(async () => {
        const id = localStorage.getItem(DRAFT);
        const saved = id && id !== recall().id ? await Session.load(id).catch(() => null) : null;
        const idea = takeIdea();
        // A line from the homepage is a new story. The draft it replaces stays in My comics.
        const draft = newDraft(saved && !saved.story.panels.length && !idea?.premise ? saved : undefined);
        if (idea) draft.update(s => ({ ...s, premise: idea.premise || s.premise, artStyle: idea.artStyle && idea.artStyle in ART_STYLES ? idea.artStyle : s.artStyle }));
    }, [newDraft]);

    // Opens the last comic once it is known who is here, and lets go of it when someone else signs in
    useEffect(() => {
        if (account === undefined) return;
        const who = account?.id ?? null, before = lastAccount.current;
        lastAccount.current = who;
        if (before === who) return;
        if (before) { setPage('start'); newDraft(); void show(undefined); } else if (before === undefined) { void show(recall().id); void recallDraft(); }
    }, [account, show, newDraft, recallDraft]);

    const loadProviders = useCallback(() => {
        setProvidersFailed(false);
        getProviders().then(setProviders, () => setProvidersFailed(true));
    }, []);
    useEffect(loadProviders, [loadProviders]);

    useEffect(() => {
        if (session) localStorage.setItem(CURRENT, JSON.stringify({ id: session.id, step: STEPS.some(s => s.id === page) ? page : recall().step }));
    }, [session, page]);

    useEffect(() => { sessionStorage.setItem(PAGE, page); }, [page]);

    const signIn = () => onNavigate('login');
    const open = (id: string) => { void show(id).then(s => go(progressOf(s.story).step)); };
    const begin = (step: Step) => { if (draft) setSession(draft); newDraft(); go(step); };
    const inComic = STEPS.some(s => s.id === page);
    const tokens = account && <p className="tokens"><strong>{account.tokens} tokens</strong><span>{account.plan} plan</span></p>;

    return (
        <div className={`studio ${inComic ? '' : 'hub'}`}>
            <header className="bar">
                <div>
                    <button type="button" className="brand display" onClick={() => onNavigate('home')}>Story.Menu</button>
                    {inComic && <nav className="steps" aria-label="Story steps">
                        {STEPS.map(s => <button key={s.id} type="button" className="tab" aria-current={page === s.id ? 'step' : undefined} onClick={() => go(s.id)}>{s.name}</button>)}
                    </nav>}
                    <nav className="more" aria-label="Your Studio">
                        {HUBS.filter(h => !inComic || h.id !== 'sample').map(h => <button key={h.id} type="button" className="tab" aria-current={page === h.id ? 'page' : undefined} onClick={() => go(h.id)}>{h.name}</button>)}
                        {account === null && <button type="button" className="tab" onClick={signIn}>Sign in</button>}
                    </nav>
                    {!inComic && account && <div className="account">{tokens}<button type="button" className="link" onClick={() => onNavigate('classic')}>Plans and earlier comics</button></div>}
                </div>
            </header>
            <div className="screen">
                {error && <div className="strip"><Problem error={error} /></div>}
                {page === 'ai' ? <AiServices providers={providers} failed={providersFailed} retry={loadProviders} />
                    : page === 'sample' ? <Sample use={() => { draft?.update(s => applyIdea(s, SAMPLE)); go('start'); }} />
                        : page === 'mine' && account !== undefined ? <MyComics account={account} signIn={signIn} openClassic={() => onNavigate('classic')} open={open} create={() => go('start')}
                            deleted={id => { if (session?.id === id) void show(undefined); if (draft?.id === id) newDraft(); }} />
                            : page === 'start' && draft && account !== undefined ? <Home key={draft.id} draft={draft} account={account} providers={providers} begin={begin} open={open} signIn={signIn} showSample={() => go('sample')} showAll={() => go('mine')} />
                                : inComic && session && account !== undefined ? <Open key={session.id} page={page} session={session} account={account} providers={providers} go={go} signIn={signIn} />
                                    : <main aria-busy="true"><p role="status">Opening your Studio</p></main>}
            </div>
        </div>
    );
};

const Open: React.FC<Omit<ScreenProps, 'view'> & { page: Page }> = ({ page, ...props }) => {
    const view = useSyncExternalStore(props.session.subscribe, props.session.getView);
    const Screen = (STEPS.find(s => s.id === page) || STEPS[0]).screen;
    const unsaved = view.save === 'saving' || view.save === 'failed';
    useEffect(() => {
        if (!unsaved && !view.busy.size) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [unsaved, view.busy.size]);
    return (
        <>
            {view.save === 'conflict' && <div className="strip"><div className="notice" role="alert"><p>This comic was changed on another device too. Which version do you want to keep?</p>
                <span className="buttons"><button type="button" className="btn" onClick={() => { void props.session.resolveConflict('this'); }}>Keep this one</button><button type="button" className="btn" onClick={() => { void props.session.resolveConflict('other'); }}>Use the other one</button></span></div></div>}
            {view.saveNote && <div className="strip"><p className="notice" role="status">{view.saveNote}</p></div>}
            <Screen {...props} view={view} />
            <p className="save-state" role="status">{SAVE_TEXT[view.save]}</p>
        </>
    );
};
