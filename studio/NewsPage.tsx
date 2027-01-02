/** What someone sees when they open the reading link of a news short: the four cards, every source, and a way to report a mistake. */
import './newsPage.css';
import './titleFonts';
import React, { useState } from 'react';
import { personById } from '../publicPeople';
import { send } from './api';
import { StoredPicture } from './ComicPage';
import { checkedOn, newsWords } from './newsWords';
import type { PublicStory } from './types';

const Report: React.FC<{ token: string }> = ({ token }) => {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [said, setSaid] = useState('');
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const report = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setSaid('');
        await send('POST', '/api/news/reports', { token, message }).then(() => setSent(true), error => setSaid(error.message));
        setBusy(false);
    };
    if (sent) return <p role="status">Thank you. Story.Menu will look at it.</p>;
    if (!open) return <button type="button" className="news-link" onClick={() => setOpen(true)}>Report a mistake</button>;
    return (
        <form onSubmit={e => { void report(e); }}>
            <label>What is wrong?<textarea autoFocus rows={3} maxLength={1000} required minLength={5} value={message} onChange={e => setMessage(e.target.value)} /></label>
            {said && <p role="alert">{said}</p>}
            <button type="submit" disabled={busy}>{busy ? 'Sending' : 'Send the report'}</button>
        </form>
    );
};

export const NewsPage: React.FC<{ story: PublicStory; token: string; load: (id: string) => Promise<Blob | null>; children?: React.ReactNode }> = ({ story, token, load, children }) => {
    const { cards, facts, checkedAt, host } = story.news!, { language } = story, said = newsWords(language);
    const picture = story.panels[0], person = personById(host);
    const dir = /^(ar|he)/.test(language) ? 'rtl' : undefined;
    return (
        <div className="news-page">
            <article dir={dir}>
                <header className="news-card first">{picture && <StoredPicture load={load} id={picture.picture} alt={person ? `Drawing of ${person.name}` : ''} />}<h1>{cards.hook}</h1></header>
                <section className="news-card happened">{cards.big && <p className="big">{cards.big}</p>}<p>{cards.what}</p></section>
                <section className="news-card why"><p>{cards.why}</p></section>
                <section className="news-card close"><p>{cards.close}</p></section>
            </article>
            <section className="news-sources">
                <h2 dir={dir}>{said.from}</h2>
                <ul lang="en" dir="ltr">{facts.map(f => <li key={f.text}><p>{f.text}</p><p>{f.sources.map(s => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.name}</a>)}</p></li>)}</ul>
                <p dir={dir}>{checkedOn(language, checkedAt)}. {said.ai}.</p>
                {person && <p lang="en" dir="ltr">{person.name} only presents the news in the drawing, and said none of this.</p>}
                <div lang="en" dir="ltr"><Report token={token} /></div>
            </section>
            <footer>{children}</footer>
        </div>
    );
};
