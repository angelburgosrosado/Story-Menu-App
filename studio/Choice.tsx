/** The moment the reader chooses, and the pages on either side of it. */
import React, { useEffect, useRef, useState } from 'react';
import { ComicPage } from './ComicPage';
import { PATHS, sectionsOf } from './story';
import type { Path, ReaderChoice } from './types';

/** Every page at once, for the person making the comic. Each ending is under the answer that leads to it. */
export function AllPaths<T extends { id: string; shot: string; path?: Path }>({ panels, choice, page, children }: { panels: T[]; choice?: ReaderChoice; page: (panels: T[]) => React.ReactNode; children?: React.ReactNode }) {
    return (
        <>
            {sectionsOf(panels).map(({ path, panels: part }) => (
                <React.Fragment key={path || 'start'}>
                    {path === PATHS[0] && children}
                    {path && choice && <h2 className="path-name">If they choose <span dir="auto">“{choice.options[path] || (path === 'a' ? 'the first answer' : 'the second answer')}”</span></h2>}
                    {page(part)}
                </React.Fragment>
            ))}
        </>
    );
}

interface Props<T> { panels: T[]; choice: ReaderChoice | null; render: (panel: T) => React.ReactNode; after?: React.ReactNode; onPick?: (path: Path) => void }
/** The comic as a reader gets it: it stops at the question, and goes on with the ending they pick */
export function ReaderPages<T extends { id: string; shot: string; path?: Path }>({ panels, choice, render, after, onPick }: Props<T>) {
    const [picked, setPicked] = useState<Path | null>(null);
    const ending = useRef<HTMLElement>(null);
    useEffect(() => {
        if (!picked) return;
        ending.current?.focus({ preventScroll: true });
        ending.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, [picked]);

    if (!choice) return <><ComicPage panels={panels} render={render} />{after}</>;
    const other: Path = picked === 'a' ? 'b' : 'a';
    const pick = (path: Path) => { setPicked(path); onPick?.(path); };
    return (
        <>
            <ComicPage panels={panels.filter(p => !p.path)} render={render} />
            <section className="crossroads">
                <h2 dir="auto">{choice.question}</h2>
                <div>{PATHS.map(path => <button key={path} type="button" className="btn big" aria-pressed={picked === path} dir="auto" onClick={() => pick(path)}>{choice.options[path]}</button>)}</div>
            </section>
            {picked && (
                <section key={picked} ref={ending} tabIndex={-1} className="ending" aria-label={choice.options[picked]}>
                    <ComicPage panels={panels.filter(p => p.path === picked)} render={render} />
                    <div className="crossroads"><p lang="en">There is another way this could go.</p>
                        <div><button type="button" className="btn" dir="auto" onClick={() => pick(other)}>{choice.options[other]}</button></div></div>
                </section>
            )}
            {picked && after}
        </>
    );
}
