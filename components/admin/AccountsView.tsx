/** Everyone with an account: finding them, adding someone, and the way to each one's own page. */
import React, { useState } from 'react';
import { findPlan, PLANS } from '../../checkoutPrices';
import { accountLink, Badge, count, day, FIELD, LABEL, LENGTHS, LINK, MAIN, PLAIN, Said } from './parts';

export interface Customer {
    id: string; email: string; displayName?: string | null; tier: string | null; tokens: number; createdAt: string; under18?: boolean;
    /** Set while they pay for a plan through Stripe */
    subscriptionId: string | null;
    givenPlan?: string | null; givenUntil?: string | null;
    /** False for someone an admin added who has not come yet */
    signedUp: boolean;
    confirmed: boolean; blocked: boolean; admin: boolean;
    /** Tokens used in the last 30 days */
    used30: number;
    /** The last time they used the AI or saved a story */
    activeAt: string | null;
}

export const planText = (c: Customer) => c.subscriptionId ? `${c.tier}, paid` : c.givenPlan ? `${c.tier}, given ${c.givenUntil ? `until ${day(c.givenUntil)}` : 'with no end date'}` : c.tier || 'Free';

export const Badges: React.FC<{ customer: Customer }> = ({ customer: c }) => (
    <span className="inline-flex flex-wrap gap-1 empty:hidden">
        {c.admin && <Badge>Admin</Badge>}
        {c.blocked && <Badge tone="bad">Blocked</Badge>}
        {c.under18 && <Badge tone="warn">Locked, under 18</Badge>}
        {!c.signedUp ? <Badge tone="warn">Not signed up yet</Badge> : !c.confirmed && <Badge tone="warn">Email not confirmed</Badge>}
    </span>
);

const SHOW: [string, string, (c: Customer) => boolean][] = [
    ['all', 'Everyone', () => true],
    ['paid', 'Pay for a plan', c => !!c.subscriptionId],
    ['given', 'Have a given plan', c => !c.subscriptionId && !!c.givenPlan],
    ['free', 'On Free', c => !c.subscriptionId && !c.givenPlan],
    ['waiting', 'Not signed up or confirmed', c => !c.signedUp || !c.confirmed],
    ['stopped', 'Blocked or locked', c => c.blocked || !!c.under18],
    ['admins', 'Admins', c => c.admin],
];
const time = (at: string | null) => (at ? new Date(at).getTime() : 0);
const SORT: [string, string, (a: Customer, b: Customer) => number][] = [
    ['new', 'Newest first', (a, b) => time(b.createdAt) - time(a.createdAt)],
    ['active', 'Active most recently', (a, b) => time(b.activeAt) - time(a.activeAt)],
    ['used', 'Used the most tokens', (a, b) => b.used30 - a.used30],
    ['tokens', 'Most tokens left', (a, b) => b.tokens - a.tokens],
    ['email', 'Email, A to Z', (a, b) => a.email.localeCompare(b.email)],
];

const AddAccount: React.FC<{ added: (email: string, text: string) => void; cancel: () => void }> = ({ added, cancel }) => {
    const [form, setForm] = useState({ email: '', name: '', plan: '', months: '1', tokens: '', notes: '', invite: true });
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: e.target.value }));
    const chosen = findPlan(form.plan);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setProblem('');
        try {
            const res = await fetch('/api/admin/customers', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, tokens: Number(form.tokens || 0), months: form.months ? Number(form.months) : null }),
            });
            const answer = await res.json().catch(() => ({}));
            if (res.ok) return added(answer.email, answer.message);
            setProblem(answer.error || 'That did not work. Nobody was added.');
        } catch { setProblem('The server did not answer. Reload the list to see whether they were added.'); }
        setBusy(false);
    };
    return (
        <form onSubmit={submit} className="space-y-4 border-b border-slate-200 bg-slate-50 p-4 md:p-6" aria-label="Add someone">
            <div>
                <h2 className="text-base font-bold text-slate-900">Add someone</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-700">They sign up with this address and find their account ready. They still give their date of birth, because the site is 18 and over, and confirm the address with the emailed code before they can use any tokens. That code also brings the usual free tokens.</p>
            </div>
            {problem && <Said said={{ ok: false, text: problem }} />}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className={LABEL}>Email address<input className={FIELD} type="email" required value={form.email} onChange={set('email')} autoComplete="off" /></label>
                <label className={LABEL}>Name, if you like<input className={FIELD} maxLength={80} value={form.name} onChange={set('name')} autoComplete="off" /></label>
                <label className={LABEL}>Plan
                    <select className={FIELD} value={form.plan} onChange={set('plan')}><option value="">Free</option>{PLANS.map(p => <option key={p.id} value={p.id}>{p.name}, {count(p.tokens)} tokens a month</option>)}</select>
                </label>
                {chosen && <label className={LABEL}>For how long<select className={FIELD} value={form.months} onChange={set('months')}>{LENGTHS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>}
                <label className={LABEL}>Extra tokens<input className={FIELD} type="number" min="0" max="100000" step="1" placeholder="0" value={form.tokens} onChange={set('tokens')} /></label>
                <label className={`${LABEL} md:col-span-2`}>Your notes about them<textarea className={FIELD} rows={2} maxLength={2000} value={form.notes} onChange={set('notes')} /></label>
            </div>
            {chosen && <p className="text-sm text-slate-700">The plan starts today and is not charged.</p>}
            <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={form.invite} onChange={e => setForm(f => ({ ...f, invite: e.target.checked }))} />Email them an invitation with the link and what is on their account</label>
            <div className="flex flex-wrap gap-2"><button type="submit" className={MAIN} disabled={busy}>{form.invite ? 'Add and invite' : 'Add'}</button><button type="button" className={PLAIN} onClick={cancel}>Cancel</button></div>
        </form>
    );
};

