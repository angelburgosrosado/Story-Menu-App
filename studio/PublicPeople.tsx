/** The library of public people, from history and today, ready to be put in a story. */
import React, { useState } from 'react';
import { findPeople, Group, GROUPS, portraitOf } from '../publicPeople';
import { castPerson } from './make';
import { Problem } from './parts';
import type { Session, SessionView } from './session';
import { hasPerson } from './story';

export const PublicPeople: React.FC<{ session: Session; view: SessionView; everyone?: boolean }> = ({ session, view: { story, busy, errors }, everyone }) => {
    const [search, setSearch] = useState('');
    const [group, setGroup] = useState<Group>();
    const found = findPeople(search, group);
    return (
        <section className={`characters library ${everyone ? 'everyone' : ''}`} aria-label="Public people">
            <div className="heading"><h2>Public people</h2><p className="quiet">Real people from history and today, for made-up stories. Readers are told that it is fiction.</p></div>
            <div className="find-people">
                <input type="search" aria-label="Search public people" placeholder="Search by name or role" value={search} onChange={e => setSearch(e.target.value)} />
                <div className="chips" role="group" aria-label="When they lived">
                    <button type="button" className="chip" aria-pressed={!group} onClick={() => setGroup(undefined)}>Everyone</button>
                    {GROUPS.map(g => <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}
                </div>
            </div>
            {found.length ? <ul key={`${group} ${search}`}>
                {found.map(p => {
                    const here = hasPerson(story, p);
                    return (
                        <li key={p.id}>
                            <button type="button" className="tile" disabled={here || busy.has('reuse')} aria-label={here ? `${p.name} is in the story` : `Add ${p.name}, ${p.role}`} onClick={() => { void castPerson(session, p); }}>
                                <span className="portrait"><img src={portraitOf(p.id)} alt="" loading="lazy" width="360" height="360" /></span>
                                <span><strong>{p.name}</strong><small>{here ? 'In the story' : p.role}</small>{!here && p.years && <small>{p.years}</small>}</span>
                            </button>
                        </li>
                    );
                })}
            </ul> : <p role="status">Nobody here by that name yet. You can still add anyone to a story by describing them.</p>}
            <Problem error={errors.reuse} />
        </section>
    );
};
