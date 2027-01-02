/** What several admin pages share: cards, buttons, a chart of days, and how numbers and dates are written. */
import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PLANS } from '../../checkoutPrices';

export const FIELD = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
export const LABEL = 'block text-sm font-semibold text-slate-800';
export const MAIN = 'rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50';
export const PLAIN = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50';
export const LINK = 'font-semibold text-blue-700 underline';
export const LENGTHS: [string, string][] = [['1', '1 month'], ['3', '3 months'], ['6', '6 months'], ['12', '12 months'], ['', 'Until I end it']];

export const count = (n: number) => n.toLocaleString('en-US');
export const tokenCount = (n: number) => `${count(n)} ${n === 1 ? 'token' : 'tokens'}`;
/** Our costs are often under a cent, which must not look like nothing */
export const dollars = (n: number) => n > 0 && n < 0.01 ? 'under $0.01' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const day = (time: string) => new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export const when = (time: string) => new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Noon keeps the date the same in every time zone */
export const shortDay = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const planName = (id?: string | null) => PLANS.find(p => p.id === id)?.name || 'Free';

/** Where one account's page is */
export const accountLink = (email: string) => `#memberships/${encodeURIComponent(email)}`;

/** One line of what admins changed */
export interface Entry { id: number; by: string; action: string; at: string; metadata: { tokens?: number; balance?: number; plan?: string | null; months?: number | null; note?: string } }
export function entryText({ action, metadata: m }: Entry): string {
    const tokens = m.tokens || 0;
    switch (action) {
        case 'plan_given': return `Gave ${planName(m.plan)} ${m.months ? `for ${m.months} ${m.months === 1 ? 'month' : 'months'}` : 'with no end date'}, with ${count(tokens)} tokens`;
        case 'plan_month': return `${count(tokens)} tokens for another month of ${planName(m.plan)}`;
        case 'plan_ended': return `${planName(m.plan)} came to its end${tokens ? `, after a last ${count(tokens)} tokens` : ''}`;
        case 'plan_removed': return 'Ended the given plan';
        case 'tokens_set': return `Set the balance to ${tokenCount(tokens)}`;
        case 'tokens_changed': return tokens < 0 ? `Took away ${tokenCount(-tokens)}` : `Added ${tokenCount(tokens)}`;
        case 'account_added': return 'Added the account';
        case 'invited': return 'Sent an invitation';
        case 'blocked': return 'Blocked the account';
        case 'unblocked': return 'Let them sign in again';
        case 'admin_given': return 'Gave admin rights';
        case 'admin_removed': return 'Took away admin rights';
        default: return action.replace(/_/g, ' ');
    }
}

