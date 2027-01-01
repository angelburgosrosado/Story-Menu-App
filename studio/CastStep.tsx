import React, { useState } from 'react';
import { Characters } from './Characters';
import { StoredPicture } from './ComicPage';
import { GivePhoto } from './GivePhoto';
import { drawSheet, drawSheets, minorsAllowed, planStory, suggestCast, writeStory } from './make';
import { SatireNote, StoryOptions } from './Options';
import { Confirm, Problem, ScreenProps } from './parts';
import { PublicPeople } from './PublicPeople';
import { childInPhoto, fromChildPhoto, inOldStyle, isSatire, isShortStory, markChild, maySend, missingForPlan, nameOf, needsDrawing, newMember, newPlace, newSheet, photoWaiting, removeMember, removePlace, replaceIn } from './story';
import type { CastMember, Photo, Place } from './types';

/** Landmarks are typed as one line, so commas can be typed freely */
const Landmarks: React.FC<{ value: string[]; onChange: (landmarks: string[]) => void }> = ({ value, onChange }) => {
    const [typed, setText] = useState(value.join(', '));
    const split = (line: string) => line.split(',').map(l => l.trim()).filter(Boolean);
    // After an undo the list no longer matches what was typed
    const text = split(typed).join() === value.join() ? typed : value.join(', ');
    return (
        <label className="field">Landmarks, from left to right
            <input value={text} placeholder="Pier, open sea, lighthouse" onChange={e => { setText(e.target.value); onChange(split(e.target.value)); }} />
        </label>
    );
};

