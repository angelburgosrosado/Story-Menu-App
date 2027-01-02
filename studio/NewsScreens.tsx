/** The screens of a news short: pick a story, tick the facts, look over the cards, and post them. */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CARD_ROOM, doubtAbout, enoughTicked, HOSTS, NewsCards, NewsFact, siteOf, TICK_MORE } from '../newsFacts';
import { editorialPortraitOf } from '../publicPeople';
import type { Account } from './account';
import { CreditFields } from './CreditFields';
import { pictureOf, saveCards, sharesPictures } from './download';
import { changeCard, changeNews, factsAreFresh, newsOf, passes, publicNews } from './news';
import type { CardShape } from './newsCards';
import { checkCards, drawHost, getToday, lookUpFacts, refreshToday, setHost, Today, writeCards } from './newsJobs';
import { Choice, Confirm, Languages, Problem, ScreenProps } from './parts';
import { picturePrice } from './price';
import type { Session, SessionView } from './session';
import { SocialLinks } from './ShareLink';
import { planChanged } from './story';

/** In tokens, as the server charges them (NEWS_TOKENS in routes/news.ts) */
export const PRICE = { facts: 8, cards: 2, check: 1 };
type Shown = { session: Session; view: SessionView };
const tokens = (n: number) => `${n} ${n === 1 ? 'token' : 'tokens'}`;

// ── Pick a story ────────────────────────────────────────────────────────────

/** Whether news shorts are switched on, and what is in the news. The list is made every morning for everyone. When that failed, somebody who is signed in gets a new one made. */
export const useToday = (account: Account | null, wanted: boolean): { today: Today | null; loading: boolean } => {
    const [today, setToday] = useState<Today | null>(null);
    const [loading, setLoading] = useState(false);
    const asked = useRef(false);
    useEffect(() => { getToday().then(setToday, () => undefined); }, []);
    const due = !!account && wanted && !!today?.on && today.old;
    useEffect(() => {
        if (!due || asked.current) return;
        asked.current = true;
        setLoading(true);
        refreshToday().then(setToday, () => undefined).finally(() => setLoading(false));
    }, [due]);
    return { today, loading };
};

