/** The front and back cover: a picture, with the words laid on top by the app. */
import React from 'react';
import { StoredPicture } from './ComicPage';
import { coverTitleSize } from './story';
import type { CoverKind } from './types';

export const CoverWords: React.FC<{ kind: CoverKind; title: string; line: string }> = ({ kind, title, line }) => (
    <span className={`cover-words is-${kind}`}>
        {kind === 'front' && title.trim() && <strong dir="auto" style={{ fontSize: `${coverTitleSize(title) * 100}cqw` }}>{title}</strong>}
        {line.trim() && <span dir="auto">{line}</span>}
    </span>
);

export const Cover: React.FC<{ kind: CoverKind; load: (id: string) => Promise<Blob | null>; picture: string; alt: string; title: string; line: string }> = ({ kind, load, picture, alt, title, line }) => (
    <div className="comic-panel book-cover"><StoredPicture load={load} id={picture} alt={alt} /><CoverWords kind={kind} title={title} line={line} /></div>
);
