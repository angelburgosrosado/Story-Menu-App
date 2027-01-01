/** The opening: the name of the lead in letters as wide as the page, standing behind their head, and the form that starts the story. */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { FREE_TOKENS } from '../checkoutPrices';
import { LEAD, lineFor, World, WORLDS } from './worlds';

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

interface Props { world: World; onWorld: (world: World) => void; signedIn: boolean; onStart: (premise: string) => void }

export const Stage: React.FC<Props> = ({ world, onWorld, signedIn, onStart }) => {
    const [name, setName] = useState(LEAD);
    /** Their own words. Until they change the line, it follows the name and the story. */
    const [own, setOwn] = useState<string | null>(null);
    const shown = name.trim() || LEAD;
    const { box, letters } = useFit(shown);

    return (
        <section className="stage" aria-label="Start a story">
            <div className="poster">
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
            </div>
            <div className="console">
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
            </div>
        </section>
    );
};
