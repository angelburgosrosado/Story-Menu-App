/** The Studio: photos in, a finished comic out, one step at a time. */
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import '@fontsource/comic-neue/700.css';
import './studio.css';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAccount } from './account';
import { AiServices } from './AiServices';
import { ApiError, getProviders, Providers } from './api';
import { BoardStep } from './BoardStep';
import { CastStep } from './CastStep';
import { DrawStep } from './DrawStep';
import { MyComics } from './MyComics';
import { Problem, ScreenProps } from './parts';
import { PhotosStep } from './PhotosStep';
import { SaveState, Session } from './session';
import { ShareStep } from './ShareStep';
import type { Step } from './types';

const STEPS: { id: Step; name: string; screen: React.FC<ScreenProps> }[] = [
    { id: 'photos', name: 'Photos', screen: PhotosStep }, { id: 'cast', name: 'Cast', screen: CastStep }, { id: 'board', name: 'Storyboard', screen: BoardStep },
    { id: 'draw', name: 'Draw', screen: DrawStep }, { id: 'share', name: 'Share', screen: ShareStep },
];
type Page = Step | 'ai' | 'mine';

const CURRENT = 'story_menu_current_comic';
const recall = (): { id?: string; step?: Step } => { try { return JSON.parse(localStorage.getItem(CURRENT) || '{}') || {}; } catch { return {}; } };

const SAVE_TEXT: Record<SaveState, string> = {
    device: 'Saved on this device', saving: 'Saving', saved: 'Saved to your account', waiting: 'Saved on this device. Trying your account again soon', conflict: 'Not saved to your account', failed: 'Not saved',
};

export const Studio: React.FC<{ onNavigate: (view: string) => void }> = ({ onNavigate }) => {
    const account = useAccount();
    const [session, setSession] = useState<Session | null>(null);
    const [page, setPage] = useState<Page>(() => recall().step || 'photos');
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
            setPage('photos');
        }
        setSession(next);
        void next.tidy();
        return next;
    }, []);

    // Opens the last comic once it is known who is here, and lets go of it when someone else signs in
    useEffect(() => {
        if (account === undefined) return;
        const who = account?.id ?? null, before = lastAccount.current;
        lastAccount.current = who;
        if (before === who) return;
        if (before) { setPage('photos'); void show(undefined); } else if (before === undefined) void show(recall().id);
    }, [account, show]);

    const loadProviders = useCallback(() => {
        setProvidersFailed(false);
        getProviders().then(setProviders, () => setProvidersFailed(true));
    }, []);
    useEffect(loadProviders, [loadProviders]);

    useEffect(() => {
        if (session) localStorage.setItem(CURRENT, JSON.stringify({ id: session.id, step: STEPS.some(s => s.id === page) ? page : recall().step }));
    }, [session, page]);

    const signIn = () => onNavigate('login');

    return (
        <div className="studio">
            <header className="bar">
                <div>
                    <button type="button" className="brand display" onClick={() => onNavigate('home')}>Story.Menu</button>
                    <nav className="steps" aria-label="Story steps">
                        {STEPS.map(s => <button key={s.id} type="button" className="tab" aria-current={page === s.id ? 'step' : undefined} onClick={() => go(s.id)}>{s.name}</button>)}
                    </nav>
                    <nav className="more" aria-label="Your Studio">
                        <button type="button" className="tab" aria-current={page === 'mine' ? 'page' : undefined} onClick={() => go('mine')}>My comics</button>
                        <button type="button" className="tab" aria-current={page === 'ai' ? 'page' : undefined} onClick={() => go('ai')}>AI services</button>
                        {account === null && <button type="button" className="tab" onClick={signIn}>Sign in</button>}
                    </nav>
                </div>
            </header>
            {error && <div className="strip"><Problem error={error} /></div>}
            {page === 'ai' ? <AiServices providers={providers} failed={providersFailed} retry={loadProviders} />
                : page === 'mine' && account !== undefined ? <MyComics account={account} signIn={signIn} openClassic={() => onNavigate('classic')}
                    open={id => { void show(id).then(s => go(s.story.panels.some(p => p.picture) ? 'draw' : s.story.panels.length ? 'board' : s.story.cast.length ? 'cast' : 'photos')); }}
                    create={() => { void show(undefined).then(() => go('photos')); }} deleted={id => { if (session?.id === id) void show(undefined); }} />
                    : session && account !== undefined ? <Open key={session.id} page={page} session={session} account={account} providers={providers} go={go} signIn={signIn} />
                        : <main aria-busy="true"><p role="status">Opening your Studio</p></main>}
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
