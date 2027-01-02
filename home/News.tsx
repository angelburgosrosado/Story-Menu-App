/** News shorts on the homepage: four cards the app made, and how the facts are kept straight */
import React from 'react';

/** In tokens: looking up the facts, writing the cards and drawing the host (PRICE in studio/NewsScreens.tsx) */
export const NEWS_SHORT_TOKENS = 15;
const CARDS = [
    'Card 1: Benjamin Franklin beside a globe and a small sun. Earth gets closest to the Sun in January.',
    'Card 2: 3%. Earth’s orbit is an ellipse, not a perfect circle. In early January it’s about 3% closer to the Sun than at its farthest point in July.',
    'Card 3: Earth’s changing distance from the Sun isn’t the main reason for the seasons. Earth’s axial tilt is.',
    'Card 4: Closest to the Sun, yet winter up north. The tilt makes the difference. Then the sources: NOAA NESDIS, U.S. Naval Observatory, EarthSky.',
];
const STEPS: [string, string][] = [
    ['Pick the news', 'Choose from today’s list, type a topic or paste a link to an article. War stories are left out.'],
    ['Tick the facts', 'Each fact comes with its sources to open. Only the ones you tick go on the cards.'],
    ['Post the cards', 'Save them for a post or a story, with a caption. A reading link shows every source.'],
];

export const News: React.FC<{ onStart: () => void }> = ({ onStart }) => (
    <section id="news" className="news-section">
        <div className="lead">
            <h2>Today’s news, on four cards you can post</h2>
            <p>You choose the story and check the facts. A drawn presenter opens it, and the last card says where the facts come from.</p>
        </div>
        <ul className="short-cards" tabIndex={0} aria-label="A news short made with the app">{CARDS.map((alt, i) => <li key={alt}><img src={`/site/news-card-${i + 1}.webp`} width="540" height="675" loading="lazy" alt={alt} /></li>)}</ul>
        <ol className="news-steps">{STEPS.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ol>
        <div className="go"><button type="button" className="btn main big" onClick={onStart}>Make a news short</button><p>One takes about {NEWS_SHORT_TOKENS} tokens.</p></div>
    </section>
);
