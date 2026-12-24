/** Adding, leaving out and removing photos. Used on the dashboard and on the Photos page. */
import React, { useState } from 'react';
import { StoredPicture } from './ComicPage';
import { readPhoto } from './pictures';
import { Choice } from './parts';
import type { Session, SessionView } from './session';
import { MAX_PHOTOS, newId, replaceIn } from './story';
import type { Photo } from './types';

export const usePhotoPicker = (session: Session, story: SessionView['story']) => {
    const [note, setNote] = useState('');
    const [adding, setAdding] = useState(false);
    const add = async (files: File[]) => {
        setAdding(true);
        setNote('');
        const room = MAX_PHOTOS - story.photos.length;
        const unread: string[] = [];
        for (const file of files.slice(0, room)) {
            try {
                const id = await session.addFile(await readPhoto(file), newId());
                const photo: Photo = { id, label: file.name.replace(/\.\w+$/, ''), on: true };
                session.update(s => ({ ...s, photos: [...s.photos, photo] }));
            } catch { unread.push(file.name); }
        }
        setNote([
            unread.length && `Couldn’t open ${unread.join(', ')}. Try a JPEG or PNG.`,
            files.length > room && `A story can use up to ${MAX_PHOTOS} photos, so the rest were left out.`,
        ].filter(Boolean).join(' '));
        setAdding(false);
    };
    const picker = (label: string, className: string) => (
        <label className={`btn ${className}`}>{adding ? 'Adding photos' : label}
            <input type="file" accept="image/*,.heic,.heif" multiple disabled={adding} onChange={e => { void add([...e.target.files || []]); e.target.value = ''; }} />
        </label>
    );
    return { note, picker };
};

export const PhotoTray: React.FC<{ session: Session; photos: Photo[] }> = ({ session, photos }) => photos.length ? (
    <div className="photos">
        {photos.map(p => (
            <div key={p.id} className={`photo ${p.on ? '' : 'off'}`}>
                <button type="button" aria-pressed={p.on} onClick={() => session.update(s => ({ ...s, photos: replaceIn<Photo>(s.photos, p.id, { on: !p.on }) }))}>
                    <span className="photo-frame"><StoredPicture load={session.photo} id={p.id} alt={p.label} /></span>
                    <span className="photo-label">{p.on ? p.label : 'Left out'}</span>
                </button>
                <button type="button" className="link" aria-label={`Remove ${p.label}`} onClick={() => session.update(s => ({ ...s, photos: s.photos.filter(x => x.id !== p.id) }))}>Remove</button>
            </div>
        ))}
    </div>
) : null;

export const Under18: React.FC<{ session: Session; minors: boolean | null }> = ({ session, minors }) => (
    <div className="stack tight">
        <Choice label="Is anyone in the photos under 18?" columns={2} options={[['yes', 'Yes'], ['no', 'No']]} value={minors === null ? '' : minors ? 'yes' : 'no'}
            onPick={v => session.update(s => ({ ...s, minors: v === 'yes' }))} />
        <p className="quiet">Only AI services that allow photos of children will see them.</p>
    </div>
);
