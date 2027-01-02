/** The homepage. Every story and drawing on it was made with the app. */
import '@fontsource-variable/literata/index.css';
import './home/home.css';
import React, { useState } from 'react';
import { FREE_TOKENS } from './checkoutPrices';
import { Compare } from './home/Compare';
import { Formats } from './home/Formats';
import { News, NEWS_SHORT_TOKENS } from './home/News';
import { NewsStage } from './home/NewsStage';
import { Side, Stage } from './home/Stage';
import { WORLDS } from './home/worlds';
import { HomeIdea, keepIdea } from './homeIdea';
import { StyleGallery } from './studio/Options';

const CARDS = [
    'The cover, with the title The One Lemon', 'How it starts: the first picture above the first lines',
    'The big line: The lemon left a bright circle in his palm.', 'An invitation to read it: The One Lemon, a short story, 3 minutes',
];
const SIDES: [Side, string][] = [['story', 'Tell a story'], ['news', 'Explain the news']];
/** Where the same woman turns up again */
const AGAIN = [
    { art: '/site/ferry-phone.webp', alt: 'Elena at the rail of a ferry at night, under a red moon', text: 'A mystery at sea' },
    { art: '/site/moon-phone.webp', alt: 'Elena holds out a cup of coffee on the moon', text: 'A comedy on the moon' },
    { art: '/site/book-8.webp', alt: 'Elena shares a lemon with her neighbor under the lemon tree', text: 'A picture book at home' },
];

export const Home: React.FC<{ signedIn: boolean; onNavigate: (view: string) => void }> = ({ signedIn, onNavigate }) => {
    // www.story.menu/#news opens on the news side, for links meant for people who post news
    const [side, setSide] = useState<Side>(() => window.location.hash === '#news' ? 'news' : 'story');
    const [world, setWorld] = useState(WORLDS[0]);
    const [style, setStyle] = useState('Painted graphic novel');
    const open = () => onNavigate(signedIn ? 'studio' : 'signup');
    const start = (idea: HomeIdea) => { keepIdea(idea); open(); };

    const sides = (
        <div className="sides" role="group" aria-label="What to make">
            {SIDES.map(([id, label]) => <button key={id} type="button" aria-pressed={id === side} onClick={() => setSide(id)}>{label}</button>)}
        </div>
    );
    const news = <News onStart={() => start({ format: 'news' })} />;

    return (
        <main className="home" data-world={side === 'news' ? 'news' : world.id}>
            {side === 'news' ? <NewsStage sides={sides} signedIn={signedIn} onStart={premise => start({ premise, format: 'news' })} />
                : <Stage sides={sides} world={world} onWorld={setWorld} signedIn={signedIn} onStart={premise => start({ premise, format: 'story', artStyle: 'Modern editorial' })} />}
            {side === 'news' && news}

            <section className="cast-you-know">
                <div>
                    <h2>Put someone you know in the lead</h2>
                    <p>Add a photo and they are drawn from the front, from the side and close up. Every picture after that starts from those drawings, so it is still them on the last page.</p>
                    <p>Your original photos stay on your device. Only the ones you pick are sent to the AI service that draws them. A photo you say has someone under 18 in it isn’t sent, and your words are used instead.</p>
                    <button type="button" className="btn big" onClick={() => start({ format: 'story' })}>Start with a photo</button>
                </div>
                <div><Compare /><p className="note">Drag the line. This woman doesn’t exist: we made up the photo for this page.</p></div>
            </section>

            <Formats onStart={format => start({ format, artStyle: 'Modern editorial' })} />
            {side === 'story' && news}

            <section id="again" className="again">
                <div className="lead">
                    <h2>Keep the people. Change the story.</h2>
                    <p>Everyone you make waits under Your characters. Pick them for the next story, and they arrive with the same face, hair and coat.</p>
                </div>
                <div className="reuse">
                    <figure className="drawn-once"><img src="/site/elena-sheet.webp" width="1400" height="1050" loading="lazy" alt="Elena drawn from the front, from the side and close up" /><figcaption>Drawn once</figcaption></figure>
                    {AGAIN.map(a => <figure key={a.text}><img src={a.art} width="764" height="900" loading="lazy" alt={a.alt} /><figcaption>{a.text}</figcaption></figure>)}
                </div>
            </section>

            <section className="posts">
                <div className="lead">
                    <h2>The story is done, and so are your posts</h2>
                    <p>Every short story and picture book comes with cards for Instagram or Facebook and a caption. Share a reading link, or save a PDF or an e-book. None of it takes tokens.</p>
                </div>
                <ul tabIndex={0} aria-label="The four cards of The One Lemon">{CARDS.map((alt, i) => <li key={alt}><img src={`/site/card-${i + 1}.webp`} width="640" height="800" loading="lazy" alt={alt} /></li>)}</ul>
            </section>

            <section id="styles" className="looks">
                <div className="lead"><h2>Give it your look</h2><p>One story can be a watercolor, the next a noir comic. Picked: <strong aria-live="polite">{style}</strong></p></div>
                <StyleGallery value={style} onPick={setStyle} />
                <button type="button" className="btn big" onClick={() => start({ format: 'story', artStyle: style })}>Start in this look</button>
            </section>

            <section id="price" className="last">
                <div>
                    <h2>{side === 'news' ? 'Your first news shorts are free' : 'Your first story is free'}</h2>
                    <p>You get {FREE_TOKENS} tokens when you confirm your email. That is enough for two or three short stories, a picture book and a comic, or {Math.floor(FREE_TOKENS / NEWS_SHORT_TOKENS)} news shorts. Changing the words yourself costs nothing.</p>
                    <div className="buttons"><button type="button" className="btn main big" onClick={open}>{signedIn ? 'Open the Studio' : 'Create a free account'}</button><button type="button" className="btn big" onClick={() => onNavigate('pricing')}>See the prices</button></div>
                </div>
                {side === 'news' ? <img className="host" src="/site/host-amara.webp" width="768" height="1024" loading="lazy" alt="" />
                    : <img src={`/site/${world.id}-phone.webp`} width="764" height="900" loading="lazy" alt="" />}
            </section>
        </main>
    );
};
