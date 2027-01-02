/** News shorts: today's list, what readers reported, every piece people made, and the topics nobody can use. */
import React, { useEffect, useState } from 'react';
import { send } from '../../studio/api';
import { accountLink, Badge, Card, FIELD, LABEL, LINK, MAIN, PLAIN, Said, when } from './parts';

interface Piece { id: string; owner: string; headline: string; facts: { text: string; sources: { url: string; name: string }[] }[]; removed: boolean; createdAt: string; shareToken: string | null; reports: { id: number; message: string; at: string }[] }
interface Item { title: string; about: string; added?: number; sources: { url: string; name: string }[] }
interface News { on: boolean; today: { items: Item[]; madeAt: string | null }; pieces: Piece[]; closed: { id: number; words: string }[] }

export const NewsView: React.FC = () => {
    const [news, setNews] = useState<News>();
    const [said, setSaid] = useState<{ ok: boolean; text: string }>();
    const [topic, setTopic] = useState('');
    const [story, setStory] = useState('');
    /** What is running, because looking up the news takes half a minute */
    const [running, setRunning] = useState('');
    const busy = !!running;
    const failed = (e: Error) => setSaid({ ok: false, text: e.message });
    useEffect(() => { send('GET', '/api/admin/news').then(setNews, failed); }, []);
    const change = async (path: string, body: object, text: string): Promise<boolean> => {
        setRunning(path);
        setSaid(undefined);
        let ok = false;
        await send('POST', `/api/admin/news/${path}`, body).then(now => { setNews(now); setSaid({ ok: true, text }); ok = true; }, failed);
        setRunning('');
        return ok;
    };
    if (!news) return said ? <Said said={said} /> : <p className="text-sm text-slate-600">Loading…</p>;
    return (
        <div className="space-y-5">
            <Said said={said} />
            {!news.on && <p className="text-sm text-slate-700">News shorts are switched off on this site. Nobody can make one until NEWS_SHORTS_LIVE is set to yes in Vercel.</p>}
            <Card title="In the news today">
                <p className="mt-1 text-sm text-slate-700">The homepage and the Studio show this list. It refreshes by itself every morning at 6, New York time. {news.today.madeAt ? `Last refresh: ${when(news.today.madeAt)}.` : 'There is no fresh list right now.'}</p>
                <button type="button" className={`${MAIN} mt-3`} disabled={busy} onClick={() => { void change('today/refresh', {}, 'The list is new.'); }}>{running === 'today/refresh' ? 'Looking up the news' : 'Refresh now'}</button>
                <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void change('today/add', { topic: story }, 'The story is at the top of the list for 24 hours.').then(ok => { if (ok) setStory(''); }); }}>
                    <label className={`${LABEL} min-w-0 flex-1 basis-72`}>Add a story<input className={FIELD} value={story} maxLength={500} required minLength={3} placeholder="A topic, or a link to an article" onChange={e => setStory(e.target.value)} /></label>
                    <button type="submit" className={MAIN} disabled={busy}>{running === 'today/add' ? 'Checking the story' : 'Add to the list'}</button>
                </form>
                <p className="mt-2 text-xs text-slate-600">We look the story up and write its title. Stories about war, attacks or crime are turned down here too, because nobody could make cards from them.</p>
                {busy && running.startsWith('today/') && running !== 'today/remove' && <p role="status" className="mt-3 text-sm text-slate-700">This takes about half a minute.</p>}
                {news.today.items.length > 0 ? <ul className="mt-4 divide-y divide-slate-200">{news.today.items.map(i => (
                    <li key={i.title} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                        <div className="min-w-0 flex-1 basis-72"><strong className="text-slate-900">{i.title}</strong> {i.added && <Badge>Added by hand</Badge>}<p className="text-slate-700">{i.about}</p><p>{i.sources.map(s => <a key={s.url} className={`${LINK} mr-3`} href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>)}</p></div>
                        <button type="button" className={PLAIN} disabled={busy} aria-label={`Remove ${i.title}`} onClick={() => { void change('today/remove', { title: i.title }, 'The story is off the list.'); }}>Remove</button>
                    </li>))}</ul> : <p className="mt-4 text-sm text-slate-700">The list is empty. The homepage shows ideas to start with instead.</p>}
            </Card>
            <Card title="Closed topics">
                <p className="mt-1 text-sm text-slate-700">Nobody can look up or write about these words. They also leave the list of today’s news.</p>
                <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void change('closed', { words: topic }, 'The topic is closed.').then(ok => { if (ok) setTopic(''); }); }}>
                    <label className={LABEL}>Word or name<input className={FIELD} value={topic} maxLength={120} required minLength={3} onChange={e => setTopic(e.target.value)} /></label>
                    <button type="submit" className={MAIN} disabled={busy}>Close this topic</button>
                </form>
                {news.closed.length > 0 && <ul className="mt-3 space-y-1 text-sm text-slate-800">{news.closed.map(c => <li key={c.id}>{c.words} <button type="button" className={LINK} disabled={busy} onClick={() => { void change(`closed/${c.id}/open`, {}, 'The topic is open again.'); }}>Open again</button></li>)}</ul>}
            </Card>
            {!news.pieces.length && <p className="text-sm text-slate-700">Nobody has made a news short yet.</p>}
            {news.pieces.map(p => (
                <Card key={p.id}>
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900">{p.headline}</h2>{p.removed && <Badge tone="bad">Taken down</Badge>}{p.reports.length > 0 && <Badge tone="warn">{p.reports.length === 1 ? '1 report' : `${p.reports.length} reports`}</Badge>}</div>
                    <p className="mt-1 text-sm text-slate-700"><a className={LINK} href={accountLink(p.owner)}>{p.owner}</a>, {when(p.createdAt)}{p.shareToken && !p.removed && <>, <a className={LINK} href={`/read/${p.shareToken}`} target="_blank" rel="noopener noreferrer">open the reading link</a></>}</p>
                    {p.reports.length > 0 && <ul className="mt-3 space-y-2">{p.reports.map(r => <li key={r.id} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{r.message}<span className="block text-xs">{when(r.at)}</span></li>)}</ul>}
                    {p.facts.length > 0 && <details className="mt-3 text-sm text-slate-800"><summary className="cursor-pointer font-semibold">Facts and sources</summary><ul className="mt-2 list-disc space-y-1 pl-5">{p.facts.map(f => <li key={f.text}>{f.text} {f.sources.map(s => <a key={s.url} className={`${LINK} mr-2`} href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>)}</li>)}</ul></details>}
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={PLAIN} disabled={busy} onClick={() => { void change(`pieces/${p.id}`, { removed: !p.removed }, p.removed ? 'It is back.' : 'It is taken down. Its reading link shows nothing now.'); }}>{p.removed ? 'Put it back' : 'Take it down'}</button>
                        {p.reports.length > 0 && <button type="button" className={PLAIN} disabled={busy} onClick={() => { void change(`pieces/${p.id}/reports-done`, {}, 'The reports are marked as handled.'); }}>Mark reports as handled</button>}
                    </div>
                </Card>
            ))}
        </div>
    );
};
