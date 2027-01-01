/** One idea in the three forms the app can give it, each shown as the app made it */
import React, { useState } from 'react';
import type { Format } from '../studio/story';
import { BOOK, IDEA, STORY } from './samples';

const Prose: React.FC = () => {
    const [whole, setWhole] = useState(false);
    const blocks = whole ? STORY : STORY.slice(0, 2);
    return (
        <article className="sample-story">
            <div className="front-page"><h3>The One Lemon</h3><img src="/site/story-cover.webp" width="900" height="1351" loading="lazy" alt="The cover: Elena on her roof beside the lemon tree, with a lemon in her hands" /></div>
            <div className={`words ${whole ? '' : 'is-cut'}`}>
                {blocks.map((b, i) => typeof b === 'string' ? <p key={i}>{b}</p> : 'line' in b ? <p key={i} className="big-line">{b.line}</p>
                    : 'gap' in b ? <hr key={i} /> : <img key={i} src={`/site/${b.picture}.webp`} width="900" height="600" loading="lazy" alt={b.alt} />)}
                <button type="button" className="btn" aria-expanded={whole} onClick={() => setWhole(!whole)}>{whole ? 'Fold it up again' : 'Read the whole story, 3 minutes'}</button>
            </div>
        </article>
    );
};

const Book: React.FC = () => {
    const [page, setPage] = useState(0);
    return (
        <div className="sample-book">
            <img key={page} src={`/site/book-${page + 1}.webp`} width="900" height="900" loading="lazy" alt={BOOK[page].alt} />
            <div className="leaf">
                <p aria-live="polite">{BOOK[page].words}</p>
                <div className="turn">
                    <button type="button" className="btn" disabled={!page} onClick={() => setPage(page - 1)}>Back</button>
                    <button type="button" className="btn" onClick={() => setPage((page + 1) % BOOK.length)}>{page + 1 < BOOK.length ? 'Turn the page' : 'Start again'}</button>
                    <span>Page {page + 1} of {BOOK.length}</span>
                </div>
            </div>
        </div>
    );
};

const Comic: React.FC = () => (
    // On a phone the panels go under each other, so the words can be read
    <picture className="sample-comic">
        <source media="(max-width: 760px)" srcSet="/site/comic-phone.webp" width="760" height="1992" />
        <img src="/site/comic-page.webp" width="1210" height="1807" loading="lazy" alt="A page of four panels. Elena reads the deed to a summer rooftop: she may take one thing from its garden, only once. She picks a lemon for Mr. Okoro, who has stopped leaving his flat. He comes up and takes it. In the last panel they share a bench. He asks: Tomorrow morning, same bench? She says: Same bench." />
    </picture>
);

const KINDS: { id: Format; name: string; text: string; tokens: string; start: string; Sample: React.FC }[] = [
    { id: 'story', name: 'Short story', text: 'Three to fifteen minutes of reading, with pictures between the paragraphs.', tokens: '700 words with a cover and three pictures take about 30 tokens.', start: 'Make a short story', Sample: Prose },
    { id: 'picture-book', name: 'Picture book', text: 'A picture on every page and a few words under it, to read aloud together.', tokens: 'Eight pages take about 55 tokens.', start: 'Make a picture book', Sample: Book },
    { id: 'comic', name: 'Comic', text: 'Panels, captions and speech bubbles, placed so they stay off the faces.', tokens: 'Four panels take about 35 tokens.', start: 'Make a comic', Sample: Comic },
];

export const Formats: React.FC<{ onStart: (format: Format) => void }> = ({ onStart }) => {
    const [picked, setPicked] = useState(KINDS[0]);
    const { Sample } = picked;
    return (
        <section id="formats" className="formats-section">
            <div className="lead">
                <h2>One idea, told three ways</h2>
                <blockquote>{IDEA}</blockquote>
                <p>The app got this idea, a photo of Elena and a few notes on her neighbor and the roof. It wrote and drew everything below.</p>
            </div>
            <div className="kinds" role="group" aria-label="What to look at">
                {KINDS.map(k => <button key={k.id} type="button" aria-pressed={k === picked} onClick={() => setPicked(k)}>{k.name}</button>)}
            </div>
            <div className="sample">
                <div className="about"><p>{picked.text}</p><p>{picked.tokens}</p><button type="button" className="btn main big" onClick={() => onStart(picked.id)}>{picked.start}</button></div>
                <Sample />
            </div>
        </section>
    );
};
