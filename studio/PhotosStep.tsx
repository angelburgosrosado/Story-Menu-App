import React, { useState } from 'react';
import { StoredPicture } from './ComicPage';
import { findCast, minorsAllowed } from './make';
import { Choice, Problem, ScreenProps } from './parts';
import { readPhoto } from './pictures';
import { MAX_PHOTOS, newId, replaceIn } from './story';
import type { Photo } from './types';

/** Slides from a photo, through the pencil plan, to the finished panel */
const Hero: React.FC = () => {
    const [wipe, setWipe] = useState(50);
    const at = wipe * 1.22;
    const clip = (percent: number) => ({ clipPath: `inset(0 0 0 ${percent}%)` });
    return (
        <div className="hero-art">
            <div className="hero-frame">
                <img src="/studio/arrive-photo.svg" alt="A photo of a girl in a red raincoat and her dog on a beach, turning into a drawn comic panel" />
                <img src="/studio/arrive-plan.svg" alt="" style={clip(Math.max(0, at - 22))} />
                <img src="/studio/arrive-ink.svg" alt="" style={clip(Math.min(100, at))} />
            </div>
            <label className="hero-slider">
                <span><span>Your photo</span><span>Pencil plan</span><span>Finished panel</span></span>
                <input type="range" min="0" max="100" value={wipe} onChange={e => setWipe(Number(e.target.value))} aria-label="Slide between your photo and the finished panel" />
            </label>
        </div>
    );
};

export const PhotosStep: React.FC<ScreenProps> = ({ session, view, account, providers, go, signIn }) => {
    const { story, busy, errors } = view;
    const [note, setNote] = useState('');
    const [adding, setAdding] = useState(false);
    const reading = busy.has('read');
    const on = story.photos.filter(p => p.on);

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
        <label className={`btn main ${className}`}>{adding ? 'Adding photos' : label}
            <input type="file" accept="image/*,.heic,.heif" multiple disabled={adding} onChange={e => { void add([...e.target.files || []]); e.target.value = ''; }} />
        </label>
    );
    const find = async () => {
        if (!account) return signIn();
        if (await findCast(session)) go('cast');
    };
    const mustDescribe = !!story.minors && !!providers && !minorsAllowed(providers, 'text');

    return (
        <main>
            <div className={`hero ${story.photos.length ? 'has-photos' : ''}`}>
                <div className="hero-words">
                    <h1 className="display">Turn your photos into a comic</h1>
                    <p>Story.Menu finds the people and places in your photos, plans the story with you, then draws it one panel at a time.</p>
                    {!story.photos.length && picker('Add photos', 'big')}
                </div>
                <Hero />
            </div>
            <section className="card stack">
                <h2>{story.photos.length ? 'Photos in this story' : 'Your story'}</h2>
                {story.photos.length > 0 && (
                    <div className="photos">
                        {story.photos.map(p => (
                            <div key={p.id} className={`photo ${p.on ? '' : 'off'}`}>
                                <button type="button" aria-pressed={p.on} onClick={() => session.update(s => ({ ...s, photos: replaceIn<Photo>(s.photos, p.id, { on: !p.on }) }))}>
                                    <span className="photo-frame"><StoredPicture load={session.photo} id={p.id} alt={p.label} /></span>
                                    <span className="photo-label">{p.on ? p.label : 'Left out'}</span>
                                </button>
                                <button type="button" className="link" aria-label={`Remove ${p.label}`} onClick={() => session.update(s => ({ ...s, photos: s.photos.filter(x => x.id !== p.id) }))}>Remove</button>
                            </div>
                        ))}
                    </div>
                )}
                {note && <p className="notice" role="status">{note}</p>}
                {story.photos.length > 0 && story.photos.length < MAX_PHOTOS && <div>{picker('Add more photos', 'plain')}</div>}
                <div className="pair">
                    <label className="field">What happens in the story?
                        <textarea rows={3} maxLength={4000} value={story.premise} placeholder="Nora and her dog find a bottle on the beach. There is a map inside."
                            onChange={e => session.update(s => ({ ...s, premise: e.target.value }))} />
                    </label>
                    <div className="stack tight">
                        <Choice label="Is anyone in the photos under 18?" columns={2} options={[['yes', 'Yes'], ['no', 'No']]} value={story.minors === null ? '' : story.minors ? 'yes' : 'no'}
                            onPick={v => session.update(s => ({ ...s, minors: v === 'yes' }))} />
                        <p className="quiet">Only AI services that allow photos of children will see them.</p>
                    </div>
                </div>
                {mustDescribe && on.length > 0 && (
                    <div className="notice"><p>None of the connected AI services may see photos of children yet. Describe the cast and places in words, and your photos stay on this device.</p></div>
                )}
                <Problem error={errors.read} signIn={signIn} />
                <div className="buttons">
                    {!mustDescribe && <button type="button" className="btn main" disabled={!on.length || story.minors === null || reading} onClick={find}>
                        {reading ? 'Looking through your photos' : story.cast.length ? 'Find the cast and places again' : 'Find the cast and places'}
                    </button>}
                    <button type="button" className={`btn ${mustDescribe ? 'main' : ''}`} onClick={() => go('cast')}>{story.cast.length ? 'Back to the cast' : 'Describe them myself'}</button>
                    <span className="quiet">{!account && on.length > 0 ? 'You’ll sign in first. Your photos and story stay here.'
                        : story.cast.length && !mustDescribe ? 'Finding them again replaces the cast and places you have.' : 'Next to come: documents, web links and voice notes.'}</span>
                </div>
            </section>
        </main>
    );
};
