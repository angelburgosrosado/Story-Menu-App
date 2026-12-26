/** Adding, leaving out and removing photos. Used on the dashboard and on the Photos page. */
import React, { useState } from 'react';
import { StoredPicture } from './ComicPage';
import { readPhoto } from './pictures';
import { Choice } from './parts';
import type { Session, SessionView } from './session';
import { addPhoto, answerMinors, childInPhoto, heldPhotos, MAX_PHOTOS, maySend, newId, removePhoto, replaceIn } from './story';
import type { Photo, Story } from './types';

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
                session.update(s => addPhoto(s, photo));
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

export const PhotoTray: React.FC<{ session: Session; story: Story }> = ({ session, story }) => story.photos.length ? (
    <div className="photos">
        {story.photos.map(p => (
            <div key={p.id} className={`photo ${p.on ? '' : 'off'}`}>
                <button type="button" aria-pressed={p.on} onClick={() => session.update(s => ({ ...s, photos: replaceIn<Photo>(s.photos, p.id, { on: !p.on }) }))}>
                    <span className="photo-frame"><StoredPicture load={session.photo} id={p.id} alt={p.label} /></span>
                    <span className="photo-label">{p.on ? p.label : 'Left out'}</span>
                </button>
                {(story.minors || story.minors === false && heldPhotos(story).length > 0) && (childInPhoto(story, p.id) ? <p className="photo-adults">Has a child in it. Not sent.</p>
                    : <label className="check photo-adults"><input type="checkbox" checked={maySend(story, p.id)} onChange={e => { const adults = e.target.checked; session.update(s => ({ ...s, photos: replaceIn<Photo>(s.photos, p.id, { adults }) })); }} /><span>Everyone is 18 or over</span></label>)}
                <button type="button" className="link" aria-label={`Remove ${p.label}`} onClick={() => session.update(s => removePhoto(s, p.id))}>Remove</button>
            </div>
        ))}
    </div>
) : null;

export const Under18: React.FC<{ session: Session; story: Story }> = ({ session, story: { minors, photos } }) => (
    <div className="stack tight">
        <Choice label={minors === null && photos.some(p => p.adults !== undefined) ? 'Is anyone in the new photos under 18?' : 'Is anyone in the photos under 18?'} columns={2} options={[['yes', 'Yes'], ['no', 'No']]} value={minors === null ? '' : minors ? 'yes' : 'no'}
            onPick={v => session.update(s => answerMinors(s, v === 'yes'))} />
        <p className="quiet">{minors && photos.length > 0 ? 'Photos with anyone under 18 in them stay on this device. Tick the ones where everyone is 18 or over, and those can still be used.' : 'Photos with anyone under 18 in them are never sent to an AI service.'}</p>
    </div>
);
