/** The first admin page: the state of the site on one screen. */
import React from 'react';
import { accountLink, Card, count, day, DayBars, dollars, entryText, LINK, Tile, useAnswer, Waiting, when } from './parts';
import type { Entry, Use } from './parts';

interface Overview {
    accounts: number; newAccounts: number; active: number; paying: number; given: number; purchases: number; held: number; problems: number; countingSince: string | null;
    days: (Use & { day: string })[]; free: { used: number; limit: number };
    newest: { email: string; name: string | null; tier: string | null; at: string }[];
    changes: (Entry & { email: string })[];
}

export const OverviewView: React.FC<{ flagged: number }> = ({ flagged }) => {
    const { data, failed, again } = useAnswer<Overview>('/api/admin/overview');
    if (!data) return <Waiting failed={failed} again={again} />;
    const sum = (key: keyof Use) => data.days.reduce((n, d) => n + d[key], 0);
    const today = data.days[data.days.length - 1];
    return (
        <div className="space-y-4 bg-slate-50 p-3 md:p-6">
            {(data.problems > 0 || flagged > 0) && (
                <ul className="space-y-1 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                    {data.problems > 0 && <li>{data.problems === 1 ? '1 problem' : `${data.problems} problems`} in the last 24 hours. <a className="font-semibold underline" href="#dashboard">See what broke</a></li>}
                    {flagged > 0 && <li>{flagged === 1 ? '1 thing is' : `${flagged} things are`} waiting for moderation. <a className="font-semibold underline" href="#moderation">Open the queue</a></li>}
                </ul>
            )}
            <p className="text-sm text-slate-700">The last 30 days, unless it says otherwise.</p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile label="Accounts" value={count(data.accounts)} note={`${count(data.newAccounts)} new. All time.`} />
                <Tile label="Active people" value={count(data.active)} note="Used the AI or saved a story" />
                <Tile label="On a plan now" value={count(data.paying + data.given)} note={`${count(data.paying)} paid, ${count(data.given)} given by you`} />
                <Tile label="Purchases" value={count(data.purchases)} note="Packs, plans and renewals, without refunds" />
                <Tile label="Tokens used" value={count(sum('tokens'))} note={`${count(today.tokens)} today`} />
                <Tile label="AI cost" value={dollars(sum('cost'))} note={`Estimate. ${dollars(today.cost)} today`} />
                <Tile label="Tokens people hold" value={count(data.held)} note="Not used yet, right now" />
                <Tile label="Free tokens today" value={data.free.limit ? `${Math.min(100, Math.round(data.free.used / data.free.limit * 100))}%` : 'Off'} note={`${count(data.free.used)} of the ${count(data.free.limit)} that people who never paid share`} />
            </div>
            <Card title="Tokens used each day">
                <DayBars bars={data.days.map(d => ({ day: d.day, n: d.tokens }))} label="Tokens used" />
                <p className="mt-3 text-sm"><a className={LINK} href="#usage">See who used them and on what</a></p>
            </Card>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Card title="Newest accounts">
                    {data.newest.length === 0 ? <p className="mt-3 text-sm text-slate-700">No accounts yet.</p> : (
                        <ul className="mt-2 divide-y divide-slate-100">{data.newest.map(p => (
                            <li key={p.email} className="py-2 text-sm"><a className={`${LINK} break-words`} href={accountLink(p.email)}>{p.email}</a><span className="block text-xs text-slate-600">{p.name && `${p.name}, `}{p.tier || 'Free'}, {day(p.at)}</span></li>
                        ))}</ul>
                    )}
                    <p className="mt-3 text-sm"><a className={LINK} href="#memberships">All accounts</a></p>
                </Card>
                <Card title="Latest changes by admins">
                    {data.changes.length === 0 ? <p className="mt-3 text-sm text-slate-700">None yet.</p> : (
                        <ul className="mt-2 divide-y divide-slate-100">{data.changes.map(c => (
                            <li key={c.id} className="py-2 text-sm text-slate-900">{entryText(c)}<span className="block break-words text-xs text-slate-600"><a className={LINK} href={accountLink(c.email)}>{c.email}</a>, {when(c.at)}, by {c.by}</span></li>
                        ))}</ul>
                    )}
                </Card>
            </div>
        </div>
    );
};
