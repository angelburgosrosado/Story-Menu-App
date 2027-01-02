/** Who can open the admin pages: accounts with admin rights, and the separate admin passwords. */
import React, { useState } from 'react';
import type { Customer } from './AccountsView';
import { accountLink, Card, day, FIELD, LABEL, LINK, MAIN, PLAIN, Said, useAnswer, Waiting } from './parts';

const SHORTEST = 12;
export const AdminsView: React.FC<{ customers: Customer[] }> = ({ customers }) => {
    const { data: extra, failed, again } = useAnswer<{ username: string; created_at: string }[]>('/api/admin/system/users');
    const [form, setForm] = useState({ username: '', password: '' });
    const [said, setSaid] = useState<{ ok: boolean; text: string }>();
    const [busy, setBusy] = useState(false);
    const send = async (method: string, path: string, body: object | undefined, done: string) => {
        setBusy(true);
        try {
            const res = await fetch(`/api/admin/system/users${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
            const answer = await res.json().catch(() => ({}));
            setSaid({ ok: res.ok, text: res.ok ? done : answer.error || 'That did not work.' });
            if (res.ok) { setForm({ username: '', password: '' }); again(); }
        } catch { setSaid({ ok: false, text: 'The server did not answer.' }); }
        setBusy(false);
    };
    return (
        <div className="space-y-4 bg-slate-50 p-3 md:p-6">
            <Said said={said} />
            <Card title="Accounts with admin rights">
                <p className="mt-1 text-sm text-slate-700">They sign in the way they always do. To add one, open <a className={LINK} href="#memberships">their account</a> and choose “Make them an admin”.</p>
                <ul className="mt-2 divide-y divide-slate-100">{customers.filter(c => c.admin).map(c => <li key={c.id} className="py-2 text-sm"><a className={`${LINK} break-words`} href={accountLink(c.email)}>{c.email}</a>{c.displayName && <span className="text-slate-600"> {c.displayName}</span>}{!c.confirmed && <span className="text-slate-600">, works once the email address is confirmed</span>}</li>)}</ul>
            </Card>
            <Card title="Separate admin passwords">
                <p className="mt-1 text-sm text-slate-700">A name and password that only open these pages, without an account. The one set in Vercel works too and is not listed here.</p>
                {!extra ? <Waiting failed={failed} again={again} /> : extra.length === 0 ? <p className="mt-3 text-sm text-slate-700">None.</p> : (
                    <ul className="mt-2 divide-y divide-slate-100">{extra.map(u => (
                        <li key={u.username} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-900"><span className="break-words">{u.username}<span className="text-slate-600">, since {day(u.created_at)}</span></span>
                            <button type="button" className={PLAIN} disabled={busy} onClick={() => { if (confirm(`Remove the admin password of ${u.username}?`)) void send('DELETE', `/${encodeURIComponent(u.username)}`, undefined, 'Removed, and signed out.'); }}>Remove</button></li>
                    ))}</ul>
                )}
                <form className="mt-4 grid grid-cols-1 items-end gap-3 border-t border-slate-200 pt-4 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void send('POST', '', form, `${form.username} can sign in now.`); }}>
                    <label className={LABEL}>Name<input className={FIELD} required value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} autoComplete="off" /></label>
                    <label className={LABEL}>Password, at least {SHORTEST} characters<input className={FIELD} type="password" required minLength={SHORTEST} value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="new-password" /></label>
                    <div><button type="submit" className={MAIN} disabled={busy}>Add</button></div>
                </form>
            </Card>
        </div>
    );
};