const CELL = 'px-4 py-3 align-top', RIGHT = `${CELL} text-right tabular-nums`;

export const AccountsView: React.FC<{ customers: Customer[]; reload: () => Promise<void> }> = ({ customers, reload }) => {
    const [search, setSearch] = useState('');
    const [show, setShow] = useState('all');
    const [sort, setSort] = useState('new');
    const [adding, setAdding] = useState(false);
    const [said, setSaid] = useState('');
    const wanted = search.trim().toLowerCase();
    const shown = customers.filter(SHOW.find(([id]) => id === show)![2])
        .filter(c => `${c.email} ${c.displayName || ''}`.toLowerCase().includes(wanted)).sort(SORT.find(([id]) => id === sort)![2]);
    return (
        <div>
            <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4 md:px-6">
                <label className={`${LABEL} w-full sm:w-64`}>Find an account
                    <input className={FIELD} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Email or name" />
                </label>
                <label className={LABEL}>Show<select className={FIELD} value={show} onChange={e => setShow(e.target.value)}>{SHOW.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
                <label className={LABEL}>Order<select className={FIELD} value={sort} onChange={e => setSort(e.target.value)}>{SORT.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
                <div className="flex gap-2 sm:ml-auto">
                    <button type="button" className={PLAIN} onClick={() => { void reload(); }}>Reload</button>
                    <button type="button" className={MAIN} aria-expanded={adding} onClick={() => { setSaid(''); setAdding(!adding); }}>Add someone</button>
                </div>
            </div>
            {said && <div className="p-4 md:px-6"><Said said={{ ok: true, text: said }} /></div>}
            {adding && <AddAccount cancel={() => setAdding(false)} added={(_email, text) => { setAdding(false); setSaid(text); void reload(); }} />}
            <p className="px-4 pt-4 text-sm text-slate-700 md:px-6">{shown.length === customers.length ? `${count(customers.length)} ${customers.length === 1 ? 'account' : 'accounts'}` : `${count(shown.length)} of ${count(customers.length)} accounts`}</p>
            {shown.length === 0 ? <p className="p-6 text-sm text-slate-700">{customers.length ? 'No account matches.' : 'No accounts yet.'}</p> : (
                <>
                    <div className="hidden overflow-x-auto p-2 md:block">
                        <table className="w-full text-left text-sm text-slate-900">
                            <thead><tr className="text-xs text-slate-600"><th className={CELL}>Account</th><th className={CELL}>Plan</th><th className={RIGHT}>Tokens left</th><th className={RIGHT}>Used in 30 days</th><th className={CELL}>Last active</th><th className={CELL}>Joined</th></tr></thead>
                            <tbody>{shown.map(c => (
                                <tr key={c.id} className="border-t border-slate-200 hover:bg-slate-50">
                                    <td className={CELL}><a className={`${LINK} break-all`} href={accountLink(c.email)}>{c.email}</a>{c.displayName && <span className="block text-xs text-slate-600">{c.displayName}</span>}<span className="block pt-1 has-[span:empty]:hidden"><Badges customer={c} /></span></td>
                                    <td className={CELL}>{planText(c)}</td><td className={`${RIGHT} font-semibold`}>{count(c.tokens)}</td><td className={RIGHT}>{count(c.used30)}</td>
                                    <td className={CELL}>{c.activeAt ? day(c.activeAt) : 'Not yet'}</td><td className={CELL}>{day(c.createdAt)}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                    <ul className="divide-y divide-slate-200 md:hidden">
                        {shown.map(c => (
                            <li key={c.id} className="p-4 text-sm text-slate-900">
                                <a className={`${LINK} break-words`} href={accountLink(c.email)}>{c.email}</a> <Badges customer={c} />
                                <p className="mt-1">{planText(c)}. {count(c.tokens)} tokens left, {count(c.used30)} used in 30 days.</p>
                                <p className="text-xs text-slate-600">{c.displayName && `${c.displayName}, `}joined {day(c.createdAt)}, {c.activeAt ? `last active ${day(c.activeAt)}` : 'not active yet'}</p>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
};