export const Card: React.FC<{ title?: string; children: React.ReactNode }> = ({ title, children }) => (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">{title && <h2 className="text-sm font-bold text-slate-800">{title}</h2>}{children}</section>
);
export const Tile: React.FC<{ label: string; value: string; note?: React.ReactNode }> = ({ label, value, note }) => (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-700">{label}</h2>
        <p className="mt-1 break-words text-2xl font-black text-slate-900">{value}</p>
        {note && <p className="mt-1 text-xs text-slate-600">{note}</p>}
    </section>
);
export const Badge: React.FC<{ tone?: 'plain' | 'warn' | 'bad'; children: React.ReactNode }> = ({ tone = 'plain', children }) => (
    <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${{ plain: 'border-slate-300 bg-slate-50 text-slate-700', warn: 'border-amber-300 bg-amber-50 text-amber-900', bad: 'border-red-300 bg-red-50 text-red-900' }[tone]}`}>{children}</span>
);
export const Said: React.FC<{ said?: { ok: boolean; text: string } }> = ({ said }) => said
    ? <p role={said.ok ? 'status' : 'alert'} className={`rounded-lg border px-4 py-3 text-sm font-semibold ${said.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>{said.text}</p> : null;

export const Ranges: React.FC<{ range: number; setRange: (days: number) => void }> = ({ range, setRange }) => (
    <div className="flex gap-2" role="group" aria-label="Days to show">
        {[7, 30, 90].map(n => (
            <button key={n} type="button" onClick={() => setRange(n)} aria-pressed={range === n}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${range === n ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>Last {n} days</button>
        ))}
    </div>
);

/** A round top for a chart, whose half is easy to read too */
export const topOf = (most: number): number => {
    if (most <= 0) return 4;
    const unit = 10 ** Math.floor(Math.log10(most));
    return [2, 4, 6, 8, 10].map(n => n * unit).find(top => top >= most)!;
};
/** One bar a day. The numbers are also in words or a table near it, so screen readers skip the drawing. */
export const DayBars: React.FC<{ bars: { day: string; n: number }[]; label: string; write?: (n: number) => string; whole?: boolean }> = ({ bars, label, write = count, whole = true }) => {
    const data = bars.map(b => ({ ...b, n: Math.max(0, b.n) }));
    const most = Math.max(whole ? 4 : 0, ...data.map(d => d.n));
    const top = topOf(most);
    return (
        <div className="mt-3 h-32" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 4, right: 22, left: 0, bottom: 0 }} barCategoryGap={2}>
                    <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} minTickGap={40} />
                    <YAxis allowDecimals={!whole} width={44} tickFormatter={n => write(Number(n))} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} domain={[0, top]} ticks={[0, top / 2, top]} />
                    <Tooltip cursor={{ fill: '#f1f5f9' }} labelFormatter={d => shortDay(String(d))} formatter={value => [write(Number(value)), label]} />
                    <Bar dataKey="n" fill="#257de0" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

export interface Use { tokens: number; requests: number; cost: number }
/** What the tokens went on, most first, with a bar for the share */
export const Kinds: React.FC<{ kinds: (Use & { kind: string })[] }> = ({ kinds }) => {
    const byTokens = kinds.some(k => k.tokens > 0), size = (k: Use) => Math.max(0, byTokens ? k.tokens : k.cost);
    const most = Math.max(...kinds.map(size), 0) || 1;
    if (!kinds.length) return <p className="mt-3 text-sm text-slate-700">Nothing yet.</p>;
    return (
        <ul className="mt-3 space-y-3">
            {kinds.map(k => (
                <li key={k.kind} className="text-sm">
                    <p className="flex justify-between gap-3"><span className="text-slate-800">{k.kind}</span><span className="text-right font-semibold tabular-nums text-slate-900">{tokenCount(k.tokens)}<span className="font-normal text-slate-600">, cost us {dollars(k.cost)}</span></span></p>
                    <div className="mt-1 h-2 rounded bg-slate-100" aria-hidden="true"><div className="h-2 rounded" style={{ width: `${size(k) / most * 100}%`, backgroundColor: '#257de0' }} /></div>
                </li>
            ))}
        </ul>
    );
};

/** Asks the server again whenever the address changes or `again` is called. Keeps the old answer while it waits. */
export function useAnswer<T>(path: string) {
    const [answer, setAnswer] = useState<{ path: string; data: T }>();
    const [failed, setFailed] = useState<number>();
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let current = true;
        setFailed(undefined);
        fetch(path).then(async res => { if (!res.ok) throw res.status; return res.json(); })
            .then(data => { if (current) setAnswer({ path, data }); }, status => { if (current) setFailed(typeof status === 'number' ? status : 0); });
        return () => { current = false; };
    }, [path, attempt]);
    return { data: answer?.data, failed, again: useCallback(() => setAttempt(n => n + 1), []) };
}
export const Waiting: React.FC<{ failed?: number; again: () => void }> = ({ failed, again }) => failed === undefined
    ? <p className="p-8 text-sm text-slate-600">Loading…</p>
    : <p className="p-8 text-sm text-slate-700" role="alert">This could not be loaded. <button type="button" className={LINK} onClick={again}>Try again</button></p>;
