/** The news side of the opening, set like a broadcast: the presenter, the story on the strap, a line of headlines, and the list to pick from */
import React, { useEffect, useState } from 'react';
import { FREE_TOKENS } from '../checkoutPrices';
import { Headline, Host, HOSTS_SHOWN } from './hosts';
import { useFit } from './useFit';
import { useHeadlines } from './useHeadlines';

const useNow = () => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => { const timer = setInterval(() => setNow(new Date()), 5000); return () => clearInterval(timer); }, []);
    return now;
};

const Ticker: React.FC<{ items: Headline[]; label: string }> = ({ items, label }) => {
    const [still, setStill] = useState(false);
    const run = (copy: boolean) => <ul aria-hidden={copy || undefined}>{items.map(i => <li key={i.title}>{i.title}</li>)}</ul>;
    return (
        <div className={`ticker ${still ? 'is-still' : ''}`}>
            <strong>{label}</strong>
            <div className="run">{run(false)}{run(true)}</div>
            <button type="button" aria-label={still ? 'Let the headlines run' : 'Stop the headlines'} onClick={() => setStill(!still)}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{still ? <path d="M3 1l11 7-11 7z" /> : <path d="M3 1h4v14H3zM9 1h4v14H9z" />}</svg></button>
        </div>
    );
};

export const NewsStage: React.FC<{ sides: React.ReactNode; signedIn: boolean; onStart: (topic: string) => void }> = ({ sides, signedIn, onStart }) => {
    const [host, setHost] = useState<Host>(HOSTS_SHOWN[0]);
    const [picked, setPicked] = useState<Headline | null>(null);
    const { headlines, fresh } = useHeadlines();
    const [own, setOwn] = useState('');
    const now = useNow();
    const { box, letters } = useFit(host.name);
    // What they picked may be gone once the real list arrives
    const on = headlines.find(h => h.title === picked?.title) || headlines[0];
    const story = own.trim() || on.title;

    return (
        <section className="stage on-air" aria-label="Start a news short">
            <div className="poster">
                <i className="rings" aria-hidden="true" />
                <div className="name" ref={box} aria-hidden="true" key={`${host.id}-name`}><p>{fresh ? 'Today’s news with' : 'The news with'}</p><span ref={letters}>{host.name}</span></div>
                <img key={host.id} className="in-front host" src={`/site/host-${host.id}.webp`} width="768" height="1024" alt={`A drawing of ${host.alt}`} />
                <p className="clock"><strong>{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</strong><span>{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span></p>
                <div className="strap" key={story}><span>{own.trim() ? 'Your story' : on.source}</span><p>{story}</p></div>
            </div>
            <Ticker items={headlines} label={fresh ? 'Today' : 'Ideas'} />
            <div className="console">
                {sides}
                <div className="say">
                    <h1>Pick today’s news. <span>Post it in four cards.</span></h1>
                    <p>Story.Menu finds the facts and their sources. You tick the ones to use, and it writes and draws the cards.</p>
                    <div className="worlds" role="group" aria-label="Who presents it">
                        {HOSTS_SHOWN.map(h => <button key={h.id} type="button" aria-pressed={h === host} onClick={() => setHost(h)}>
                            <img className="host" src={`/site/host-${h.id}.webp`} width="768" height="1024" alt="" /><span>{h.name}</span></button>)}
                    </div>
                </div>
                <form className="topic" onSubmit={e => { e.preventDefault(); onStart(story); }}>
                    <fieldset className="front-page"><legend>{fresh ? 'In the news today' : 'Ideas to start with'}</legend>
                        {headlines.map(h => <button key={h.title} type="button" aria-pressed={!own.trim() && h === on} onClick={() => { setOwn(''); setPicked(h); }}><strong>{h.title}</strong><span>{h.source}</span></button>)}
                    </fieldset>
                    <label className="your-own">Or your own story
                        <input type="text" value={own} maxLength={500} placeholder="A topic, or a link to an article" onChange={e => setOwn(e.target.value)} /></label>
                    <div className="go">
                        <button type="submit" className="btn main big">Start this news short</button>
                        {!signedIn && <p>{FREE_TOKENS} free tokens when you confirm your email. No card needed.</p>}
                    </div>
                </form>
            </div>
        </section>
    );
};