export const CastStep: React.FC<ScreenProps> = ({ session, view, account, providers, go, signIn }) => {
    const { story, busy, errors } = view;
    // A short story is written, with pictures between the words. A comic is planned as panels.
    const prose = isShortStory(story), made = prose ? !!story.prose?.length : story.panels.length > 0;
    const all = [...story.cast, ...(prose ? [] : story.places)];
    const undrawn = all.filter(x => needsDrawing(story, x)).length;
    const kept = all.filter(x => x.kept).length;
    const [planning, drawing] = [busy.has('plan'), busy.has('sheets')];
    const missing = missingForPlan(story);
    const signedIn = (work: () => void) => () => account ? work() : signIn();

    const childrenOk = !providers || (!isSatire(story) && minorsAllowed(providers, 'image'));
    const held = (item: CastMember | Place) => childrenOk ? [] : item.photos.filter(id => !maySend(story, id));

    const change = (kind: 'cast' | 'places', id: string, over: Partial<CastMember & Place>) =>
        session.edit(s => kind === 'cast' ? { ...s, cast: replaceIn(s.cast, id, over) } : { ...s, places: replaceIn(s.places, id, over) });

    const drawnArt = (item: CastMember | Place, what: string) => {
        const making = busy.has(`sheet:${item.id}`);
        return (
            <div className="sheet" aria-busy={making}>
                {item.sheet ? <StoredPicture load={session.file} id={item.sheet} alt={`Reference drawing of ${item.name || what}`} />
                    : item.photos[0] ? <StoredPicture load={session.photo} id={item.photos[0]} alt={`Photo of ${item.name || what}`} />
                        : <span className="missing">No drawing yet</span>}
                {(making || !item.sheet) && <span className="tag">{making ? 'Drawing' : item.photos[0] ? 'Your photo' : ''}</span>}
            </div>
        );
    };
    const drawnButtons = (kind: 'cast' | 'places', item: CastMember | Place) => {
        const making = busy.has(`sheet:${item.id}`) || drawing;
        const child = 'under18' in item && item.under18;
        const stays = held(item), unsure = stays.filter(id => !childInPhoto(story, id));
        const name = item.name || (kind === 'cast' ? 'This character' : 'This place');
        return (
            <>
                {!child && stays.length > 0 && stays.length === item.photos.length && (unsure.length
                    ? <div className="notice"><p>{name} is drawn from your words, because someone in {stays.length > 1 ? 'these photos' : 'this photo'} may be under 18.</p>
                        <button type="button" className="btn" onClick={() => session.update(s => ({ ...s, photos: unsure.reduce((photos, id) => replaceIn<Photo>(photos, id, { adults: true }), s.photos) }))}>Everyone in {unsure.length > 1 ? 'them' : 'it'} is 18 or over</button></div>
                    : <p className="notice">{name} is drawn from your words, because there is a child in the same photo. Add a photo with only adults in it to draw from that.</p>)}
                {!childrenOk && item.sheet && fromChildPhoto(story, item) ? <p className="notice">This drawing was made from a photo of a child, so {prose ? 'pictures' : 'panels'} can’t use it. Redraw to make one from your words.</p>
                    : photoWaiting(story, item) && !item.kept && <p className="notice">Redraw to use the new photo.</p>}
                {/* Public people keep the look they have in the library */}
                {!child && !('figure' in item && item.figure) && <GivePhoto session={session} story={story} kind={kind} item={item} disabled={making || item.kept} signedIn={!!account} signIn={signIn} />}
                {inOldStyle(story, item) && !item.kept && <p className="notice">This is {(item as CastMember).figure ? `${item.name} in the library` : `how ${item.name || 'this character'} looked`}, in {(item as CastMember).reused!.artStyle.toLowerCase()}. Redraw to match this {nameOf(story)}’s style.</p>}
                <Problem error={errors[`sheet:${item.id}`]} signIn={signIn} />
                <div className="buttons end">
                    {item.sheet && <button type="button" className="btn keep" aria-pressed={item.kept} onClick={() => change(kind, item.id, { kept: !item.kept })}>{item.kept ? 'Kept' : 'Keep'}</button>}
                    <button type="button" className="btn" disabled={making || item.kept} onClick={signedIn(() => { void drawSheet(session, kind, item.id, providers); })}>{item.sheet ? 'Redraw' : 'Draw'}</button>
                    {item.previous && !item.kept && <button type="button" className="btn" disabled={making} onClick={() => change(kind, item.id, newSheet(item, item.previous!.file, item.previous!.fromPhoto, item.previous!.madeFrom))}>Use the other drawing</button>}
                    <Confirm className="link" label="Remove" question={`Remove ${item.name || 'this'} from the story?`} confirm="Remove" onConfirm={() => session.edit(s => kind === 'cast' ? removeMember(s, item.id) : removePlace(s, item.id))} />
                </div>
            </>
        );
    };
    const plan = signedIn(async () => { if (await (prose ? writeStory(session) : planStory(session))) go(prose ? 'write' : 'board'); });

    return (
        <main>
            <div className="intro">
                <h1 className="display small">Check who and where</h1>
                <p>These drawings are the reference for every {prose ? 'picture' : 'panel'}. Keep the ones that look right, and each new {prose ? 'picture' : 'panel'} is drawn from them.</p>
            </div>
            {story.cast.some(c => c.under18 && held(c).length) && (
                <div className="notice"><p>Photos with children in them aren’t sent to the drawing service. It draws children from your words instead, so describe hair, clothes and colors.</p></div>
            )}
            {(!story.cast.length || !story.places.length) && !made && !!story.premise.trim() && (
                <section className="card stack">
                    <p>{busy.has('suggest') ? 'Reading your idea and working out who is in it and where it happens.' : story.cast.length ? 'There is no place yet. The writer can suggest where it happens, and anyone else the story needs.' : 'Nobody is here yet. The writer can suggest the cast and places from your idea, and you change whatever you like.'}</p>
                    <Problem error={errors.suggest} signIn={signIn} />
                    <div className="buttons"><button type="button" className="btn main" disabled={busy.has('suggest')} onClick={signedIn(() => { void suggestCast(session, providers); })}>{busy.has('suggest') ? 'Suggesting the cast' : story.cast.length ? 'Suggest the rest' : 'Suggest the cast and places'}</button></div>
                </section>
            )}
            <div className="cards">
                {story.cast.map((c, i) => (
                    <section key={c.id} className="card flush" aria-label={c.name || `Character ${i + 1}`}>
                        {drawnArt(c, 'this character')}
                        <div className="card-body">
                            <label className="field">Name<input value={c.name} maxLength={80} placeholder="Who is this?" onChange={e => change('cast', c.id, { name: e.target.value })} /></label>
                            <label className="field">Always drawn with
                                <textarea rows={3} maxLength={600} value={c.description} placeholder="Red raincoat, yellow boots, blue jeans, short dark hair." onChange={e => change('cast', c.id, { description: e.target.value })} />
                            </label>
                            {!c.figure && <label className="check"><input type="checkbox" checked={c.under18} onChange={e => {
                                const under18 = e.target.checked;
                                session.edit(s => markChild(s, c.id, under18));
                            }} /><span>This is a child</span></label>}
                            {drawnButtons('cast', c)}
                        </div>
                    </section>
                ))}
                <button type="button" className="add" onClick={() => session.edit(s => ({ ...s, cast: [...s.cast, newMember()] }))}>Add a person or animal</button>
            </div>
            <Characters session={session} view={view} account={account} />
            <PublicPeople session={session} view={view} providers={providers} />
            {story.places.map((p, i) => (
                <section key={p.id} className={`card flush place ${prose && !p.sheet && !p.photos.length ? 'in-words' : ''}`} aria-label={p.name || `Place ${i + 1}`}>
                    <div className="place-art">
                        {(!prose || p.sheet || p.photos.length > 0) && drawnArt(p, 'this place')}
                        {!prose && p.landmarks.length > 0 && <ol className="landmarks" aria-label="Landmarks from left to right">{p.landmarks.map((l, n) => <li key={n}>{l}</li>)}</ol>}
                    </div>
                    <div className="card-body">
                        <label className="field">Place<input value={p.name} maxLength={80} placeholder="Lighthouse beach" onChange={e => change('places', p.id, { name: e.target.value })} /></label>
                        <label className="field">What it looks like<textarea rows={2} maxLength={600} value={p.description} onChange={e => change('places', p.id, { description: e.target.value })} /></label>
                        <Landmarks value={p.landmarks} onChange={landmarks => change('places', p.id, { landmarks })} />
                        <p className="quiet">Landmarks stay in this order in every {prose ? 'picture' : 'panel'}, so nothing jumps to the other side.</p>
                        {prose && !p.sheet && !p.photos.length ? <div className="buttons end"><Confirm className="link" label="Remove" question={`Remove ${p.name || 'this place'} from the story?`} confirm="Remove" onConfirm={() => session.edit(s => removePlace(s, p.id))} /></div> : drawnButtons('places', p)}
                    </div>
                </section>
            ))}
            <div><button type="button" className="btn" onClick={() => session.edit(s => ({ ...s, places: [...s.places, newPlace()] }))}>Add a place</button></div>

            <section className="card stack">
                <h2>The story</h2>
                <label className="field">What happens?<textarea rows={3} maxLength={4000} value={story.premise} onChange={e => session.edit(s => ({ ...s, premise: e.target.value }))} /></label>
                {isSatire(story) && <SatireNote story={story} />}
                <StoryOptions session={session} view={view} withStyle />
                <Problem error={errors.plan} signIn={signIn} />
                <div className="buttons">
                    {undrawn > 0 && <button type="button" className="btn main" disabled={drawing} onClick={signedIn(() => { void drawSheets(session, providers); })}>{drawing ? (prose ? 'Drawing the people' : 'Drawing the cast and places') : prose ? 'Draw the people' : 'Draw the cast and places'}</button>}
                    {made
                        ? <>
                            <button type="button" className={`btn ${undrawn ? '' : 'main'}`} onClick={() => go(prose ? 'write' : 'board')}>{prose ? 'Open the story' : 'Open the storyboard'}</button>
                            {planning ? <button type="button" className="btn" disabled>{prose ? 'Writing the story' : 'Planning the story'}</button>
                                : <Confirm label={prose ? 'Write it again' : 'Plan it again'} question={prose ? 'This replaces every word and every picture, drawn ones too.' : `This replaces all ${story.panels.length} panels, drawn ones too, and the covers.`} confirm={prose ? 'Write it again' : 'Plan it again'} onConfirm={plan} />}
                        </>
                        : <button type="button" className={`btn ${undrawn ? '' : 'main'}`} disabled={!!missing || planning} onClick={plan}>{prose ? (planning ? 'Writing the story' : 'Write the story') : planning ? 'Planning the story' : 'Plan the story'}</button>}
                    <span role="status">{missing || (planning && prose ? 'This takes a minute or two. You can keep this page open and wait.' : all.length ? `${kept} of ${all.length} kept` : '')}</span>
                </div>
            </section>
        </main>
    );
};
