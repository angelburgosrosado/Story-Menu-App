/** A finished short story, as readers see it: a cover that fills the screen, then the words with the pictures between them. */
import './prose.css';
import React, { useEffect, useRef, useState } from 'react';
import { StoredPicture } from './ComicPage';
import { pagesOf } from './bookPages';
import { fictionNote, titleFont } from './titleFonts';
import type { PublicBlock, PublicStory } from './types';

const SIZES = [16, 17.5, 19, 21, 24, 28];
const KEPT = 'story_menu_reading';
const kept = (): { size: number; night: boolean } => {
    try {
        const saved = JSON.parse(localStorage.getItem(KEPT) || '{}');
        return { size: SIZES.includes(saved?.size) ? saved.size : 19, night: saved?.night === true };
    } catch { return { size: 19, night: false }; }
};

/** Words that stand beside a picture. About as many letters as it takes to reach the picture's foot. */
const BESIDE = 900;
/** Puts each small picture together with the words that run beside it */
export const flows = (blocks: PublicBlock[]): PublicBlock[][] => {
    const groups: PublicBlock[][] = [];
    let room = 0;
    for (const block of blocks) {
        if (room > 0 && block.kind === 'text') { groups[groups.length - 1].push(block); room -= block.text.length; continue; }
        groups.push([block]);
        room = block.kind === 'picture' && block.beside ? BESIDE : 0;
    }
    return groups;
};

interface Props {
    story: PublicStory;
    load: (id: string) => Promise<Blob | null>;
    /** On a page of the Studio, instead of filling the window */
    inside?: boolean;
    children?: React.ReactNode;
}

export const ProsePage: React.FC<Props> = ({ story, load, inside, children }) => {
    const [{ size, night }, setLook] = useState(kept);
    const page = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);
    const { blocks, titleStyle, realPeople, pictureBook } = story.prose!;
    const look = (change: Partial<{ size: number; night: boolean }>) => {
        const next = { size, night, ...change };
        setLook(next);
        try { localStorage.setItem(KEPT, JSON.stringify(next)); } catch { /* storage is off, so it lasts until the page closes */ }
    };
    const step = (by: -1 | 1) => look({ size: SIZES[SIZES.indexOf(size) + by] ?? size });

    useEffect(() => {
        const read = () => {
            const box = page.current?.getBoundingClientRect();
            if (!box || !bar.current) return;
            const part = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - window.innerHeight)));
            bar.current.style.width = `${part * 100}%`;
        };
        read();
        window.addEventListener('scroll', read, { passive: true });
        window.addEventListener('resize', read);
        return () => { window.removeEventListener('scroll', read); window.removeEventListener('resize', read); };
    }, []);

    const first = blocks.find(b => b.kind === 'text');
    const block = (b: PublicBlock) => b.kind === 'picture'
        ? <figure key={b.id} className={b.beside ? 'pp-beside' : 'pp-wide'}><StoredPicture load={load} id={b.picture!} alt={b.text} /></figure>
        : b.kind === 'gap' ? <div key={b.id} className="pp-gap" role="separator" />
            : <p key={b.id} dir="auto" className={b.kind === 'line' ? 'pp-line' : b === first && b === blocks[0] ? 'pp-first' : undefined}>{b.text}</p>;

    return (
        <div ref={page} className={`prose-page ${pictureBook ? 'is-book' : ''} ${inside ? 'is-inside' : ''} ${realPeople ? 'has-real' : ''}`} data-night={night || undefined} style={{ ...titleFont(titleStyle), '--size': `${size}px` } as React.CSSProperties}>
            <header className={`pp-cover ${story.front ? '' : 'is-plain'}`}>
                {story.front && <StoredPicture load={load} id={story.front.picture} alt={story.front.description} />}
                <div><h1 dir="auto">{story.title || 'A story'}</h1>{story.front?.line && <p dir="auto">{story.front.line}</p>}</div>
            </header>
            <div className="pp-bar" lang="en">
                <div>
                    <span dir="auto" lang={story.language}>{story.title}</span>
                    <button type="button" aria-label="Smaller words" disabled={size === SIZES[0]} onClick={() => step(-1)}>A−</button>
                    <button type="button" aria-label="Larger words" disabled={size === SIZES[SIZES.length - 1]} onClick={() => step(1)}>A+</button>
                    <button type="button" aria-pressed={night} onClick={() => look({ night: !night })}>Night</button>
                </div>
                <i aria-hidden="true"><b ref={bar} /></i>
            </div>
            <article className="pp-words">
                {pictureBook ? pagesOf<PublicBlock>(blocks).map((page, i) => (
                    <section key={(page.picture || page.words[0])?.id || i} className="pp-page">
                        {page.picture && <figure><StoredPicture load={load} id={page.picture.picture!} alt={page.picture.text} /></figure>}
                        {page.words.length > 0 && <div>{page.words.map(b => <p key={b.id} dir="auto" className={b.kind === 'line' ? 'pp-line' : undefined}>{b.text}</p>)}</div>}
                    </section>
                )) : flows(blocks).map(group => group.length > 1 ? <div key={group[0].id} className="pp-flow">{group.map(block)}</div> : block(group[0]))}
            </article>
            <footer className="pp-end">
                {realPeople && <p dir="auto">{fictionNote(story.language)}</p>}
                {children}
            </footer>
        </div>
    );
};
