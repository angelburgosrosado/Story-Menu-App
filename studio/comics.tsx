/** Everyone's own comics, from this browser and from the account, with a cover for each. */
import React, { useCallback, useEffect, useState } from 'react';
import type { Account } from './account';
import { ApiError, cloud } from './api';
import { StoredPicture } from './ComicPage';
import { getFile, getStory, listStories } from './localStore';
import { getUser } from './session';
import { coverOf, isEmpty, progressOf } from './story';
import type { Story } from './types';

export interface Comic { id: string; title: string; updatedAt: number; where: string }

/** A drawing from any of someone's comics: from this browser, or from the account */
export const comicFile = async (comic: string, file: string): Promise<Blob | null> =>
    (await getFile(comic, file).catch(() => undefined)) || (getUser() ? cloud.getFile(comic, file).catch(() => null) : null);

export const useComics = (account: Account | null) => {
    const [items, setItems] = useState<Comic[] | null>(null);
    const [error, setError] = useState<ApiError>();
    const signedInAs = account?.id;
    const load = useCallback(async () => {
        setError(undefined);
        const here = (await listStories(getUser()).catch(() => [])).filter(s => !isEmpty(s.story));
        const found = new Map<string, Comic>(here.map(s => [s.id, { id: s.id, title: s.story.title || s.story.premise.slice(0, 60), updatedAt: s.updatedAt, where: 'On this device' }]));
        if (signedInAs) {
            try {
                for (const s of await cloud.list()) found.set(s.id, { id: s.id, title: found.get(s.id)?.title || s.title, updatedAt: Math.max(Date.parse(s.updatedAt), found.get(s.id)?.updatedAt || 0), where: s.shared ? 'In your account, reading link on' : 'In your account' });
            } catch (e) { if (!(e instanceof ApiError && e.code === 'no_storage')) setError(e as ApiError); }
        }
        setItems([...found.values()].sort((a, b) => b.updatedAt - a.updatedAt));
    }, [signedInAs]);
    useEffect(() => { void load(); }, [load]);
    return { items, error, setError, reload: load };
};

/** A comic as a card: its cover, its name and how far it got */
export const ComicCard: React.FC<{ comic: Comic; open: (id: string) => void; children?: React.ReactNode }> = ({ comic: { id, title, updatedAt, where }, open, children }) => {
    const [story, setStory] = useState<Story | null>(null);
    useEffect(() => {
        let gone = false;
        (async () => (await getStory(id))?.story || (await cloud.get(id)).story)().then(s => { if (!gone) setStory(s); }, () => {});
        return () => { gone = true; };
    }, [id, updatedAt]);
    const cover = story && coverOf(story);
    const kind = cover?.kind;
    const load = useCallback(async (file: string) => kind === 'photo' ? (await getFile(id, file)) || null : comicFile(id, file), [id, kind]);
    return (
        <li className="comic">
            <button type="button" className="open" onClick={() => open(id)}>
                <span className="cover">{cover ? <StoredPicture load={load} id={cover.file} alt="" /> : <span className="missing">{story ? 'Nothing drawn yet' : ''}</span>}</span>
                <strong dir="auto">{title || 'Untitled comic'}</strong>
                <span>{story ? progressOf(story).text : where}</span>
            </button>
            {children}
        </li>
    );
};
