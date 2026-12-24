/** People and animals from someone's earlier comics, ready to be in this one too. */
import React, { useCallback, useEffect, useState } from 'react';
import type { Account } from './account';
import { cloud } from './api';
import { comicFile } from './comics';
import { StoredPicture } from './ComicPage';
import { listStories } from './localStore';
import { reuseCharacter } from './make';
import { Problem } from './parts';
import { getUser, Session, SessionView } from './session';
import { CastSource, Character, collectCharacters, hasCharacter } from './story';

const FIRST = 12;

const useCharacters = (account: Account | null, except: string): Character[] => {
    const [characters, setCharacters] = useState<Character[]>([]);
    const signedInAs = account?.id;
    useEffect(() => {
        let gone = false;
        void (async () => {
            const here: CastSource[] = (await listStories(getUser()).catch(() => []))
                .map(({ id, story, updatedAt }) => ({ id, title: story.title, artStyle: story.artStyle, minors: story.minors, cast: story.cast, updatedAt }));
            const saved = signedInAs ? await cloud.cast().catch(() => []) : [];
            if (!gone) setCharacters(collectCharacters([...here, ...saved].filter(s => s.id !== except)));
        })();
        return () => { gone = true; };
    }, [signedInAs, except]);
    return characters;
};

const Portrait: React.FC<{ character: Character }> = ({ character: { comic, member } }) => {
    const load = useCallback((file: string) => comicFile(comic, file), [comic]);
    return <span className="portrait"><StoredPicture load={load} id={member.sheet!} alt="" /></span>;
};

/** Shows nothing, or `empty`, until there is somebody to pick */
export const Characters: React.FC<{ session: Session; view: SessionView; account: Account | null; everyone?: boolean; empty?: React.ReactNode }> = ({ session, view: { story, busy, errors }, account, everyone, empty }) => {
    const [all, setAll] = useState(!!everyone);
    const known = useCharacters(account, session.id);
    const others = known.filter(c => !hasCharacter(story, c.key));
    if (!others.length) return <>{empty}</>;
    return (
        <section className={`characters ${everyone ? 'everyone' : ''}`} aria-label="Your characters">
            {!everyone && <div className="heading"><h2>Your characters</h2><p className="quiet">Pick someone to have them in this comic, drawn the same as before.</p></div>}
            <ul>
                {(all ? others : others.slice(0, FIRST)).map(c => (
                    <li key={c.key}>
                        <button type="button" className="tile" disabled={busy.has('reuse')} aria-label={`Add ${c.member.name}${c.title ? `, from ${c.title}` : ''}`} onClick={() => { void reuseCharacter(session, c); }}>
                            <Portrait character={c} />
                            <span dir="auto">{c.member.name}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {!all && others.length > FIRST && <button type="button" className="link" onClick={() => setAll(true)}>Show all {others.length}</button>}
            <Problem error={errors.reuse} />
        </section>
    );
};
