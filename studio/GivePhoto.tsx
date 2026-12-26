/** Gives someone, or a place, in the cast a photo of their own, so the drawings can look like it. */
import React, { useEffect, useRef, useState } from 'react';
import { ApiError } from './api';
import { lookAtPhoto } from './make';
import { Choice, Problem } from './parts';
import { cutOut, readPhoto } from './pictures';
import type { Session } from './session';
import { attachPhoto, bestFaces, MAX_PHOTOS, newId, newMember, withRoom } from './story';
import type { CastMember, Place, Story } from './types';

type Look =
    | { at: 'ask' | 'child' | 'looking' }
    /** The reader thinks someone looks under 18, so it asks once more before the photo is used */
    | { at: 'sure'; people: any[] }
    | { at: 'who'; faces: { person: any; url: string }[] };
interface Picked { file: Blob; url: string; label: string }

const problemOf = (error: unknown) => error instanceof ApiError ? error : new ApiError('That didn’t work. Please try again.', 0, 'failed');
const faceOf = (person: any) => bestFaces(newMember({ seen: person.seen || [] }), 1)[0];

export const GivePhoto: React.FC<{ session: Session; story: Story; kind: 'cast' | 'places'; item: CastMember | Place; disabled: boolean; signedIn: boolean; signIn: () => void }> = ({ session, story, kind, item, disabled, signedIn, signIn }) => {
    const [picked, setPicked] = useState<Picked | null>(null);
    const [look, setLook] = useState<Look>({ at: 'ask' });
    const [error, setError] = useState<ApiError>();
    // Counts up when this is closed or a new photo is picked, so a late answer about an earlier one is dropped
    const turn = useRef(0);
    const urls = useRef<string[]>([]);
    const urlOf = (blob: Blob) => { const url = URL.createObjectURL(blob); urls.current.push(url); return url; };
    const close = () => { turn.current++; urls.current.splice(0).forEach(u => URL.revokeObjectURL(u)); setPicked(null); setLook({ at: 'ask' }); setError(undefined); };
    useEffect(() => () => { turn.current++; urls.current.forEach(u => URL.revokeObjectURL(u)); }, []);

    const who = item.name || (kind === 'cast' ? 'this character' : 'this place');
    const pick = async (file?: File) => {
        if (!file) return;
        close();
        const mine = turn.current;
        try {
            const blob = await readPhoto(file);
            if (mine === turn.current) setPicked({ file: blob, url: urlOf(blob), label: file.name.replace(/\.\w+$/, '') });
        } catch { if (mine === turn.current) setError(new ApiError(`Couldn’t open ${file.name}. Try a JPEG or PNG.`, 0, 'unread')); }
    };
    const attach = async (person?: any) => {
        const mine = turn.current;
        try {
            const id = await session.addFile(picked!.file, newId());
            if (mine !== turn.current) return;
            session.update(s => attachPhoto(s, kind, item.id, { id, label: picked!.label, on: true, adults: true }, person));
            close();
        } catch (e) { if (mine === turn.current) setError(problemOf(e)); }
    };
    const choose = async (people: any[]) => {
        const seen = people.filter(faceOf);
        if (seen.length < 2) return attach(seen[0] || (people.length === 1 ? people[0] : undefined));
        const mine = turn.current;
        try {
            const faces = await Promise.all(seen.map(async person => ({ person, face: await cutOut(picked!.file, withRoom(faceOf(person).head, 0.35), 240) })));
            if (mine === turn.current) setLook({ at: 'who', faces: faces.map(({ person, face }) => ({ person, url: urlOf(face) })) });
        } catch (e) { if (mine === turn.current) setError(problemOf(e)); }
    };
    const read = async () => {
        if (kind === 'places') return attach();
        const mine = turn.current;
        setError(undefined);
        setLook({ at: 'looking' });
        try {
            const people = await lookAtPhoto(picked!.file, story.language);
            if (mine !== turn.current) return;
            if (people.some(p => p.looksUnder18)) setLook({ at: 'sure', people });
            else await choose(people);
        } catch (e) { if (mine === turn.current) { setError(problemOf(e)); setLook({ at: 'ask' }); } }
    };

    if (!picked) {
        if (story.photos.length >= MAX_PHOTOS) return <p className="quiet">This story has {MAX_PHOTOS} photos, the most it can use. Remove one under Photos to add another here.</p>;
        const label = item.photos.length ? 'Use another photo' : 'Add a photo';
        return (
            <>
                <Problem error={error} />
                <div>{signedIn ? <label className={`btn ${disabled ? 'off' : ''}`}>{label}
                    <input type="file" accept="image/*,.heic,.heif" disabled={disabled} aria-label={`${label} of ${who}`} onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
                </label> : <button type="button" className="btn" disabled={disabled} onClick={signIn}>{label}</button>}</div>
            </>
        );
    }
    return (
        <div className="notice give-photo" role="group" aria-label={`Photo of ${who}`}>
            <img src={picked.url} alt="The photo you picked" />
            <Problem error={error} signIn={signIn} />
            {look.at === 'ask' && <Choice label="Is anyone in this photo under 18?" columns={2} options={[['yes', 'Yes'], ['no', 'No']]} value="" onPick={v => { if (v === 'yes') setLook({ at: 'child' }); else void read(); }} />}
            {look.at === 'child' && <p role="status">Then it isn’t used. Photos with anyone under 18 in them are never sent to an AI service. Describe {who} in words, or pick a photo with only adults in it.</p>}
            {look.at === 'looking' && <p role="status">Looking for {who} in the photo.</p>}
            {look.at === 'sure' && <>
                <p role="status">Someone in it may be under 18. Is everyone in this photo 18 or over?</p>
                <div className="buttons">
                    <button type="button" className="btn" onClick={close}>No, leave it out</button>
                    <button type="button" className="btn" onClick={() => { void choose(look.people); }}>Yes, use it</button>
                </div>
            </>}
            {look.at === 'who' && <fieldset className="choice faces">
                <legend>Which one is {who}?</legend>
                <div>{look.faces.map(({ person, url }, i) => <button key={i} type="button" aria-label={person.description || `Face ${i + 1}`} onClick={() => { void attach(person); }}><img src={url} alt="" /></button>)}</div>
            </fieldset>}
            {look.at !== 'sure' && <button type="button" className="link" onClick={close}>{look.at === 'child' ? 'Close' : 'Cancel'}</button>}
        </div>
    );
};
