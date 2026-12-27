/** The first admin page: how the site is doing each day, and what broke. */
import React, { useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface Day { day: string; visits: number; signups: number; comics: number; purchases: number }
interface Problem { id: number; what: string; where: string; fromBrowser: boolean; times: number; firstAt: string; lastAt: string; emailed: boolean }
interface Numbers { days: Day[]; pages: { page: string; views: number }[]; countingSince: string | null; problems: Problem[]; alerts: { on: boolean; to: string } }

type Count = Exclude<keyof Day, 'day'>;
const COUNTS: { key: Count; label: string; note: string }[] = [
    { key: 'visits', label: 'Visits', note: 'Someone opening the site, once per visit' },
    { key: 'signups', label: 'Sign-ups', note: 'New accounts that still exist' },
    { key: 'comics', label: 'Comics made', note: 'Saved comics with at least one drawing' },
    { key: 'purchases', label: 'Purchases', note: 'Packs, plans and renewals, without refunds' },
];
const PAGES: Record<string, string> = {
    home: 'Homepage', pricing: 'Prices', studio: 'Studio', read: 'Shared comics', signup: 'Sign up', login: 'Sign in', forgot: 'Forgot password',
    reset: 'New password', privacy: 'Privacy', terms: 'Terms', cookies: 'Cookies', dmca: 'Copyright',
};
/** Noon keeps the date the same in every time zone */
const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const when = (time: string) => new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** A round, even top for a chart, so that its middle line is a whole number too */
const topOf = (days: Day[], key: Count) => {
    const most = Math.max(4, ...days.map(d => d[key]));
    const unit = 10 ** Math.floor(Math.log10(most));
    return [2, 4, 6, 8, 10].map(n => n * unit).find(top => top >= most && top % 2 === 0)!;
};

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => <section className="rounded-2xl border border-slate-200 bg-white p-5">{children}</section>;

export const AdminNumbersView: React.FC = () => {
    const [range, setRange] = useState(30);
    const [numbers, setNumbers] = useState<Numbers | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let current = true;
        setFailed(false);
        fetch(`/api/admin/numbers?days=${range}`).then(res => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
            .then(answer => { if (current) setNumbers(answer); }, () => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [range, attempt]);

    if (failed) return <div className="p-8 text-sm text-slate-700" role="alert">The numbers could not be loaded. <button className="font-bold text-blue-700 underline" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>;
    if (!numbers) return <div className="p-8 text-sm text-slate-500">Loading the numbers…</div>;
    const { days, pages, problems, alerts, countingSince } = numbers;
    const today = days[days.length - 1];

    return (
        <div className="space-y-6 bg-slate-50 p-3 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2" role="group" aria-label="Days to show">
                    {[7, 30, 90].map(n => (
                        <button key={n} onClick={() => setRange(n)} aria-pressed={range === n}
                            className={`rounded-lg border px-3 py-2 text-sm font-semibold ${range === n ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>Last {n} days</button>
                    ))}
                </div>
                <p className="text-xs text-slate-600">{countingSince ? `Visits are counted since ${shortDay(countingSince)}.` : 'No visits counted yet.'} Days are in Florida time.</p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {COUNTS.map(({ key, label, note }) => (
                    <Card key={key}>
                        <h2 className="text-sm font-bold text-slate-800">{label}</h2>
                        <p className="mt-1 flex items-baseline gap-3">
                            <span className="text-3xl font-black text-slate-900">{days.reduce((sum, d) => sum + d[key], 0).toLocaleString()}</span>
                            <span className="text-sm text-slate-600">{today[key].toLocaleString()} today</span>
                        </p>
                        <p className="text-xs text-slate-600">{note}</p>
                        <div className="mt-3 h-32" aria-hidden="true">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={days} margin={{ top: 4, right: 22, left: 0, bottom: 0 }} barCategoryGap={2}>
                                    <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} minTickGap={40} />
                                    <YAxis allowDecimals={false} width={36} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} domain={[0, topOf(days, key)]} ticks={[0, topOf(days, key) / 2, topOf(days, key)]} />
                                    <Tooltip cursor={{ fill: '#f1f5f9' }} labelFormatter={day => shortDay(String(day))} formatter={value => [String(value), label]} />
                                    <Bar dataKey={key} fill="#257de0" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>
                ))}
            </div>

            <Card>
                <h2 className="text-sm font-bold text-slate-800">What broke in the last 30 days</h2>
                <p className="mt-1 text-xs text-slate-600">{alerts.on ? `New problems are emailed to ${alerts.to}: once a day for each, and at most 5 emails a day.` : 'Alert emails are off, because RESEND_API_KEY is not set for this server.'}</p>
                {problems.length === 0 ? <p className="mt-4 text-sm text-slate-700">Nothing.</p> : (
                    <ul className="mt-4 divide-y divide-slate-100">
                        {problems.map(p => (
                            <li key={p.id} className="py-3 text-sm">
                                <p className="break-words font-semibold text-slate-900">{p.what}</p>
                                <p className="mt-0.5 text-xs text-slate-600">{p.where}{p.fromBrowser && ' (in a visitor’s browser)'} · {p.times === 1 ? 'once' : `${p.times} times that day`}, {when(p.lastAt)}{p.emailed && ' · emailed'}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Card>
                    <h2 className="text-sm font-bold text-slate-800">Pages opened</h2>
                    {pages.length === 0 ? <p className="mt-3 text-sm text-slate-700">None yet.</p> : (
                        <table className="mt-3 w-full text-sm"><tbody>
                            {pages.map(p => <tr key={p.page} className="border-t border-slate-100"><td className="py-2 text-slate-700">{PAGES[p.page] || p.page}</td><td className="py-2 text-right font-semibold tabular-nums text-slate-900">{p.views.toLocaleString()}</td></tr>)}
                        </tbody></table>
                    )}
                </Card>
                <Card>
                    <details>
                        <summary className="cursor-pointer text-sm font-bold text-slate-800">Every day as a table</summary>
                        <table className="mt-3 w-full text-right text-xs tabular-nums">
                            <thead><tr className="text-slate-600"><th className="py-1 text-left">Day</th>{COUNTS.map(c => <th key={c.key} className="py-1">{c.label}</th>)}</tr></thead>
                            <tbody>{[...days].reverse().map(d => <tr key={d.day} className="border-t border-slate-100 text-slate-900"><td className="py-1 text-left">{shortDay(d.day)}</td>{COUNTS.map(c => <td key={c.key}>{d[c.key]}</td>)}</tr>)}</tbody>
                        </table>
                    </details>
                </Card>
            </div>
        </div>
    );
};
