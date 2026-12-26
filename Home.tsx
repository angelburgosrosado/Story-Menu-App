/** The homepage. Every comic and drawing on it was made with the app. */
import React, { useState } from 'react';
import { keepIdea } from './homeIdea';
import { showSection } from './SiteShell';
import { calculateTokenCost } from './pricingIntelligence';
import { StyleGallery } from './studio/Options';
import { PANEL_COUNTS } from './studio/story';

const STEPS = [
    { art: '/studio/arrive-photo.svg', alt: 'A picture of a girl in a red raincoat and her dog on a beach', title: 'Bring photos or one line', text: 'Add photos of the people and places, or write what happens.' },
    { art: '/site/cast.webp', alt: 'The same girl drawn from the front, from the side and close up', title: 'Check the cast', text: 'Everyone and every place is drawn once. Panels are drawn from these, so faces and clothes stay the same.' },
    { art: '/studio/arrive-plan.svg', alt: 'The first panel as a pencil sketch', title: 'Read it in pencil', text: 'Change words, views and who stands where. Nothing is drawn yet, so it costs nothing.' },
    { art: '/studio/sample/1.webp', alt: 'The finished panel: the girl and her dog walk toward a bottle on the beach', title: 'Keep or redraw each panel', text: 'One wrong panel never means starting over.' },
];

const COMICS = [
    {
        id: 'dragon', title: 'A Dragon in the Mailbag', cover: 'A fox and a badger lean over a mailbag with a small turquoise dragon in it',
        line: 'Juno, a fox who delivers mail, and her talkative friend Pip, a small badger, find a lost baby dragon asleep in the mailbag, in a snowy mountain village at dusk. They argue about what to do. Lots of dialogue and close-ups.',
        page: 'A page of six panels. In a snowy village, Juno the fox tells Pip the badger that something in her bag is snoring. They find a baby dragon among the letters. Pip wants to look for its family, but Juno says it would be cold, and the post office is warm. They make it a nest from her scarf. The last caption reads: The lost dragon was safe, warm, and watched over by two new friends.',
    },
    {
        id: 'clock', title: 'The Clockwork Team', cover: 'A girl, an old clockmaker and a brass robot in a clock tower',
        line: 'Maya, a ten year old girl inventor with curly hair, her grandfather Tomas, a tall clockmaker with a grey moustache, and Bolt, a small brass robot, try to restart the town clock before midnight. They disagree about how, then work together. Lots of dialogue.',
        page: 'A page of six panels. The town clock has stopped before midnight. Maya wants to push the stuck gear, her grandfather Tomas wants to look first, and Bolt the robot offers to turn it by hand. They find a piece of brass in the gears. Maya lifts it out while Bolt holds the gear steady. The last caption reads: At midnight, the town clock chimed again.',
    },
];

const FACTS = [
    ['Share it your way', 'Send a reading link, download a PDF, or have a narrator read it aloud in an AI voice.'],
    ['Read it in another language', 'Write in one of 16 languages, then translate the words without drawing anything again.'],
    ['Choose who writes and draws', 'Story.Menu works with several AI services, OpenAI, Claude and FLUX among them. Pick one for each job, or leave it on automatic.'],
    ['Your photos stay yours', 'Original photos stay on your device. Only the ones you pick are sent to the AI service that reads or draws them. If you say someone in them is under 18, the photos aren’t sent, and your words are used instead.'],
];

