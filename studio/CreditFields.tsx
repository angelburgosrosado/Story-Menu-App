/** Where makers sign their story. What they typed last time is filled in on their next one. */
import React, { useEffect } from 'react';
import { PROFILES, profileOf } from './credit';
import { listStories } from './localStore';
import type { ScreenProps } from './parts';
import type { Credit } from './types';

const lastCredit = async (owner: string, notThis: string): Promise<Credit | undefined> =>
    (await listStories(owner)).find(s => s.owner === owner && s.id !== notThis && s.story.credit)?.story.credit;

export const CreditFields: React.FC<Pick<ScreenProps, 'session' | 'view' | 'account'>> = ({ session, view: { story, shareToken }, account }) => {
    const owner = account?.id, { credit } = story;
    useEffect(() => {
        // A story that readers can already open changes only when its maker changes it
        if (!owner || credit || shareToken) return;
        let gone = false;
        lastCredit(owner, story.id).then(last => { if (last && !gone) session.update(s => s.credit ? s : { ...s, credit: last }); }, () => { /* the fields stay empty */ });
        return () => { gone = true; };
    }, [session, owner, story.id, credit, shareToken]);
    const change = (next: Partial<Credit>) => session.edit(s => ({ ...s, credit: { name: '', profiles: {}, ...s.credit, ...next } }));
    return (
        <fieldset className="credit-fields">
            <legend>Who made it</legend>
            <p className="quiet">Shown with the story, so people can find you wherever it goes. Leave out anything you want to keep private.</p>
            <label className="field">Your name<input value={credit?.name || ''} maxLength={80} autoComplete="name" onChange={e => change({ name: e.target.value })} /></label>
            {PROFILES.map(p => {
                const typed = credit?.profiles?.[p.id] || '', wrong = !!typed.trim() && !profileOf(p.id, typed);
                return <label key={p.id} className="field">{p.name}<input value={typed} maxLength={200} placeholder={p.hint} autoCapitalize="none" spellCheck={false} aria-invalid={wrong || undefined}
                    onChange={e => change({ profiles: { ...credit?.profiles, [p.id]: e.target.value } })} />
                    {wrong && <small role="status">{p.id === 'website' ? 'Type an address like yoursite.com.' : `Type your ${p.name} name, or paste the link to your profile.`} It isn’t shown until this is fixed.</small>}</label>;
            })}
        </fieldset>
    );
};
