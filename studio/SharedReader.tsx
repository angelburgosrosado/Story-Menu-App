/** What someone sees when they open a reading link. No sign-in, and nothing but the comic. */
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/comic-neue/700.css';
import '@fontsource/bowlby-one';
import './studio.css';
import './reader.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ApiError, shared } from './api';
import { ReaderPages } from './Choice';
import { Lettering, StoredPicture } from './ComicPage';
import { Cover } from './Covers';
import { CreditLine } from './CreditLine';
import { NewsPage } from './NewsPage';
import { ProsePage } from './ProsePage';
import { MAKE_NEWS } from '../homeIdea';
import { ShareLink } from './ShareLink';
import { fictionNote } from './titleFonts';
import type { Path, PublicPanel, PublicStory } from './types';

export const SharedReader: React.FC<{ token: string }> = ({ token }) => {
    const [story, setStory] = useState<PublicStory | null>(null);
    const [error, setError] = useState<ApiError>();
    const [reading, setReading] = useState<string | null>(null);
    const [soundFailed, setSoundFailed] = useState(false);
    const player = useRef<HTMLAudioElement | null>(null);
    const turn = useRef(0);
    const load = useCallback((id: string) => shared.file(token, id), [token]);

    const open = useCallback(() => { setError(undefined); shared.get(token).then(setStory, setError); }, [token]);
    useEffect(open, [open]);
    const stop = useCallback(() => { turn.current++; player.current?.pause(); setReading(null); }, []);
    useEffect(() => stop, [stop]);

    /** Reads up to the question and waits there. Picking an answer goes on with that ending. */
    const waiting = useRef(false);
    const readAloud = async (path?: Path) => {
        waiting.current = false;
        const mine = ++turn.current;
        setSoundFailed(false);
        // One player, started by the click, so phones allow the panels after the first one too
        const audio = player.current ??= new Audio();
        try {
            for (const panel of story!.panels) {
                if (!panel.narration || panel.path !== path) continue;
                const blob = await load(panel.narration);
                if (mine !== turn.current) return;
                setReading(panel.id);
                const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                document.getElementById(`panel-${panel.id}`)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
                const url = URL.createObjectURL(blob);
                try {
                    await new Promise<void>((resolve, reject) => {
                        audio.onended = () => resolve();
                        audio.onpause = () => { if (mine !== turn.current) resolve(); };
                        audio.onerror = () => reject(new Error('sound'));
                        audio.src = url;
                        audio.play().catch(reject);
                    });
                } finally { URL.revokeObjectURL(url); }
                if (mine !== turn.current) return;
            }
            waiting.current = !!story!.choice;
        } catch { if (mine === turn.current) setSoundFailed(true); }
        if (mine === turn.current) setReading(null);
    };

    if (story?.news) return (
        <div lang={story.language}>
            <Helmet><title>{`${story.title} | Story.Menu`}</title><meta name="robots" content="noindex" /></Helmet>
            <main><NewsPage story={story} token={token} load={load}><CreditLine credit={story.credit} /><ShareLink title={story.title} /><div className="make-yours" lang="en" dir="ltr"><p>Made with <a href="/">Story.Menu</a>. Turn today’s news into cards like these.</p><a href={MAKE_NEWS}>Make your own</a></div></NewsPage></main>
        </div>
    );

    if (story?.prose) return (
        <div lang={story.language}>
            <Helmet><title>{story.title ? `${story.title} | Story.Menu` : 'Story.Menu'}</title><meta name="robots" content="noindex" /></Helmet>
            <main><ProsePage story={story} load={load}><CreditLine credit={story.credit} /><ShareLink title={story.title} /><p lang="en">Made with <a href="/">Story.Menu</a></p></ProsePage></main>
        </div>
    );

    return (
        <div className="studio pop reader" lang={story?.language}>
            <Helmet><title>{story?.title ? `${story.title} | Story.Menu` : 'Story.Menu'}</title><meta name="robots" content="noindex" /></Helmet>
            <main>
                {error ? (
                    <div className="intro" lang="en"><h1 className="display small">{error.status === 404 ? 'This story isn’t here' : 'This story didn’t load'}</h1>
                        <p>{error.status === 404 ? 'The link may have been turned off. Ask the person who sent it for a new one.' : error.message}</p>
                        {error.status !== 404 && <div><button type="button" className="btn main" onClick={open}>Try again</button></div>}</div>
                ) : !story ? <p role="status">Opening the story</p> : <>
                    <div className="reader-top">
                        <h1 className="display" dir="auto">{story.title || 'A comic'}</h1>
                        {story.panels.some(p => p.narration) && <button type="button" className="btn main" lang="en" onClick={() => reading ? stop() : void readAloud()}>{reading ? 'Stop reading' : 'Read aloud (AI voice)'}</button>}
                    </div>
                    {soundFailed && <p className="notice" role="alert" lang="en">The narrator couldn’t be played.</p>}
                    {story.front && <Cover kind="front" load={load} picture={story.front.picture} alt={story.front.description} title={story.title} line={story.front.line} />}
                    {story.panels.length ? <ReaderPages panels={story.panels} choice={story.choice} onPick={path => { const goOn = waiting.current || !!reading; if (reading) stop(); if (goOn) void readAloud(path); }}
                        after={story.back && <Cover kind="back" load={load} picture={story.back.picture} alt={story.back.description} title={story.title} line={story.back.line} />} render={(p: PublicPanel) => (
                        <div id={`panel-${p.id}`} className={`comic-panel ${reading === p.id ? 'is-read' : ''}`}><StoredPicture load={load} id={p.picture} alt={p.description} /><Lettering words={p} /></div>
                    )} /> : <p lang="en">Nothing has been drawn yet. Come back soon.</p>}
                </>}
                {story?.realPeople && <p className="fiction" dir="auto">{fictionNote(story.language)}</p>}
                {!!story?.panels.length && <div className="made"><CreditLine credit={story.credit} /><ShareLink title={story.title} className="btn main" /></div>}
                <p className="made" lang="en">Made with <a href="/">Story.Menu</a></p>
            </main>
        </div>
    );
};
