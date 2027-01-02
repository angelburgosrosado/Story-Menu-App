/** The opening: the name of the lead in letters as wide as the page, standing behind their head, and the form that starts the story. */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { FREE_TOKENS } from '../checkoutPrices';
import { Host, HOSTS_SHOWN, SAMPLE_TOPIC } from './hosts';
import { LEAD, lineFor, World, WORLDS } from './worlds';

export type Side = 'story' | 'news';
const SIDES: [Side, string][] = [['story', 'Tell a story'], ['news', 'Explain the news']];

/** Makes the letters as large as the width allows, and never taller than the sky above the head */
const useFit = (words: string) => {
    const box = useRef<HTMLDivElement>(null), letters = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const fit = () => {
            const room = box.current?.clientWidth, span = letters.current;
            if (!room || !span) return;
            span.style.fontSize = '100px';
            const size = 100 * room / (span.offsetWidth || room);
            span.style.fontSize = `min(${size.toFixed(1)}px, var(--tallest))`;
        };
        fit();
        // The letters change width once their typeface has arrived
        let gone = false;
        void document.fonts?.ready.then(() => { if (!gone) fit(); });
        const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
        if (box.current) watch?.observe(box.current);
        return () => { gone = true; watch?.disconnect(); };
    }, [words]);
    return { box, letters };
};

interface Props { side: Side; onSide: (side: Side) => void; world: World; onWorld: (world: World) => void; signedIn: boolean; onStart: (premise: string) => void }

export const Stage: React.FC<Props> = ({ side, onSide, world, onWorld, signedIn, onStart }) => {
    const [name, setName] = useState(LEAD);
    /** Their own words. Until they change the line, it follows the name and the story. */
    const [own, setOwn] = useState<string | null>(null);
    const [host, setHost] = useState<Host>(HOSTS_SHOWN[0]);
    const [topic, setTopic] = useState(SAMPLE_TOPIC);
    const news = side === 'news';
    const shown = news ? host.letters : name.trim() || LEAD;
    const { box, letters } = useFit(shown);

    return (
        <section className="stage" aria-label={news ? 'Start a news short' : 'Start a story'}>
            {news ? <div className="poster">
                <div className="name" ref={box} aria-hidden="true" key={`${host.id}-name`}><p>Today’s news, with</p><span ref={letters}>{shown}</span></div>
                <img key={host.id} className="in-front host" src={`/site/host-${host.id}.webp`} width="768" height="1024" alt={`A drawing of ${host.alt}`} />
            </div> : <div className="poster">
                <picture key={`${world.id}-back`} className="behind">
                    <source media="(max-width: 760px)" srcSet={`/site/${world.id}-phone.webp`} width="764" height="900" />
                    <img src={`/site/${world.id}.webp`} width="1885" height="1060" fetchPriority="high" alt={`A drawing of a woman with dark curls and a mustard coat. Behind her is ${world.alt}.`} />
                </picture>
                <div className="name" ref={box} aria-hidden="true" key={`${world.id}-name`}>
                    <p>{world.title}</p>
                    <span ref={letters}>{shown}</span>
                </div>
                {/* The same woman without the background, so she stands in front of the letters */}
                <img key={`${world.id}-front`} className="in-front" src={`/site/${world.id}-front.webp`} width="764" height="900" alt="" />
            </div>}
            <div className="console">
                <div className="sides" role="group" aria-label="What to make">
                    {SIDES.map(([id, label]) => <button key={id} type="button" aria-pressed={id === side} onClick={() => onSide(id)}>{label}</button>)}
                </div>
                {news ? <>
                    <div className="say">
                        <h1>Pick today’s news. <span>Post it in four cards.</span></h1>
                        <p>Story.Menu finds the facts and their sources. You tick the ones to use, and it writes and draws the cards.</p>
                        <div className="worlds" role="group" aria-label="Who presents it">
                            {HOSTS_SHOWN.map(h => <button key={h.id} type="button" aria-pressed={h === host} onClick={() => setHost(h)}>
                                <img className="host" src={`/site/host-${h.id}.webp`} width="768" height="1024" alt="" /><span>{h.name}</span></button>)}
                        </div>
                    </div>
                    <form className="topic" onSubmit={e => { e.preventDefault(); onStart(topic.trim()); }}>
                        <label className="what-happens">What’s the news?
                            <textarea rows={2} maxLength={500} value={topic} onChange={e => setTopic(e.target.value)} onFocus={e => e.target.select()} /></label>
                        <p className="hint">A topic or a link to an article. Or leave it empty and choose from today’s list in the Studio.</p>
                        <div className="go">
                            <button type="submit" className="btn main big">Start this news short</button>
                            {!signedIn && <p>{FREE_TOKENS} free tokens when you confirm your email. No card needed.</p>}
                        </div>
                    </form>
                </> : <>
                <div className="say">
                    <h1>Write one line. <span>Get the whole story.</span></h1>
                    <p>Story.Menu writes it, draws it and keeps every face the same, as a short story, a picture book or a comic.</p>
                    <div className="worlds" role="group" aria-label="A story to start from">
                        {WORLDS.map(w => <button key={w.id} type="button" aria-pressed={w.id === world.id} onClick={() => { setOwn(null); onWorld(w); }}>
                            <img src={`/site/${w.id}-phone.webp`} width="764" height="900" alt="" /><span>{w.name}</span></button>)}
                    </div>
                </div>
                <form onSubmit={e => { e.preventDefault(); onStart((own ?? lineFor(world, name)).trim()); }}>
                    <label className="who-leads">Who is it about?
                        <input type="text" value={name} maxLength={24} autoComplete="off" onChange={e => setName(e.target.value)} onFocus={e => e.target.select()} /></label>
                    <label className="what-happens">What happens?
                        <textarea rows={3} maxLength={2000} value={own ?? lineFor(world, name)} onChange={e => setOwn(e.target.value)} /></label>
                    <div className="go">
                        <button type="submit" className="btn main big">Start this story</button>
                        {!signedIn && <p>{FREE_TOKENS} free tokens when you confirm your email. No card needed.</p>}
                    </div>
                </form>
                </>}
            </div>
        </section>
    );
};
