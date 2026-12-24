/** The finished page: panels in rows, with the words laid on top of the art. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { placeWords, tailShape, Words } from './lettering';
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

/** The words of a panel, placed off everyone's head for the size the panel has right now */
export const Lettering: React.FC<{ words: Words }> = ({ words }) => {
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
    const { size, lead, items } = useMemo(() => placeWords(words, room.w, room.h, { size: Math.max(12, Math.min(17, room.w * 0.036)), smallest: 11 }, measure), [key, room]);
    return (
        <span ref={box} className="letters" style={{ fontSize: size, lineHeight: `${lead}px` }}>
            {items.map(({ kind, lines, tail, x, y, w, h }, i) => {
                const edges = kind === 'caption' ? { left: x < 1, top: y < 1, right: x + w > room.w - 1, bottom: y + h > room.h - 1 } : null;
                return (
                    <React.Fragment key={i}>
                        <span className={kind} dir="auto" style={{ left: x, top: y, width: w, height: h, ...(edges && { borderLeftWidth: edges.left ? 0 : 2, borderTopWidth: edges.top ? 0 : 2, borderRightWidth: edges.right ? 0 : 2, borderBottomWidth: edges.bottom ? 0 : 2 }) }}>
                            {lines.map((line, n) => <span key={n}>{line} </span>)}
                        </span>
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