export const Home: React.FC<{ signedIn: boolean; onNavigate: (view: string) => void }> = ({ signedIn, onNavigate }) => {
    const [premise, setPremise] = useState('');
    const [panelCount, setPanelCount] = useState(6);
    const [style, setStyle] = useState('Bold ink and flat color');
    const [reading, setReading] = useState(COMICS[0]);
    const picture = calculateTokenCost('flux-3.1-image');

    const start = (idea: { premise?: string; artStyle?: string }) => { keepIdea({ ...idea, panelCount }); onNavigate(signedIn ? 'studio' : 'signup'); };

    return (
        <main>
            <div className="masthead">
                <h1 className="display">Say what happens. Get a comic.</h1>
                <p>Story.Menu turns one line or a few photos into a finished comic, with the same faces in every panel and an ending.</p>
            </div>

            <section className="opening">
                <div className="splash">
                    <div className="scene"><img src="/site/village.webp" width="1100" height="619" alt="" /></div>
                    <img className="hero-fox" src="/site/fox-big.webp" width="529" height="753" alt="Juno, a fox in a teal coat, from a comic made with Story.Menu" />
                    <form onSubmit={e => { e.preventDefault(); start({ premise }); }}>
                        <label htmlFor="idea" className="display small">So, what happens?</label>
                        <textarea id="idea" value={premise} rows={3} maxLength={2000} onChange={e => setPremise(e.target.value)} placeholder="A fox who delivers mail finds a baby dragon asleep in her bag" />
                        <div className="buttons">
                            <button type="submit" className="btn main big">Draw it!</button>
                            <button type="button" className="btn" onClick={() => start({ premise })}>Start with photos</button>
                        </div>
                    </form>
                    {/* The cast and the places are drawn too: about three pictures */}
                    <p className="cost-tag">{panelCount} panels, about {(panelCount + 3) * picture} tokens</p>
                </div>
                <button type="button" className="meanwhile" onClick={() => { setReading(COMICS[1]); showSection('examples'); }}>
                    <span className="scene"><img src="/site/tower.webp" width="588" height="330" alt="" /></span>
                    <img src="/site/bolt.webp" width="288" height="423" alt="" />
                    <span className="caption-box">Meanwhile, at midnight</span>
                    <strong className="display small">Read The Clockwork Team</strong>
                </button>
                <fieldset className="how-long">
                    <legend className="display small">How long?</legend>
                    <div>{PANEL_COUNTS.map(n => <button key={n} type="button" aria-label={`${n} panels`} aria-pressed={panelCount === n} onClick={() => setPanelCount(n)}>{n}</button>)}</div>
                </fieldset>
                {!signedIn && <p className="free">New accounts get 100 free tokens for confirming their email, enough for a six-panel comic. No card needed.</p>}
            </section>

            <section id="how">
                <h2 className="display small">You see every step before it’s final</h2>
                <ol className="strip-page">
                    {STEPS.map(s => <li key={s.title}><img src={s.art} alt={s.alt} width="800" height="600" loading="lazy" /><h3>{s.title}</h3><p>{s.text}</p></li>)}
                </ol>
            </section>

            <section id="styles" className="box">
                <div className="heading"><h2 className="display small">Pick your ink</h2><p aria-live="polite">{style}</p></div>
                <StyleGallery value={style} onPick={setStyle} />
                <button type="button" className="btn main big" onClick={() => start({ premise, artStyle: style })}>Start in this style</button>
            </section>

            <section id="examples">
                <h2 className="display small">Read one before you make one</h2>
                <p>These pages are shown exactly as the app made them.</p>
                <div className="shelf">
                    <div className="covers-list" role="group" aria-label="Comic to read">
                        {COMICS.map(c => <button key={c.id} type="button" aria-pressed={reading.id === c.id} onClick={() => setReading(c)}>
                            <img src={`/site/${c.id}-cover.webp`} width="800" height="1035" loading="lazy" alt={c.cover} /><span>{c.title}</span></button>)}
                    </div>
                    <figure className="whole-page">
                        <figcaption className="caption-box">It started from this: “{reading.line}”</figcaption>
                        {/* On a phone the panels go under each other, so the words can be read */}
                        <picture key={reading.id}>
                            <source media="(max-width: 640px)" srcSet={`/site/${reading.id}-phone.webp`} />
                            <img src={`/site/${reading.id}-page.webp`} width="1200" height="2221" loading="lazy" alt={reading.page} />
                        </picture>
                    </figure>
                </div>
            </section>

            <section>
                <h2 className="display small">When it’s finished</h2>
                <dl className="facts">{FACTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
            </section>

            <section id="price" className="box price">
                <div className="stack">
                    <h2 className="display small">Your first comic is free</h2>
                    <p>You start with 100 tokens once you confirm your email. A drawing usually takes {picture}, so a six-panel comic with its cast and places takes about half. Editing the words yourself costs nothing.</p>
                    <div className="buttons"><button type="button" className="btn main big" onClick={() => onNavigate(signedIn ? 'studio' : 'signup')}>{signedIn ? 'Open the Studio' : 'Create a free account'}</button><button type="button" className="btn big" onClick={() => onNavigate('pricing')}>See the prices</button></div>
                </div>
                <div className="gang">
                    <img src="/site/fox.webp" width="320" height="520" loading="lazy" alt="" />
                    <img src="/site/badger.webp" width="214" height="313" loading="lazy" alt="" />
                    <img src="/site/maya.webp" width="191" height="460" loading="lazy" alt="" />
                    <img src="/site/tomas.webp" width="223" height="620" loading="lazy" alt="The casts of the two comics above: Juno, Pip, Maya and Tomas" />
                </div>
            </section>
        </main>
    );
};
