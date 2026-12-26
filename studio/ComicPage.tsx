/** The finished page: panels in rows, with the words laid on top of the art. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { holdWords, moveWords, Placed, placeWords, tailShape, Words } from './lettering';
import { pageRows } from './story';

/** Loads a stored picture or sound and gives an address the page can show. null means it cannot be found. */
export const useFile = (load: (id: string) => Promise<Blob | null>, id: string | null | undefined): string | null | undefined => {
    const [state, setState] = useState<{ id: string; url: string | null }>();
    useEffect(() => {
        if (!id) return;
        let url: string | null = null, gone = false;
        load(id).catch(() => null).then(blob => {
            if (gone) return;
            url = blob && URL.createObjectURL(blob);
            setState({ id, url });
        });
        return () => { gone = true; if (url) URL.revokeObjectURL(url); };
    }, [load, id]);
    return state && state.id === id ? state.url : undefined;
};

let pen: CanvasRenderingContext2D | null | undefined;
const measure = (text: string, size: number): number => {
    pen ??= document.createElement('canvas').getContext('2d');
    if (!pen) return text.length * size * 0.5;
    pen.font = `700 ${size}px "Comic Neue", "Comic Sans MS", sans-serif`;
    return pen.measureText(text).width;
};

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const NUDGE = 0.02; // of the panel's width, five times as much with Shift

/** Lets the person move the boxes. `active` is the selected panel: its boxes take the arrow keys, and a finger moves them instead of the page. */
export interface Hands { active: boolean; pick: () => void; place: (words: Words) => void }
interface Drag { item: Placed; from: [number, number]; held: Words; words: Words | null }

/** The words of a panel, placed off everyone's head for the size the panel has right now */
export const Lettering: React.FC<{ words: Words; hands?: Hands }> = ({ words: given, hands }) => {
    const drag = useRef<Drag | null>(null);
    const [moving, setMoving] = useState<Words | null>(null);
    const words = moving || given;
    const box = useRef<HTMLSpanElement>(null);
    const [room, setRoom] = useState({ w: 400, h: 300, font: 0 });
    useLayoutEffect(() => {
        const look = () => { const { clientWidth: w, clientHeight: h } = box.current!; if (w && h) setRoom(r => r.w === w && r.h === h ? r : { ...r, w, h }); };
        look();
        const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(look);
        watch?.observe(box.current!);
        // Widths change once the comic lettering has loaded
        let gone = false;
        document.fonts?.load('700 14px "Comic Neue"').then(() => { if (!gone) setRoom(r => ({ ...r, font: r.font + 1 })); }, () => {});
        return () => { gone = true; watch?.disconnect(); };
    }, []);
    const key = JSON.stringify(words);
    const layout = useMemo(() => placeWords(words, room.w, room.h, { size: Math.max(12, Math.min(17, room.w * 0.036)), smallest: 11 }, measure), [key, room]);
    const { size, lead, items } = layout;

    const drop = (keep: boolean) => {
        const moved = drag.current?.words;
        drag.current = null;
        setMoving(null);
        if (keep && moved) hands!.place(moved);
    };
    const handle = (item: Placed): React.ButtonHTMLAttributes<HTMLButtonElement> => ({
        onPointerDown: e => {
            if (e.button || (e.pointerType === 'touch' && !hands!.active)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { item, from: [e.clientX, e.clientY], held: holdWords(given, layout, room.w, room.h), words: null };
        },
        onPointerMove: e => {
            const now = drag.current;
            if (!now) return;
            const [dx, dy] = [e.clientX - now.from[0], e.clientY - now.from[1]];
            if (!now.words && Math.hypot(dx, dy) < 4) return;
            now.words = moveWords(now.held, now.item, dx, dy, room.w, room.h);
            setMoving(now.words);
        },
        onPointerUp: () => drop(true),
        onPointerCancel: () => drop(false),
        onClick: () => { if (!hands!.active) hands!.pick(); },
        onKeyDown: e => {
            if (e.key === 'Escape' && drag.current) return drop(false);
            const arrow = ARROWS[e.key];
            if (!arrow || drag.current || e.altKey || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            const by = room.w * NUDGE * (e.shiftKey ? 5 : 1);
            hands!.place(moveWords(holdWords(given, layout, room.w, room.h), item, arrow[0] * by, arrow[1] * by, room.w, room.h));
        },
    });
    return (
        <span ref={box} className={`letters ${hands?.active ? 'active' : ''}`} style={{ fontSize: size, lineHeight: `${lead}px` }}>
            {items.map(item => {
                const { kind, line, lines, tail, x, y, w, h } = item;
                const edges = kind === 'caption' ? { left: x < 1, top: y < 1, right: x + w > room.w - 1, bottom: y + h > room.h - 1 } : null;
                const style = { left: x, top: y, width: w, height: h, ...(edges && { borderLeftWidth: edges.left ? 0 : 2, borderTopWidth: edges.top ? 0 : 2, borderRightWidth: edges.right ? 0 : 2, borderBottomWidth: edges.bottom ? 0 : 2 }) };
                const inside = lines.map((text, n) => <span key={n}>{text} </span>);
                return (
                    <React.Fragment key={line ?? 'caption'}>
                        {hands ? <button type="button" className={kind} dir="auto" style={style} tabIndex={hands.active ? 0 : -1} aria-label={`${kind === 'caption' ? 'Caption' : `Speech ${line! + 1}`}: ${lines.join(' ')} Move it with the arrow keys.`} {...handle(item)}>{inside}</button>
                            : <span className={kind} dir="auto" style={style}>{inside}</span>}
                        {tail && <svg aria-hidden="true"><polygon points={tailShape({ x, y, w, h }, tail).join(' ')} /><polyline points={tail.join(' ')} /></svg>}
                    </React.Fragment>
                );
            })}
        </span>
    );
};

export const StoredPicture: React.FC<{ load: (id: string) => Promise<Blob | null>; id: string; alt: string }> = ({ load, id, alt }) => {
    const url = useFile(load, id);
    if (url === null) return <span className="missing">This drawing is still on the device it was made on.</span>;
    return url ? <img src={url} alt={alt} /> : <span className="missing" role="img" aria-label={alt} />;
};

export function ComicPage<T extends { id: string; shot: string }>({ panels, render }: { panels: T[]; render: (panel: T, index: number) => React.ReactNode }) {
    return (
        <div className="page">
            {pageRows(panels).map(row => (
                <div className="row" key={row.panels[0].panel.id}>
                    {row.panels.map(({ panel, index }) => <div key={panel.id} className={`cell ${row.ratio === '16:9' ? 'is-wide' : ''}`}>{render(panel, index)}</div>)}
                </div>
            ))}
        </div>
    );
}
