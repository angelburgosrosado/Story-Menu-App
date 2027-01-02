/** Everyone with an account: what they have, and giving them a plan or tokens without a payment. */
import React, { useCallback, useEffect, useState } from 'react';
import { PLANS } from '../../checkoutPrices';

export interface Customer {
    id: string; email: string; displayName?: string | null; tier: string | null; tokens: number; createdAt: string; under18?: boolean;
    /** Set while they pay for a plan through Stripe */
    subscriptionId: string | null;
    givenPlan?: string | null; givenUntil?: string | null;
}
interface Entry { id: number; by: string; action: string; at: string; metadata: { tokens?: number; balance?: number; plan?: string | null; months?: number | null; note?: string } }

const LENGTHS: [string, string][] = [['1', '1 month'], ['3', '3 months'], ['6', '6 months'], ['12', '12 months'], ['', 'Until I end it']];
const count = (n: number) => n.toLocaleString('en-US');
const day = (time: string) => new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const planName = (id?: string | null) => PLANS.find(p => p.id === id)?.name || 'Free';

const planText = (c: Customer) => c.subscriptionId ? `${c.tier}, paid` : c.givenPlan ? `${c.tier}, given ${c.givenUntil ? `until ${day(c.givenUntil)}` : 'with no end date'}` : c.tier || 'Free';

function entryText({ action, metadata: m }: Entry): string {
    const tokens = m.tokens || 0;
    switch (action) {
        case 'plan_given': return `Gave ${planName(m.plan)} ${m.months ? `for ${m.months} ${m.months === 1 ? 'month' : 'months'}` : 'with no end date'}, with ${count(tokens)} tokens`;
        case 'plan_month': return `${count(tokens)} tokens for another month of ${planName(m.plan)}`;
        case 'plan_ended': return `${planName(m.plan)} came to its end${tokens ? `, after a last ${count(tokens)} tokens` : ''}`;
        case 'plan_removed': return 'Ended the given plan';
        case 'tokens_set': return `Set the balance to ${count(tokens)} tokens`;
        default: return tokens < 0 ? `Took away ${count(-tokens)} tokens` : `Added ${count(tokens)} tokens`;
    }
}

const FIELD = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const LABEL = 'block text-sm font-semibold text-slate-800';
const MAIN = 'rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50';
const PLAIN = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50';

