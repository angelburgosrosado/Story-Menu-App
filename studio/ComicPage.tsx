/** The finished page: panels in rows, with the words laid on top of the art. */
import React, { useEffect, useState } from 'react';
import type { Side } from './types';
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

export interface Words { caption: string; dialogue: { side: Side; text: string }[] }

export const Lettering: React.FC<{ words: Words }> = ({ words }) => (
    <span className="letters">
        {words.caption.trim() && <span className="caption" dir="auto">{words.caption}</span>}
        {words.dialogue.filter(d => d.text.trim()).map((d, i) => <span key={i} className={`bubble at-${d.side}`} dir="auto">{d.text}</span>)}
    </span>
);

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
