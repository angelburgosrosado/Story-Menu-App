import React, { useState } from 'react';
import { findCast, minorsAllowed } from './make';
import { Problem, ScreenProps } from './parts';
import { PhotoTray, Under18, usePhotoPicker } from './PhotoTray';
import { isShortStory, MAX_PHOTOS, maySend, needsAnswer } from './story';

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
    const { note, picker } = usePhotoPicker(session, story);
    const reading = busy.has('read');
    const on = story.photos.filter(p => p.on);

    const find = async () => {
        if (!account) return signIn();
        if (await findCast(session, providers)) go('cast');
    };
    const mustDescribe = on.length > 0 && !needsAnswer(story) && !!providers && !minorsAllowed(providers, 'text') && !on.some(p => maySend(story, p.id));

    return (
        <main>
            <div className={`hero ${story.photos.length ? 'has-photos' : ''}`}>
                <div className="hero-words">
                    <h1 className="display">Turn your photos into a {isShortStory(story) ? 'story' : 'comic'}</h1>
                    <p>Story.Menu finds the people and places in your photos, {isShortStory(story) ? 'writes a story with them in it, then draws the pictures.' : 'plans the story with you, then draws it one panel at a time.'}</p>
                    {!story.photos.length && picker('Add photos', 'main big')}
                </div>
                <Hero />
            </div>
            <section className="card stack">
                <h2>{story.photos.length ? 'Photos in this story' : 'Your story'}</h2>
                <PhotoTray session={session} story={story} />
                {note && <p className="notice" role="status">{note}</p>}
                {story.photos.length > 0 && story.photos.length < MAX_PHOTOS && <div>{picker('Add more photos', '')}</div>}
                <div className="pair">
                    <label className="field">What happens in the story?
                        <textarea rows={3} maxLength={4000} value={story.premise} placeholder="Nora and her dog find a bottle on the beach. There is a map inside."
                            onChange={e => session.update(s => ({ ...s, premise: e.target.value }))} />
                    </label>
                    <Under18 session={session} story={story} />
                </div>
                {mustDescribe && (
                    <div className="notice"><p>Someone in every photo is under 18, so your photos stay on this device. Describe the cast and places in words, or tick the photos where everyone is 18 or over.</p></div>
                )}
                <Problem error={errors.read} signIn={signIn} />
                <div className="buttons">
                    {!mustDescribe && <button type="button" className="btn main" disabled={!on.length || needsAnswer(story) || reading} onClick={find}>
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
