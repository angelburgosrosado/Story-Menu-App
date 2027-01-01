/** The account: name, password, plan, signing out and deleting it */
import React, { useState } from 'react';
import { changeName, changePassword, requestPasswordReset } from '../signIn';
import { Account, deleteAccount, refreshAccount } from './account';

type Said = { ok: boolean; text: string };
/** Runs one job at a time and says how it went */
const useJob = () => {
    const [busy, setBusy] = useState(false);
    const [said, setSaid] = useState<Said>();
    const run = async (work: () => Promise<unknown>, done: string) => {
        setBusy(true); setSaid(undefined);
        try { await work(); setSaid({ ok: true, text: done }); } catch (e: any) { setSaid({ ok: false, text: e?.message || 'That did not work. Try again in a minute.' }); }
        setBusy(false);
    };
    return { busy, said, run };
};
const Result: React.FC<{ said?: Said }> = ({ said }) => said ? <p className="notice" role={said.ok ? 'status' : 'alert'}>{said.text}</p> : null;

const NameForm: React.FC<{ account: Account }> = ({ account }) => {
    const [name, setName] = useState(account.name);
    const { busy, said, run } = useJob();
    const changed = !!name.trim() && name.trim() !== account.name;
    return (
        <form className="card stack" onSubmit={e => { e.preventDefault(); if (changed) void run(async () => { await changeName(name); await refreshAccount(); }, 'Your name is saved.'); }}>
            <h2>Profile</h2>
            <label className="field">Name<input type="text" autoComplete="name" required maxLength={80} dir="auto" value={name} onChange={e => setName(e.target.value)} /></label>
            <div><p><strong>Email</strong></p><p className="email">{account.email}</p><p className="quiet">The email address can’t be changed yet.</p></div>
            <Result said={said} />
            <div className="buttons"><button type="submit" className="btn main" disabled={busy || !changed}>Save name</button></div>
        </form>
    );
};

const PasswordForm: React.FC<{ account: Account }> = ({ account }) => {
    const [now, setNow] = useState('');
    const [next, setNext] = useState('');
    const change = useJob(), link = useJob();
    const email = <button type="button" className={account.hasPassword ? 'link' : 'btn'} disabled={link.busy}
        onClick={() => { void link.run(() => requestPasswordReset(account.email), `A link is on its way to ${account.email}. It works for one hour. Look in your spam folder if you don’t see it.`); }}>
        {account.hasPassword ? 'Forgot it? Email me a link' : 'Email me a link'}</button>;
    if (!account.hasPassword) return (
        <section className="card stack">
            <h2>Password</h2>
            <p>You sign in with Google, so you have no password here. To sign in with your email too, set one with a link we send you.</p>
            <Result said={link.said} />
            <div className="buttons">{email}</div>
        </section>
    );
    return (
        <form className="card stack" onSubmit={e => { e.preventDefault(); void change.run(async () => { await changePassword(now, next); setNow(''); setNext(''); }, 'Your password is changed. Your other devices are signed out.'); }}>
            <h2>Password</h2>
            {/* Lets password managers know whose password this is */}
            <input type="email" autoComplete="username" value={account.email} readOnly hidden />
            <label className="field">Current password<input type="password" autoComplete="current-password" required value={now} onChange={e => setNow(e.target.value)} /></label>
            <label className="field">New password<input type="password" autoComplete="new-password" aria-describedby="password-rule" required minLength={8} maxLength={128} value={next} onChange={e => setNext(e.target.value)} /></label>
            <p id="password-rule" className="quiet">At least 8 characters. Changing it signs you out on your other devices.</p>
            <Result said={change.said} />
            <Result said={link.said} />
            <div className="buttons"><button type="submit" className="btn main" disabled={change.busy}>Change password</button>{email}</div>
        </form>
    );
};

export const DeleteForm: React.FC<{ account: Account; deleted: () => void }> = ({ account, deleted }) => {
    const [asking, setAsking] = useState(false);
    const [typed, setTyped] = useState('');
    const { busy, said, run } = useJob();
    const matches = typed.trim().toLowerCase() === account.email.toLowerCase();
    if (!asking) return (
        <section className="card stack">
            <h2>Delete account</h2>
            <p>Removes your account and everything saved in it, for good.</p>
            <div className="buttons"><button type="button" className="btn" onClick={() => setAsking(true)}>Delete my account</button></div>
        </section>
    );
    return (
        <form className="card stack" onSubmit={e => { e.preventDefault(); if (matches && !busy) void run(async () => { await deleteAccount(account, typed); deleted(); }, 'Your account is deleted.'); }}>
            <h2>Delete account</h2>
            <p>This happens right away and can’t be undone:</p>
            <ul className="points">
                <li>Your comics, characters and drawings are deleted, here and in your account. Reading links stop working.</li>
                <li>{account.tokens > 0 ? `Your ${account.tokens.toLocaleString('en-US')} tokens are` : 'Any tokens left are'} lost.</li>
                <li>A monthly plan ends now, with no more charges. The rest of the month isn’t refunded.</li>
            </ul>
            <p>Save the comics you want to keep as a PDF first. We keep payment and usage records for tax, refunds and disputes.</p>
            <label className="field">Type your email address to confirm<input type="email" autoComplete="off" autoFocus required placeholder={account.email} value={typed} onChange={e => setTyped(e.target.value)} /></label>
            <Result said={said} />
            <div className="buttons">
                <button type="submit" className="btn" disabled={busy || !matches}>{busy ? 'Deleting your account' : 'Delete my account for good'}</button>
                <button type="button" className="btn main" disabled={busy} onClick={() => { setAsking(false); setTyped(''); }}>Keep my account</button>
            </div>
        </form>
    );
};

export const AccountPage: React.FC<{ account: Account | null; signIn: () => void; signOut: () => void; showPlans: () => void; deleted: () => void }> = ({ account, signIn, signOut, showPlans, deleted }) => (
    <main className="account">
        <div className="intro"><h1 className="display small">Your account</h1></div>
        {!account ? <div className="notice"><p>Sign in to see your account.</p><button type="button" className="btn" onClick={signIn}>Sign in</button></div> : <>
            <NameForm account={account} />
            <PasswordForm account={account} />
            <section className="card stack">
                <h2>Plan and tokens</h2>
                <p>{account.plan} plan, {account.tokens.toLocaleString('en-US')} tokens left.</p>
                <div className="buttons"><button type="button" className="btn" onClick={showPlans}>Plans, card and receipts</button></div>
            </section>
            <section className="card stack">
                <h2>Sign out</h2>
                <p>Comics saved to your account are there when you sign in again.</p>
                <div className="buttons"><button type="button" className="btn" onClick={signOut}>Sign out</button></div>
            </section>
            <DeleteForm account={account} deleted={deleted} />
        </>}
    </main>
);
