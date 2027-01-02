/** Token use: how many tokens people use, who and on what, and what the AI services cost us for it. */
import React, { useState } from 'react';
import { accountLink, Card, count, tokenCount, day, DayBars, dollars, Kinds, LINK, Ranges, shortDay, Tile, useAnswer, Waiting, when } from './parts';
import type { Use } from './parts';

interface Usage {
    days: (Use & { day: string })[]; kinds: (Use & { kind: string })[]; models: { model: string; requests: number; cost: number }[];
    people: (Use & { email: string | null; name: string | null; balance: number | null })[];
    recent: { at: string; kind: string; tokens: number; email: string | null }[];
    held: number; countingSince: string | null; free: { used: number; limit: number };
}
const CELL = 'py-2 pr-4', RIGHT = 'py-2 pl-4 text-right tabular-nums';

export const UsageView: React.FC = () => {
    const [range, setRange] = useState(30);
    const { data, failed, again } = useAnswer<Usage>(`/api/admin/usage?days=${range}`);
    if (!data || failed !== undefined) return <Waiting failed={failed} again={again} />;
    const sum = (key: keyof Use) => data.days.reduce((n, d) => n + d[key], 0);
    const today = data.days[data.days.length - 1];
    return (
        <div className="space-y-4 bg-slate-50 p-3 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Ranges range={range} setRange={setRange} />
                <p className="text-xs text-slate-600">{data.countingSince ? `Tokens are counted since ${day(data.countingSince)}.` : 'No tokens counted yet: counting starts with the next one used.'} Costs go back further. Days are in Florida time.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile label="Tokens used" value={count(sum('tokens'))} note={`${count(today.tokens)} today`} />
                <Tile label="AI cost" value={dollars(sum('cost'))} note={`Estimate. ${dollars(today.cost)} today`} />
                <Tile label="AI requests" value={count(sum('requests'))} note="One drawing can take several" />
                <Tile label="Tokens people hold" value={count(data.held)} note="Not used yet, right now" />
            </div>
            <Card title="Free tokens today">
                <p className="mt-1 text-sm text-slate-700">People who never paid used {count(data.free.used)} of the {count(data.free.limit)} tokens they share each day. At the limit, they wait until the next day. This day starts at midnight UTC.</p>
                <div className="mt-3 h-2 rounded bg-slate-100" aria-hidden="true"><div className="h-2 rounded" style={{ width: `${data.free.limit ? Math.min(100, data.free.used / data.free.limit * 100) : 0}%`, backgroundColor: '#257de0' }} /></div>
            </Card>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card title="Tokens used each day"><DayBars bars={data.days.map(d => ({ day: d.day, n: d.tokens }))} label="Tokens used" /></Card>
                <Card title="AI cost each day"><DayBars bars={data.days.map(d => ({ day: d.day, n: d.cost }))} label="AI cost" write={n => `$${n.toFixed(n && n < 0.1 ? 3 : 2)}`} whole={false} /></Card>
                <Card title="What they were used for"><Kinds kinds={data.kinds} /></Card>
                <Card title="AI models">
                    {data.models.length === 0 ? <p className="mt-3 text-sm text-slate-700">Nothing yet.</p> : (
                        <div className="overflow-x-auto"><table className="mt-2 w-full text-left text-sm text-slate-900">
                            <thead><tr className="text-xs text-slate-600"><th className={CELL}>Model</th><th className={RIGHT}>Requests</th><th className={RIGHT}>Cost</th></tr></thead>
                            <tbody>{data.models.map(m => <tr key={m.model} className="border-t border-slate-100"><td className={`${CELL} break-all`}>{m.model}</td><td className={RIGHT}>{count(m.requests)}</td><td className={RIGHT}>{dollars(m.cost)}</td></tr>)}</tbody>
                        </table></div>
                    )}
                </Card>
            </div>
            <Card title="Who used the most">
                {data.people.length === 0 ? <p className="mt-3 text-sm text-slate-700">Nobody in these days.</p> : (
                    <div className="overflow-x-auto"><table className="mt-2 w-full text-left text-sm text-slate-900">
                        <thead><tr className="text-xs text-slate-600"><th className={CELL}>Account</th><th className={RIGHT}>Tokens used</th><th className={`${RIGHT} hidden sm:table-cell`}>AI requests</th><th className={RIGHT}>Cost to us</th><th className={`${RIGHT} hidden sm:table-cell`}>Tokens left</th></tr></thead>
                        <tbody>{data.people.map(p => (
                            <tr key={p.email || ''} className="border-t border-slate-100">
                                <td className={CELL}>{p.email ? <a className={`${LINK} break-all`} href={accountLink(p.email)}>{p.email}</a> : 'Deleted accounts and the admin password'}</td>
                                <td className={`${RIGHT} font-semibold`}>{count(p.tokens)}</td><td className={`${RIGHT} hidden sm:table-cell`}>{count(p.requests)}</td><td className={RIGHT}>{dollars(p.cost)}</td><td className={`${RIGHT} hidden sm:table-cell`}>{p.balance === null ? '' : count(p.balance)}</td>
                            </tr>
                        ))}</tbody>
                    </table></div>
                )}
            </Card>
            <Recent recent={data.recent} />
            <Card>
                <details>
                    <summary className="cursor-pointer text-sm font-bold text-slate-800">Every day as a table</summary>
                    <table className="mt-3 w-full text-left text-sm text-slate-900">
                        <thead><tr className="text-xs text-slate-600"><th className={CELL}>Day</th><th className={RIGHT}>Tokens</th><th className={RIGHT}>AI requests</th><th className={RIGHT}>Cost</th></tr></thead>
                        <tbody>{[...data.days].reverse().map(d => <tr key={d.day} className="border-t border-slate-100"><td className={CELL}>{shortDay(d.day)}</td><td className={RIGHT}>{count(d.tokens)}</td><td className={RIGHT}>{count(d.requests)}</td><td className={RIGHT}>{dollars(d.cost)}</td></tr>)}</tbody>
                    </table>
                </details>
            </Card>
        </div>
    );
};

/** The latest single uses, of everyone or of one account */
export const Recent: React.FC<{ recent: Usage['recent']; one?: boolean }> = ({ recent, one }) => (
    <Card title="Latest use">
        {recent.length === 0 ? <p className="mt-3 text-sm text-slate-700">Nothing yet.</p> : (
            <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto" tabIndex={0} aria-label="Latest use">
                {recent.map((r, i) => (
                    <li key={i} className="flex justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 text-slate-900">{r.kind}<span className="block break-words text-xs text-slate-600">{!one && `${r.email || 'Deleted account'}, `}{when(r.at)}</span></span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{r.tokens < 0 ? `${count(-r.tokens)} given back` : tokenCount(r.tokens)}</span>
                    </li>
                ))}
            </ul>
        )}
    </Card>
);
