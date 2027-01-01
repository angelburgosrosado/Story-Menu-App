/** Stands in front of the Studio until it is known that whoever is here is an adult, signed in or not. */
import React, { useEffect, useState } from 'react';
import { AgeForm, ageInThisTab, rememberAge, TOO_YOUNG } from '../AgeCheck';
import { confirmAge } from '../signIn';
import { Account, signOut, useAccount } from './account';
import { DeleteForm } from './AccountPage';

export const AgeGate: React.FC<{ onNavigate: (view: string) => void; children: React.ReactNode }> = ({ onNavigate, children }) => {
    const account = useAccount();
    const [here, setHere] = useState(ageInThisTab);
    // Someone who signs out keeps their place without being asked again
    const adult = account?.age === 'ok', age = account?.age;
    useEffect(() => { if (age === 'ok' || age === 'under18') { rememberAge(age === 'ok'); setHere(age === 'ok'); } }, [age]);

    if (account ? adult : account === null && here) return <>{children}</>;
    const say = (answer: boolean) => { rememberAge(answer); setHere(answer); };
    return (
        <div className="studio">
            <header className="bar"><button type="button" className="brand display" onClick={() => onNavigate('home')}>Story.Menu</button></header>
            <div className="screen">{account === undefined ? <main aria-busy="true"><p role="status">Opening your Studio</p></main>
                : account?.age === 'under18' ? <Locked account={account} deleted={() => say(false)} />
                    : here === false ? <main className="account"><div className="intro"><h1 className="display small">You can’t use Story.Menu yet</h1><p>{TOO_YOUNG}</p>{account && <button type="button" className="btn" onClick={() => { void signOut(); }}>Sign out</button>}</div></main>
                        : <main className="account">
                            <div className="intro"><h1 className="display small">When were you born?</h1><p>{account ? 'We ask everyone once, also people who already have an account. Your stories are where you left them.' : 'We ask this before the Studio opens.'}</p></div>
                            <AgeForm answer={(birthDate, isAdult) => account ? confirmAge(birthDate) : say(isAdult)}>
                                {account ? <button type="button" className="link" onClick={() => { void signOut(); }}>Sign out</button> : <button type="button" className="link" onClick={() => onNavigate('login')}>Sign in instead</button>}
                            </AgeForm>
                        </main>}</div>
        </div>
    );
};

/** What is left for an account whose owner is under 18: take a copy, delete it or leave */
const Locked: React.FC<{ account: Account; deleted: () => void }> = ({ account, deleted }) => (
    <main className="account">
        <div className="intro"><h1 className="display small">This account is locked</h1><p>{TOO_YOUNG} If the date of birth you gave was wrong, write to <a href="mailto:admin@story.menu">admin@story.menu</a> from {account.email}.</p></div>
        <section className="card stack">
            <h2>Your information</h2>
            <p>You can take a copy of everything saved in this account.</p>
            <div className="buttons"><a className="btn" href="/api/user/export" download>Download a copy</a><button type="button" className="btn" onClick={() => { void signOut(); }}>Sign out</button></div>
        </section>
        <DeleteForm account={account} deleted={deleted} />
    </main>
);
