/** What /admin shows to anyone who is not signed in as an admin: Google, email and password, or a reset link. */
import React, { useState } from 'react';
import { Shield, X } from 'lucide-react';
import { requestPasswordReset, setAdminKey, signInFailure, signInWithEmail, signInWithGoogle, signOut } from '../../signIn';

interface AdminSignInProps {
    /** The address of someone who is signed in without being an admin */
    signedInAs: string;
    /** Someone came in with the admin password, which has no account behind it */
    onAdminPassword: (username: string) => void;
}

const FIELD = 'w-full bg-slate-900 border border-slate-700 text-white p-3 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all';
const LABEL = 'block text-sm font-bold text-slate-300 mb-2';

export const AdminSignIn: React.FC<AdminSignInProps> = ({ signedInAs, onAdminPassword }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(signInFailure());
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);

    const attempt = async (action: () => Promise<unknown>) => {
        setError('');
        setNotice('');
        setBusy(true);
        try { await action(); }
        catch (err: any) { setError(err.message); }
        finally { setBusy(false); }
    };

    /** The admin password comes first, then the password of an ordinary account. An account that is an admin opens the page by itself. */
    const signIn = async () => {
        const res = await fetch('/api/admin/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: email.trim(), password }),
        }).catch(() => { throw new Error('Could not reach Story.Menu. Check your connection and try again.'); });
        const answer = await res.json().catch(() => null);
        if (res.ok && answer?.token) {
            setAdminKey(answer.token);
            return onAdminPassword(answer.username);
        }
        if (res.status !== 401) throw new Error(answer?.error || 'Sign-in did not work. Try again in a minute.');
        await signInWithEmail(email, password);
    };

    const sendLink = async () => {
        if (!email.includes('@')) throw new Error('Type your email address first, then choose “Forgot password?” again.');
        await requestPasswordReset(email);
        setNotice(`If ${email.trim()} has an account, a reset link is on its way. Check your spam folder too. Once you have a new password, come back to this page.`);
    };

    return (
        <div className="fixed inset-0 z-[100] bg-slate-900 flex items-center justify-center p-4 overflow-y-auto">
            <button type="button" aria-label="Back to the homepage" onClick={() => (window.location.href = '/')} className="absolute top-6 right-6 text-slate-400 hover:text-white transition-colors">
                <X size={24} />
            </button>
            <div className="w-full max-w-md bg-slate-800 p-8 rounded-2xl shadow-2xl relative z-10 border border-slate-700">
                <h1 className="text-3xl font-black mb-8 text-center tracking-tight text-white flex items-center justify-center gap-3">
                    <Shield className="text-blue-500" aria-hidden="true" /> Admin sign-in
                </h1>
                {error && <div role="alert" className="bg-red-500/10 text-red-400 p-3 text-sm mb-6 rounded-lg border border-red-500/20">{error}</div>}
                {notice && <div role="status" className="bg-slate-900 text-slate-200 p-3 text-sm mb-6 rounded-lg border border-slate-700">{notice}</div>}
                {signedInAs && (
                    <div className="bg-slate-900 text-slate-200 p-3 text-sm mb-6 rounded-lg border border-slate-700">
                        You are signed in as {signedInAs}, which is not an admin account.{' '}
                        <button type="button" disabled={busy} onClick={() => void attempt(signOut)} className="font-bold text-blue-400 hover:text-white">Sign out</button>
                    </div>
                )}
                <button type="button" disabled={busy} onClick={() => void attempt(() => signInWithGoogle('admin'))} className="w-full bg-white text-slate-900 font-bold py-3 rounded-lg hover:bg-slate-200 transition-colors">
                    Continue with Google
                </button>
                <p className="text-center text-sm text-slate-400 my-6">or</p>
                <form onSubmit={e => { e.preventDefault(); void attempt(signIn); }} className="space-y-5">
                    <div>
                        <label htmlFor="admin-email" className={LABEL}>Email address</label>
                        <input id="admin-email" type="text" inputMode="email" autoCapitalize="none" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} className={FIELD} />
                    </div>
                    <div>
                        <label htmlFor="admin-password" className={LABEL}>Password</label>
                        <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={FIELD} />
                    </div>
                    <button type="submit" disabled={busy} className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-500 transition-colors">Sign in</button>
                    <button type="button" disabled={busy} onClick={() => void attempt(sendLink)} className="w-full text-sm font-bold text-blue-400 hover:text-white">Forgot password?</button>
                </form>
            </div>
        </div>
    );
};
