/** One account: what they have and use, and everything an admin can do for it. */
import React, { useState } from 'react';
import { PLANS } from '../../checkoutPrices';
import { requestPasswordReset } from '../../signIn';
import { Badges, planText } from './AccountsView';
import type { Customer } from './AccountsView';
import { Card, count, day, DayBars, dollars, entryText, FIELD, Kinds, LABEL, LENGTHS, LINK, MAIN, PLAIN, Said, Tile, useAnswer, Waiting } from './parts';
import type { Entry, Use } from './parts';
import { Recent } from './UsageView';

interface Details extends Customer {
    phone: string | null; company: string | null; notes: string | null; stories: number; canEmail: boolean;
    usage: { days: (Use & { day: string })[]; kinds: (Use & { kind: string })[]; recent: { at: string; kind: string; tokens: number; email: string | null }[] };
    purchases: { at: string; tokens: number; refunded: boolean }[];
}
type Send = (method: string, where: string, body?: object) => Promise<boolean>;

export const AccountPage: React.FC<{ email: string; myEmail: string; reload: () => Promise<void> }> = ({ email, myEmail, reload }) => {
    const path = `/api/admin/customers/${encodeURIComponent(email)}`;
    const { data: c, failed, again } = useAnswer<Details>(path);
    const history = useAnswer<Entry[]>(`${path}/history`);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [said, setSaid] = useState<{ ok: boolean; text: string }>();
    const [gone, setGone] = useState(false);
    const back = <a className={`${LINK} text-sm`} href="#memberships">All accounts</a>;

    const say = (ok: boolean, text: string) => { setSaid({ ok, text }); document.getElementById('account-top')?.scrollIntoView({ block: 'nearest' }); };
    /** Sends one change. The note is emptied only once it is saved. */
    const send: Send = async (method, where, body) => {
        setBusy(true); setSaid(undefined);
        let ok = false;
        try {
            const res = await fetch(path + where, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify({ note, ...body }) });
            const answer = await res.json().catch(() => ({}));
            ok = res.ok;
            say(ok, ok ? answer.message || 'Saved.' : answer.error || 'That did not work. Nothing was changed.');
            if (ok) { setNote(''); if (method === 'DELETE') setGone(true); else { again(); history.again(); } void reload(); }
        } catch { say(false, 'The server did not answer. Reload the page to see whether it was saved.'); }
        setBusy(false);
        return ok;
    };
    const sendReset = async () => {
        setBusy(true); setSaid(undefined);
        try { await requestPasswordReset(email); say(true, `A link to set a new password is on its way to ${email}.`); } catch (e: any) { say(false, e.message); }
        setBusy(false);
    };

    if (gone) return <div className="space-y-4 p-4 md:p-6"><Said said={said} />{back}</div>;
    if (failed === 404) return <div className="space-y-4 p-4 md:p-6"><p className="text-sm text-slate-700">There is no account with the address {email}.</p>{back}</div>;
    if (!c) return <div className="p-4 md:p-6">{back}<Waiting failed={failed} again={again} /></div>;
    const me = c.email.toLowerCase() === myEmail.toLowerCase();
    const sum = (key: keyof Use) => c.usage.days.reduce((n, d) => n + d[key], 0);

    return (
        <div id="account-top" className="space-y-4 bg-slate-50 p-3 md:p-6">
            {back}
            <div>
                <h2 className="break-words text-xl font-bold text-slate-900">{c.email}</h2>
                <p className="mt-1 text-sm text-slate-700">{c.displayName && `${c.displayName}, `}{c.signedUp ? 'joined' : 'added'} {day(c.createdAt)}{me && ', this is you'}</p>
                <p className="pt-2 has-[span:empty]:hidden"><Badges customer={c} /></p>
            </div>
            <Said said={said} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile label="Tokens left" value={count(c.tokens)} />
                <Tile label="Used in 30 days" value={count(sum('tokens'))} note={`Cost us ${dollars(sum('cost'))}, an estimate`} />
                <Tile label="Plan" value={c.tier || 'Free'} note={planText(c)} />
                <Tile label="Saved stories" value={count(c.stories)} note={c.activeAt ? `Last active ${day(c.activeAt)}` : 'Not active yet'} />
            </div>

            <Card title="Give or take">
                <label className={`${LABEL} mt-3`}>Note for the history, if you like
                    <input className={FIELD} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="Why they get this" />
                </label>
                <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
                    <Tokens busy={busy} send={send} />
                    <PlanChoice key={`${c.givenPlan}${c.tier}`} customer={c} busy={busy} send={send} />
                </div>
            </Card>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card title="Tokens used each day"><DayBars bars={c.usage.days.map(d => ({ day: d.day, n: d.tokens }))} label="Tokens used" /></Card>
                <Card title="What they were used for"><Kinds kinds={c.usage.kinds} /></Card>
                <Recent recent={c.usage.recent} one />
                <Card title="Purchases">
                    {c.purchases.length === 0 ? <p className="mt-3 text-sm text-slate-700">None yet.</p> : (
                        <ul className="mt-2 divide-y divide-slate-100">{c.purchases.map((p, i) => <li key={i} className="flex justify-between gap-3 py-2 text-sm text-slate-900"><span>{day(p.at)}{p.refunded && ', refunded'}</span><span className="tabular-nums">{count(p.tokens)} tokens</span></li>)}</ul>
                    )}
                </Card>
                <AboutThem key={c.id} customer={c} busy={busy} send={send} />
                <Card title="What admins changed">
                    {!history.data ? <p className="mt-2 text-sm text-slate-700">{history.failed === undefined ? 'Loading…' : 'The history could not be loaded.'}</p>
                        : history.data.length === 0 ? <p className="mt-3 text-sm text-slate-700">Nothing yet.</p> : (
                            <ul className="mt-2 divide-y divide-slate-200">{history.data.map(entry => (
                                <li key={entry.id} className="py-2 text-sm text-slate-900">{entryText(entry)}
                                    <span className="block break-words text-xs text-slate-600">{day(entry.at)}, by {entry.by}.{entry.metadata.balance !== undefined && ` Balance after: ${count(entry.metadata.balance)}.`}{entry.metadata.note && ` Note: ${entry.metadata.note}`}</span>
                                </li>
                            ))}</ul>
                        )}
                </Card>
            </div>

            <Card title="Access">
                <ul className="mt-2 divide-y divide-slate-200">
                    {c.signedUp ? <Action text="Send a link to set a new password. Their old password works until they use it." button="Email the link" busy={busy} run={() => void sendReset()} />
                        : <Action text={c.canEmail ? 'They have not signed up yet. Email them how to do it.' : 'They have not signed up yet. Invitations need email, which is not set up on this server.'} button="Send the invitation" busy={busy || !c.canEmail} run={() => void send('POST', '/invite', {})} />}
                    {c.under18 && <Action text="Locked, because they gave a date of birth under 18. If that was a mistake, they can be asked once more." button="Ask for the age again" busy={busy} run={() => { if (confirm(`${c.email} gave a date of birth under 18. Ask again?`)) void send('POST', '/ask-age', {}); }} />}
                    {me ? null : c.admin ? <Action text="An admin: they can open these pages and change everything here." button="Take away admin rights" busy={busy} run={() => { if (confirm(`Take away the admin rights of ${c.email}?`)) void send('POST', '/admin', { admin: false }); }} />
                        : !c.blocked && !c.under18 && <Action text="Admins can open these pages, see every account and change everything here." button="Make them an admin" busy={busy} run={() => { if (confirm(`Make ${c.email} an admin? They will see every account and can change everything here.`)) void send('POST', '/admin', { admin: true }); }} />}
                    {c.blocked ? <Action text="Blocked: they cannot sign in. Nothing of theirs was removed." button="Let them in again" busy={busy} run={() => void send('POST', '/block', { blocked: false })} />
                        : c.signedUp && !me && !c.admin && <Action text="Blocking signs them out everywhere and keeps them out. Nothing of theirs is removed." button="Block this account" busy={busy} run={() => { if (confirm(`Block ${c.email}?${c.subscriptionId ? ' Stripe goes on charging them for their plan, so cancel it there too.' : ''}`)) void send('POST', '/block', { blocked: true }); }} />}
                    {!me && !c.admin && <Action bad text="Deleting removes the account, its stories and its sign-in, and ends a paid plan. It cannot be undone." button="Delete this account" busy={busy} run={() => { if (confirm(`Delete ${c.email} and everything saved under it? This cannot be undone.`)) void send('DELETE', ''); }} />}
                </ul>
            </Card>
        </div>
    );
};

