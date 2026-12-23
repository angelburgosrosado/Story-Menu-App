import React, { useCallback, useEffect, useState } from 'react';
import { Account, signOut } from './account';
import { ApiError, cloud } from './api';
import { deleteStory, listStories } from './localStore';
import { Confirm, Problem } from './parts';
import { getUser, Session } from './session';
import { isEmpty } from './story';

interface Item { id: string; title: string; updatedAt: number; where: string }

export const MyComics: React.FC<{ account: Account | null; open: (id: string) => void; create: () => void; deleted: (id: string) => void; signIn: () => void; openClassic: () => void }> = ({ account, open, create, deleted, signIn, openClassic }) => {
    const [items, setItems] = useState<Item[] | null>(null);
    const [error, setError] = useState<ApiError>();

    const load = useCallback(async () => {
        setError(undefined);
        const here = (await listStories(getUser()).catch(() => [])).filter(s => !isEmpty(s.story));
        const found = new Map<string, Item>(here.map(s => [s.id, { id: s.id, title: s.story.title || s.story.premise.slice(0, 60), updatedAt: s.updatedAt, where: 'On this device' }]));
        if (account) {
            try {
                for (const s of await cloud.list()) found.set(s.id, { id: s.id, title: found.get(s.id)?.title || s.title, updatedAt: Math.max(Date.parse(s.updatedAt), found.get(s.id)?.updatedAt || 0), where: s.shared ? 'In your account, reading link on' : 'In your account' });
            } catch (e) { if (!(e instanceof ApiError && e.code === 'no_storage')) setError(e as ApiError); }
        }
        setItems([...found.values()].sort((a, b) => b.updatedAt - a.updatedAt));
    }, [account]);
    useEffect(() => { void load(); }, [load]);

    const remove = async (id: string) => {
        try {
            await (await Session.load(id)).remove();
        } catch (e) {
            if (!(e instanceof ApiError) || e.status !== 404) return setError(e as ApiError);
            await deleteStory(id);
        }
        deleted(id);
        await load();
    };

    return (
        <main className="narrow">
            <div className="intro"><h1 className="display small">My comics</h1></div>
            <div><button type="button" className="btn main" onClick={create}>Start a new comic</button></div>
            <Problem error={error} signIn={signIn} />
            {items && !items.length && <p>Nothing here yet. Add a few photos and your first comic shows up here.</p>}
            {!!items?.length && <ul className="card list">
                {items.map(i => (
                    <li key={i.id}>
                        <button type="button" className="open" onClick={() => open(i.id)}><strong dir="auto">{i.title || 'Untitled comic'}</strong><span>{i.where}. Changed {new Date(i.updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span></button>
                        <Confirm className="link" label="Delete" question={`Delete “${i.title || 'Untitled comic'}” for good?`} confirm="Delete" onConfirm={() => { void remove(i.id); }} />
                    </li>
                ))}
            </ul>}
            <section className="card stack">
                <h2>{account ? account.name : 'Your account'}</h2>
                <p>{account ? 'Comics you made before this version, your plan, tokens and billing are in the earlier Studio.' : 'Sign in to keep your comics safe, open them on other devices and share them.'}</p>
                <div className="buttons">
                    {account ? <>
                        <button type="button" className="btn" onClick={openClassic}>Open the earlier Studio</button>
                        <button type="button" className="btn" onClick={() => { signOut().catch(error => alert(`You are still signed in: ${error.message}`)); }}>Sign out</button>
                    </> : <button type="button" className="btn" onClick={signIn}>Sign in</button>}
                </div>
            </section>
        </main>
    );
};