const TopicFields: React.FC<Shown & { today: Today | null; loading: boolean }> = ({ session, view: { story }, today, loading }) => {
    const set = (premise: string) => session.edit(s => ({ ...s, premise }));
    const items = today?.items || [];
    return (
        <>
            <label className="field topic">Your topic, or a link to an article
                <input dir="auto" maxLength={500} value={story.premise} placeholder="Why are we closest to the sun in January?" onChange={e => set(e.target.value)} /></label>
            <section className="today" aria-label="In the news today" aria-busy={loading}>
                <div className="heading"><h2>In the news today</h2>{today?.madeAt && items.length > 0 && <p className="quiet">Updated {new Date(today.madeAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p>}</div>
                {items.length ? <ul>{items.map(item => (
                    <li key={item.title}><button type="button" aria-pressed={story.premise === item.title} onClick={() => set(item.title)}>
                        <strong>{item.title}</strong><span>{item.sources.map(s => s.name).join(', ')}</span></button></li>
                ))}</ul> : <p role="status">{loading ? 'Looking up today’s news. This takes about half a minute.' : 'Today’s list isn’t here yet. Type a topic instead.'}</p>}
                {items.length > 0 && loading && <p className="quiet" role="status">Looking for newer stories</p>}
            </section>
        </>
    );
};

export const Hosts: React.FC<Shown> = ({ session, view: { story } }) => {
    const { host } = newsOf(story);
    return (
        <fieldset className="choice hosts"><legend>Who presents it?</legend>
            <p className="quiet">People from long ago only. They are drawn on the first card, and never get made-up quotes.</p>
            <ul tabIndex={0} aria-label="Hosts">{HOSTS.map(p => (
                <li key={p.id}><button type="button" aria-pressed={p.id === host} onClick={() => session.edit(s => setHost(s, p.id))}>
                    <img src={editorialPortraitOf(p.id)} alt="" width="120" height="140" loading="lazy" /><span>{p.name}</span></button></li>
            ))}</ul>
        </fieldset>
    );
};
const CardLanguage: React.FC<Shown> = ({ session, view: { story } }) =>
    <Languages label="Language of the cards" value={story.language} onPick={code => session.edit(s => ({ ...s, language: code, readIn: code }))} />;

/** On the start page, where a story has its first line and its style */
export const NewsStage: React.FC<Shown & { today: Today | null; loading: boolean }> = props => (
    <section className="stage news-stage" aria-label="News short">
        <h1 className="display">What’s the news?</h1>
        <TopicFields {...props} />
    </section>
);
export const NewsOptions: React.FC<Shown> = props => <section className="stack news-options" aria-label="Host and language"><Hosts {...props} /><CardLanguage {...props} /></section>;

const LookUp: React.FC<Shown & { signIn: () => void; account: Account | null; go: ScreenProps['go']; again?: boolean }> = ({ session, view: { story, busy }, signIn, account, go, again }) => (
    <button type="button" className="btn main" disabled={busy.has('facts') || story.premise.trim().length < 3} onClick={() => { if (!account) return signIn(); go('facts'); void lookUpFacts(session); }}>
        {busy.has('facts') ? 'Looking up the facts' : `${again ? 'Look them up again' : 'Get the facts'}, ${tokens(PRICE.facts)}`}</button>
);

export const TopicStep: React.FC<ScreenProps> = ({ session, view, account, go, signIn, bar }) => {
    const { today, loading } = useToday(account, true);
    const props = { session, view };
    return (
        <main className="news-topic">
            {bar && createPortal(<LookUp {...props} account={account} signIn={signIn} go={go} />, bar)}
            <div className="intro"><h1 className="display small">What’s the news?</h1></div>
            <TopicFields {...props} today={today} loading={loading} />
            <Hosts {...props} />
            <CardLanguage {...props} />
        </main>
    );
};

// ── Tick the facts ──────────────────────────────────────────────────────────

const Fact: React.FC<{ fact: NewsFact; on: boolean; toggle: () => void }> = ({ fact, on, toggle }) => {
    const doubt = doubtAbout(fact);
    return (
        <li className={on ? 'on' : ''}>
            <label><input type="checkbox" checked={on} onChange={toggle} /><span>{fact.text}</span></label>
            {fact.key && <span className="main-fact">Main fact</span>}
            {doubt && <p className="doubt">{doubt === 'differs' ? `Another source says something else: ${fact.differs}` : 'We found only one source for this. Read it before you tick it.'}</p>}
            <p className="quiet sources">{fact.sources.map(s => <a key={s.url} href={s.url} title={siteOf(s.url)} target="_blank" rel="noopener noreferrer nofollow">{s.name}{s.official ? ' (official)' : ''}</a>)}</p>
        </li>
    );
};

export const FactsStep: React.FC<ScreenProps> = ({ session, view, account, providers, go, signIn, bar }) => {
    const { story, busy, errors } = view, news = newsOf(story), { found, ticked, confirmed, cards } = news;
    const looking = busy.has('facts'), writing = busy.has('write');
    const price = PRICE.cards + (story.panels.some(p => p.picture) ? 0 : picturePrice(providers, story));
    if (!found || looking) return (
        <main>
            <div className="intro"><h1 className="display small">{looking ? 'Looking up the facts' : 'The facts'}</h1>
                <p role="status">{looking ? 'Reading what newsrooms and official sources say. This takes about 15 seconds.' : 'The facts show up here once you pick a story.'}</p></div>
            {looking && <div className="looking" aria-hidden="true"><i /><i /><i /><i /></div>}
            <Problem error={errors.facts} signIn={signIn} />
            {!looking && <div className="buttons">{errors.facts && errors.facts.code !== 'blocked' && <LookUp {...{ session, view, account, signIn, go }} />}<button type="button" className="btn" onClick={() => go('topic')}>Pick another story</button></div>}
        </main>
    );
    const enough = enoughTicked(found.facts, ticked), fresh = factsAreFresh(story);
    const toggle = (id: string) => session.edit(s => changeNews(s, { ticked: ticked.includes(id) ? ticked.filter(t => t !== id) : [...ticked, id], confirmed: false }));
    const write = async () => { go('cards'); if (await writeCards(session) && !session.story.panels.some(p => p.picture)) await drawHost(session, providers); };
    const onward = cards && news.passed ? <button type="button" className="btn main" onClick={() => go('cards')}>Go to the cards</button>
        : <button type="button" className="btn main" disabled={!enough || !confirmed || !fresh || writing} onClick={() => { void write(); }}>{writing ? 'Writing the cards' : `Make the cards, ${tokens(price)}`}</button>;
    return (
        <main className="narrow">
            {bar && createPortal(onward, bar)}
            <div className="intro"><h1 className="display small" dir="auto">{found.headline}</h1>
                <p>Only the facts you tick go on the cards. Open the sources and check them, because you are the one who posts this.</p></div>
            <Problem error={errors.facts} signIn={signIn} />
            <ul className="facts">{found.facts.map(f => <Fact key={f.id} fact={f} on={ticked.includes(f.id)} toggle={() => toggle(f.id)} />)}</ul>
            {!enough && <p className="notice" role="status">{TICK_MORE}</p>}
            {!fresh && <div className="notice"><p>These facts are more than 24 hours old. Look them up again, because news changes.</p><LookUp {...{ session, view, account, signIn, go }} again /></div>}
            <label className="confirm-facts"><input type="checkbox" checked={!!confirmed} disabled={!enough} onChange={e => { const on = e.target.checked; session.edit(s => changeNews(s, { confirmed: on })); }} /><span>I have checked the facts I ticked.</span></label>
            <Problem error={errors.write} signIn={signIn} />
            <div className="buttons">{onward}<button type="button" className="btn" onClick={() => go('topic')}>Pick another story</button></div>
            <p className="quiet">Looked up {new Date(found.checkedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.</p>
        </main>
    );
};

// ── The cards ───────────────────────────────────────────────────────────────

const ALT = ['The headline', 'What happened', 'Why', 'The last line and the sources'];
/** Paints the cards again whenever something on them changes */
const useCards = ({ session, view: { story } }: Shown, shape: CardShape) => {
    const shown = publicNews(story), picture = story.panels[0]?.picture || '';
    const look = JSON.stringify([shown, story.language, picture, shape]);
    const [made, setMade] = useState<{ look: string; blobs: Blob[]; urls: string[] } | null>(null);
    const [failed, setFailed] = useState('');
    useEffect(() => {
        let left = false;
        const timer = setTimeout(() => {
            (async () => (await import('./newsCards')).makeNewsCards(shown, story.language, picture ? await pictureOf(session)(picture) : null, shape))().then(blobs => {
                if (left) return;
                setFailed('');
                setMade({ look, blobs, urls: blobs.map(b => URL.createObjectURL(b)) });
            }, e => { if (!left) setFailed(e instanceof Error ? e.message : 'The cards could not be made. Please try again.'); });
        }, made ? 400 : 0);
        return () => { left = true; clearTimeout(timer); };
    // Everything the cards show is in `look`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [look, session]);
    useEffect(() => () => made?.urls.forEach(url => URL.revokeObjectURL(url)), [made]);
    return { urls: made?.urls || [], blobs: made?.blobs || [], ready: made?.look === look, failed };
};
const CardStrip: React.FC<{ urls: string[]; ready: boolean; failed: string; cards: NewsCards; tall?: boolean }> = ({ urls, ready, failed, cards, tall }) => failed ? <p className="notice">{failed}</p> : (
    <ul className={`post-cards news-cards ${tall ? 'tall' : ''}`} tabIndex={0} aria-label="The four cards, in order" aria-busy={!ready}>
        {ALT.map((name, i) => <li key={name}>{urls[i] && <img src={urls[i]} alt={`${name}: ${[cards.hook, [cards.big, cards.what].filter(Boolean).join('. '), cards.why, cards.close][i]}`} />}</li>)}
    </ul>
);

const FIELDS: [keyof NewsCards, string, number][] = [['hook', 'Card 1, the headline', 2], ['big', 'Card 2, the big number or date', 1], ['what', 'Card 2, what happened', 3], ['why', 'Card 3, why it matters', 3], ['close', 'Card 4, the last line', 2]];

export const CardsStep: React.FC<ScreenProps> = ({ session, view, providers, go, signIn, bar }) => {
    const { story, busy, errors } = view, { cards, caption, problems = [] } = newsOf(story), panel = story.panels[0];
    const strip = useCards({ session, view }, '4:5');
    const writing = busy.has('write'), checking = busy.has('check'), drawing = busy.has('host') || !!panel && busy.has(`panel:${panel.id}`);
    if (!cards) return (
        <main>
            <div className="intro"><h1 className="display small">{writing ? 'Writing the cards' : 'The cards'}</h1>
                <p role="status">{writing ? 'Writing them from your facts, then checking every line against them. This takes about 10 seconds.' : 'The cards show up here once you have checked the facts.'}</p></div>
            {writing && <div className="looking" aria-hidden="true"><i /><i /><i /><i /></div>}
            <Problem error={errors.write} signIn={signIn} />
            {!writing && <div><button type="button" className="btn main" onClick={() => go('facts')}>Go to the facts</button></div>}
        </main>
    );
    const ok = passes(story), price = picturePrice(providers, story);
    const at = (part: string) => problems.filter(p => p.part === part);
    const trouble = (part: string) => at(part).map(p => <small key={p.problem} className="doubt">{p.problem}</small>);
    const onward = ok && panel?.picture ? <button type="button" className="btn main" onClick={() => go('share')}>Save and share</button>
        : ok ? <button type="button" className="btn main" disabled={drawing} onClick={() => { void drawHost(session, providers); }}>{drawing ? 'Drawing the picture' : `Draw the picture, ${tokens(price)}`}</button>
            : <button type="button" className="btn main" disabled={checking || writing} onClick={() => { void checkCards(session); }}>{checking ? 'Checking' : `Check my changes, ${tokens(PRICE.check)}`}</button>;
    return (
        <main>
            {bar && createPortal(onward, bar)}
            <div className="split">
                <div className="stack">
                    <h1 className="display small">Your four cards</h1>
                    <CardStrip {...strip} cards={cards} />
                    <p className="quiet" role="status">{drawing ? 'Drawing the picture for the first card. This takes about 20 seconds.' : ok ? 'The check found nothing that goes beyond the facts you ticked.' : problems.length ? 'Some lines say more than the facts do. Change them, then check again.' : 'You changed something, so the cards have to be checked against the facts again.'}</p>
                    <Problem error={errors.host || (panel && errors[`panel:${panel.id}`])} signIn={signIn} />
                    <div className="buttons">
                        {panel && <button type="button" className={panel.picture ? 'btn' : 'btn main'} disabled={drawing} onClick={() => { void drawHost(session, providers); }}>{drawing ? 'Drawing the picture' : `${panel.picture ? 'Draw it again' : 'Draw the picture'}, ${tokens(price)}`}</button>}
                    </div>
                    {panel?.picture && planChanged(story, panel) && !drawing && <p className="quiet">You picked another host since this was drawn. Draw it again to see them.</p>}
                </div>
                <aside className="stack">
                    <h2>The words</h2>
                    {FIELDS.map(([part, name, rows]) => (
                        <label key={part} className="field">{name}
                            <textarea rows={rows} dir="auto" maxLength={Math.round(CARD_ROOM[part] * 1.4)} value={cards[part]} aria-invalid={at(part).length > 0 || undefined} onChange={e => { const words = e.target.value; session.edit(s => changeCard(s, part, words)); }} />
                            {trouble(part)}</label>
                    ))}
                    <label className="field">Caption for your post
                        <textarea rows={3} dir="auto" maxLength={400} value={caption} onChange={e => { const words = e.target.value; session.edit(s => changeNews(s, { caption: words })); }} />{trouble('caption')}</label>
                    <div className="wide-buttons stack tight">{!ok && onward}
                        <Confirm label={writing ? 'Writing the cards' : `Write them again, ${tokens(PRICE.cards)}`} question="This replaces the words on all four cards." confirm="Write them again" onConfirm={() => { void writeCards(session); }} /></div>
                    <Problem error={errors.check || errors.write} signIn={signIn} />
                </aside>
            </div>
        </main>
    );
};

// ── Post them ───────────────────────────────────────────────────────────────

const SHAPES: [CardShape, string][] = [['4:5', 'Post, 4:5'], ['9:16', 'Story, 9:16']];

export const NewsShare: React.FC<ScreenProps> = ({ session, view, account, go, signIn }) => {
    const { story, busy, errors, shareToken } = view, { cards, caption } = newsOf(story);
    const [shape, setShape] = useState<CardShape>('4:5');
    const [copied, setCopied] = useState('');
    const strip = useCards({ session, view }, shape);
    const done = passes(story) && !!story.panels[0]?.picture, fresh = factsAreFresh(story);
    if (!cards || !done) return (
        <main>
            <div className="intro"><h1 className="display small">Share your news short</h1><p>{cards ? 'Two things come first: the picture has to be drawn, and the words have to pass the check against the facts.' : 'The finished cards show up here.'}</p></div>
            <div><button type="button" className="btn main" onClick={() => go(cards ? 'cards' : 'facts')}>{cards ? 'Go to the cards' : 'Go to the facts'}</button></div>
        </main>
    );
    const link = shareToken ? `${window.location.origin}/read/${shareToken}` : '';
    const copy = (what: string, text: string) => navigator.clipboard.writeText(text).then(() => setCopied(what), () => setCopied('no'));
    const phone = sharesPictures(), words = link ? `${caption.trim()}\n\n${link}` : caption;
    // The caption is copied first and not waited for: a browser opens the share menu only straight after a tap
    const shareCards = () => { if (phone) void copy('shared', words); void saveCards(session, strip.blobs); };
    const copyLink = () => session.run('share', async () => { await copy('link', await session.readingLink()); });
    return (
        <main>
            <div className="split">
                <div className="stack">
                    <h1 className="display small" dir="auto">{cards.hook}</h1>
                    {!fresh && <div className="notice"><p>These facts are more than 24 hours old. Look them up again before you post, because news changes.</p><button type="button" className="btn" onClick={() => go('facts')}>Go to the facts</button></div>}
                    <CardStrip {...strip} cards={cards} tall={shape === '9:16'} />
                </div>
                <aside className="stack">
                    <Choice label="Shape" options={SHAPES} value={shape} columns={2} onPick={id => setShape(id as CardShape)} />
                    <div className="stack tight wide-buttons">
                        <button type="button" className="btn main" disabled={!strip.ready || !fresh || busy.has('cards')} onClick={shareCards}>{!strip.ready && !strip.failed ? 'Making the cards' : phone ? 'Share' : 'Save the cards'}</button>
                        <button type="button" className="btn" onClick={() => { void copy('caption', words); }}>{copied === 'caption' ? 'Caption copied' : 'Copy the caption'}</button>
                        <button type="button" className="btn" disabled={busy.has('share') || (!fresh && !shareToken)} onClick={() => account ? void copyLink() : signIn()}>{busy.has('share') ? 'Saving the cards' : copied === 'link' ? 'Link copied' : 'Copy reading link'}</button>
                    </div>
                    {phone && <p className="quiet" role="status">{copied === 'shared' ? 'The caption is copied. Paste it into your post.' : 'Share opens your phone’s menu with the four cards, and copies the caption to paste into your post.'}</p>}
                    {copied === 'no' && <p className="notice">This browser blocked copying. Select the text and copy it yourself.</p>}
                    <p className="quiet" dir="auto">{caption}</p>
                    <Problem error={errors.cards || errors.share} signIn={signIn} />
                    {link && <label className="field">Reading link<input readOnly value={link} onFocus={e => e.target.select()} /></label>}
                    {link && fresh && <nav className="link-buttons" aria-label="Share the reading link on"><SocialLinks title={cards.hook} url={link} className="btn" /></nav>}
                    <p className="quiet">The reading link shows the cards with every source to open. {link ? 'The caption brings it along when you copy it.' : 'Copy it first. Then the caption brings it along, and you can send it by WhatsApp, Facebook, X or email from here.'}</p>
                    <CreditFields session={session} view={view} account={account} />
                    {shareToken && <Confirm label="Turn the link off" question="The link stops working for everyone who has it." confirm="Turn it off" onConfirm={() => { setCopied(''); void session.run('share', async () => { await session.share(false); }); }} />}
                </aside>
            </div>
        </main>
    );
};
