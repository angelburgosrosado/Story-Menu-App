import React from 'react';
import { Account, signOut } from './account';
import { ApiError } from './api';
import { ComicCard, useComics } from './comics';
import { deleteStory } from './localStore';
import { Confirm, Problem } from './parts';
import { Session } from './session';

export const MyComics: React.FC<{ account: Account | null; open: (id: string) => void; create: () => void; deleted: (id: string) => void; signIn: () => void; openClassic: () => void }> = ({ account, open, create, deleted, signIn, openClassic }) => {
    const { items, error, setError, reload } = useComics(account);

    const remove = async (id: string) => {
        try {
            await (await Session.load(id)).remove();
        } catch (e) {
            if (!(e instanceof ApiError) || e.status !== 404) return setError(e as ApiError);
            await deleteStory(id);
        }
        deleted(id);
        await reload();
    };

    return (
        <main>
            <div className="intro"><h1 className="display small">My comics</h1></div>
            <div><button type="button" className="btn main" onClick={create}>Start a new comic</button></div>
            <Problem error={error} signIn={signIn} />
            {items && !items.length && <p>Nothing here yet. Your first comic shows up here as soon as you start it.</p>}
            {!!items?.length && <ul className="comics">
                {items.map(i => (
                    <ComicCard key={i.id} comic={i} open={open}>
                        <p className="quiet">{i.where}. Changed {new Date(i.updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
                        <Confirm className="link" label="Delete" question={`Delete “${i.title || 'Untitled comic'}” for good?`} confirm="Delete" onConfirm={() => { void remove(i.id); }} />
                    </ComicCard>
                ))}
            </ul>}
            <section className="card stack">
                <h2>{account ? account.name : 'Your account'}</h2>
                <p>{account ? 'Comics you made before this version, your plan and billing are in the earlier Studio.' : 'Sign in to keep your comics safe, open them on other devices and share them.'}</p>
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