const AccountPanel: React.FC<{ customer: Customer; reload: () => Promise<void> }> = ({ customer: c, reload }) => {
    const [amount, setAmount] = useState('');
    const [plan, setPlan] = useState(c.givenPlan || PLANS[0].id);
    const [months, setMonths] = useState('1');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [said, setSaid] = useState<{ ok: boolean; text: string }>();
    const [history, setHistory] = useState<Entry[] | 'failed'>();
    const path = `/api/admin/customers/${encodeURIComponent(c.email)}`;

    const loadHistory = useCallback(() => fetch(`${path}/history`).then(res => { if (!res.ok) throw new Error(); return res.json(); }).then(setHistory, () => setHistory('failed')), [path]);
    useEffect(() => { void loadHistory(); }, [loadHistory]);

    /** Sends one change. The fields are emptied only once it is saved. */
    const send = async (method: string, where: string, body?: object) => {
        setBusy(true); setSaid(undefined);
        try {
            const res = await fetch(path + where, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify({ ...body, note }) });
            const answer = await res.json().catch(() => ({}));
            setSaid({ ok: res.ok, text: res.ok ? answer.message || 'Saved.' : answer.error || 'That did not work. Nothing was changed.' });
            if (res.ok) { setAmount(''); setNote(''); await reload(); if (method !== 'DELETE') await loadHistory(); }
        } catch { setSaid({ ok: false, text: 'The server did not answer. Reload the list to see whether it was saved.' }); }
        setBusy(false);
    };
    const tokens = Number(amount), valid = Number.isInteger(tokens) && tokens > 0;
    const chosen = PLANS.find(p => p.id === plan)!;

    return (
        <div className="space-y-5 border-t border-slate-200 bg-slate-50 p-4 md:p-6">
            {said && <p role={said.ok ? 'status' : 'alert'} className={`rounded-lg border px-4 py-3 text-sm font-semibold ${said.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>{said.text}</p>}
            <label className={LABEL}>Note for the history, if you like
                <input className={FIELD} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="Why they get this" />
            </label>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-slate-900">Tokens</h3>
                    <p className="mt-1 text-sm text-slate-600">They have {count(c.tokens)}.</p>
                    <label className={`${LABEL} mt-3`}>How many
                        <input className={FIELD} type="number" min="1" max="100000" step="1" value={amount} onChange={e => setAmount(e.target.value)} />
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={MAIN} disabled={busy || !valid} onClick={() => { void send('POST', '/tokens', { amount: tokens }); }}>Add tokens</button>
                        <button type="button" className={PLAIN} disabled={busy || !valid} onClick={() => { void send('POST', '/tokens', { amount: -tokens }); }}>Take away</button>
                    </div>
                </section>
                <section className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-slate-900">Plan</h3>
                    <p className="mt-1 text-sm text-slate-600">Now: {planText(c)}.</p>
                    {c.subscriptionId ? <p className="mt-3 text-sm text-slate-800">They pay for this plan, so change or cancel it in Stripe. You can still add tokens here.</p> : <>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                            <label className={LABEL}>Plan
                                <select className={FIELD} value={plan} onChange={e => setPlan(e.target.value)}>{PLANS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                            </label>
                            <label className={LABEL}>For how long
                                <select className={FIELD} value={months} onChange={e => setMonths(e.target.value)}>{LENGTHS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
                            </label>
                        </div>
                        <p className="mt-2 text-sm text-slate-600">Adds {count(chosen.tokens)} tokens now{months !== '1' && ' and again every month'}. They are not charged.{c.givenPlan && ' It starts today and replaces the plan they have.'}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            <button type="button" className={MAIN} disabled={busy} onClick={() => { void send('POST', '/plan', { plan, months: months ? Number(months) : null }); }}>Give {chosen.name}</button>
                            {c.tier && c.tier !== 'Free' && <button type="button" className={PLAIN} disabled={busy} onClick={() => { void send('POST', '/plan', { plan: 'free' }); }}>End the plan, keep the tokens</button>}
                        </div>
                    </>}
                </section>
            </div>
            <section>
                <h3 className="text-sm font-bold text-slate-900">History</h3>
                {history === 'failed' ? <p className="mt-2 text-sm text-slate-700">The history could not be loaded.</p> : !history ? <p className="mt-2 text-sm text-slate-600">Loading…</p>
                    : history.length === 0 ? <p className="mt-2 text-sm text-slate-600">Nothing given by hand yet.</p> : (
                        <ul className="mt-2 divide-y divide-slate-200">
                            {history.map(entry => (
                                <li key={entry.id} className="py-2 text-sm text-slate-900">{entryText(entry)}
                                    <span className="block break-words text-xs text-slate-600">{day(entry.at)}, by {entry.by}. Balance after: {count(entry.metadata.balance || 0)}.{entry.metadata.note && ` Note: ${entry.metadata.note}`}</span>
                                </li>
                            ))}
                        </ul>
                    )}
            </section>
            <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-sm font-semibold">
                {c.under18 && <button type="button" className="text-amber-800 underline" disabled={busy} onClick={() => { if (confirm(`${c.email} gave a date of birth under 18. Ask again?`)) void send('POST', '/ask-age', {}); }}>Locked, under 18. Ask for the age again</button>}
                <button type="button" className="text-red-700 underline" disabled={busy} onClick={() => { if (confirm(`Delete ${c.email} and everything saved under it? This cannot be undone.`)) void send('DELETE', ''); }}>Delete this account</button>
            </div>
        </div>
    );
};

export const AccountsView: React.FC<{ customers: Customer[]; reload: () => Promise<void> }> = ({ customers, reload }) => {
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState('');
    const wanted = search.trim().toLowerCase();
    const shown = customers.filter(c => `${c.email} ${c.displayName || ''}`.toLowerCase().includes(wanted));
    return (
        <div>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 p-4 md:px-6">
                <label className={`${LABEL} w-full max-w-sm`}>Find an account
                    <input className={FIELD} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Email or name" />
                </label>
                <button type="button" className={PLAIN} onClick={() => { void reload(); }}>Reload</button>
            </div>
            {shown.length === 0 ? <p className="p-6 text-sm text-slate-700">{customers.length ? 'No account matches.' : 'No accounts yet.'}</p> : (
                <ul className="divide-y divide-slate-200">
                    {shown.map(c => (
                        <li key={c.id}>
                            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 md:px-6">
                                <div className="min-w-0 flex-1 basis-56">
                                    <p className="break-words text-sm font-semibold text-slate-900">{c.email}</p>
                                    <p className="text-xs text-slate-600">{c.displayName ? `${c.displayName}, joined` : "Joined"} {day(c.createdAt)}{c.under18 && <strong className="text-amber-800">, locked: under 18</strong>}</p>
                                </div>
                                <p className="basis-48 text-sm text-slate-800">{planText(c)}</p>
                                <p className="basis-24 text-sm font-semibold tabular-nums text-slate-900">{count(c.tokens)} tokens</p>
                                <button type="button" className={PLAIN} aria-expanded={open === c.id} aria-label={`${open === c.id ? 'Close' : 'Manage'} ${c.email}`} onClick={() => setOpen(open === c.id ? '' : c.id)}>{open === c.id ? 'Close' : 'Manage'}</button>
                            </div>
                            {open === c.id && <AccountPanel customer={c} reload={reload} />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};