const Action: React.FC<{ text: string; button: string; busy: boolean; bad?: boolean; run: () => void }> = ({ text, button, busy, bad, run }) => (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
        <p className="min-w-0 flex-1 basis-64 text-sm text-slate-700">{text}</p>
        <button type="button" disabled={busy} onClick={run} className={bad ? 'rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50' : PLAIN}>{button}</button>
    </li>
);

const Tokens: React.FC<{ busy: boolean; send: Send }> = ({ busy, send }) => {
    const [amount, setAmount] = useState('');
    const tokens = Number(amount), valid = Number.isInteger(tokens) && tokens > 0;
    const change = async (by: number) => { if (await send('POST', '/tokens', { amount: by })) setAmount(''); };
    return (
        <section>
            <h3 className="text-sm font-bold text-slate-900">Tokens</h3>
            <label className={`${LABEL} mt-2`}>How many<input className={FIELD} type="number" min="1" max="100000" step="1" value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={MAIN} disabled={busy || !valid} onClick={() => void change(tokens)}>Add tokens</button>
                <button type="button" className={PLAIN} disabled={busy || !valid} onClick={() => void change(-tokens)}>Take away</button>
            </div>
        </section>
    );
};

const PlanChoice: React.FC<{ customer: Customer; busy: boolean; send: Send }> = ({ customer: c, busy, send }) => {
    const [plan, setPlan] = useState(c.givenPlan || PLANS[0].id);
    const [months, setMonths] = useState('1');
    const chosen = PLANS.find(p => p.id === plan)!;
    return (
        <section>
            <h3 className="text-sm font-bold text-slate-900">Plan</h3>
            {c.subscriptionId ? <p className="mt-2 text-sm text-slate-800">They pay for this plan, so change or cancel it in Stripe. You can still add tokens here.</p> : <>
                <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className={LABEL}>Plan<select className={FIELD} value={plan} onChange={e => setPlan(e.target.value)}>{PLANS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                    <label className={LABEL}>For how long<select className={FIELD} value={months} onChange={e => setMonths(e.target.value)}>{LENGTHS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
                </div>
                <p className="mt-2 text-sm text-slate-600">Adds {count(chosen.tokens)} tokens now{months !== '1' && ' and again every month'}. They are not charged.{c.givenPlan && ' It starts today and replaces the plan they have.'}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={MAIN} disabled={busy} onClick={() => void send('POST', '/plan', { plan, months: months ? Number(months) : null })}>Give {chosen.name}</button>
                    {c.tier && c.tier !== 'Free' && <button type="button" className={PLAIN} disabled={busy} onClick={() => void send('POST', '/plan', { plan: 'free' })}>End the plan, keep the tokens</button>}
                </div>
            </>}
        </section>
    );
};

const AboutThem: React.FC<{ customer: Details; busy: boolean; send: Send }> = ({ customer: c, busy, send }) => {
    const [form, setForm] = useState({ phone: c.phone || '', company: c.company || '', notes: c.notes || '' });
    const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: e.target.value }));
    return (
        <Card title="Your notes about them">
            <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void send('PUT', '', form); }}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className={LABEL}>Phone<input className={FIELD} maxLength={50} value={form.phone} onChange={set('phone')} /></label>
                    <label className={LABEL}>Company<input className={FIELD} maxLength={200} value={form.company} onChange={set('company')} /></label>
                </div>
                <label className={LABEL}>Notes<textarea className={FIELD} rows={3} maxLength={2000} value={form.notes} onChange={set('notes')} /></label>
                <p className="text-xs text-slate-600">Only admins see this here, but it is part of the copy people can ask for of everything we hold about them. They change their name themselves.</p>
                <button type="submit" className={PLAIN} disabled={busy}>Save notes</button>
            </form>
        </Card>
    );
};
