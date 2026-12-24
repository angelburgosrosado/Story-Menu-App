/** The homepage. Every comic and drawing on it was made with the app. */
import React, { useState } from 'react';
import { keepIdea } from './homeIdea';
import { calculateTokenCost } from './pricingIntelligence';
import { StyleGallery } from './studio/Options';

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
    const [style, setStyle] = useState('Bold ink and flat color');
    const [reading, setReading] = useState(COMICS[0]);
    const picture = calculateTokenCost('flux-3.1-image');

    const start = (idea: { premise?: string; artStyle?: string }) => { keepIdea(idea); onNavigate(signedIn ? 'studio' : 'signup'); };

    return (
        <main>
            <section className="opening">
                <div className="opening-words">
                    <h1 className="display">Say what happens. Get a comic.</h1>
                    <p>Story.Menu turns one line or a few photos into a finished comic, with the same faces in every panel and an ending.</p>
                    <form onSubmit={e => { e.preventDefault(); start({ premise }); }}>
                        <label className="field">What happens in it?
                            <textarea value={premise} maxLength={2000} onChange={e => setPremise(e.target.value)} placeholder="A fox who delivers mail finds a baby dragon asleep in her bag" />
                        </label>
                        <div className="buttons"><button type="submit" className="btn main big">Make this comic</button></div>
                    </form>
                    {!signedIn && <p className="quiet">New accounts get 100 free tokens, enough for a six-panel comic. No card needed.</p>}
                </div>
                <div className="opening-art">
                    <img className="art-page" src="/site/dragon-page.webp" width="1200" height="2221" alt="" />
                    <img className="art-cover" src="/site/dragon-cover.webp" width="800" height="1035" alt="The cover and first page of A Dragon in the Mailbag, a comic made with Story.Menu" />
                </div>
            </section>

            <section id="how">
                <div className="section-head"><h2 className="display small">You see every step before it’s final</h2></div>
                <ol className="strip-page">
                    {STEPS.map(s => <li key={s.title}><img src={s.art} alt={s.alt} width="800" height="600" loading="lazy" /><h3>{s.title}</h3><p>{s.text}</p></li>)}
                </ol>
            </section>

            <section id="examples">
                <div className="section-head"><h2 className="display small">Read one before you make one</h2><p>These pages are shown exactly as the app made them.</p></div>
                <div className="shelf">
                    <div className="covers-list" role="group" aria-label="Comic to read">
                        {COMICS.map(c => <button key={c.id} type="button" aria-pressed={reading.id === c.id} onClick={() => setReading(c)}>
                            <img src={`/site/${c.id}-cover.webp`} width="800" height="1035" loading="lazy" alt={c.cover} /><span>{c.title}</span></button>)}
                    </div>
                    <figure className="whole-page">
                        <figcaption>It started from this: “{reading.line}”</figcaption>
                        {/* On a phone the panels go under each other, so the words can be read */}
                        <picture key={reading.id}>
                            <source media="(max-width: 640px)" srcSet={`/site/${reading.id}-phone.webp`} />
                            <img src={`/site/${reading.id}-page.webp`} width="1200" height="2221" loading="lazy" alt={reading.page} />
                        </picture>
                    </figure>
                </div>
            </section>

            <section id="styles">
                <div className="section-head"><h2 className="display small">One scene, fifteen styles</h2><p>Pick the one your comic should have.</p></div>
                <StyleGallery value={style} onPick={setStyle} />
                <div className="after"><button type="button" className="btn main big" onClick={() => start({ premise, artStyle: style })}>Start in this style</button><span>{style}</span></div>
            </section>

            <section>
                <div className="section-head"><h2 className="display small">When it’s finished</h2></div>
                <dl className="facts">{FACTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
            </section>

            <section id="price" className="price">
                <div>
                    <h2 className="display small">Your first comic is free</h2>
                    <button type="button" className="btn big" onClick={() => onNavigate(signedIn ? 'studio' : 'signup')}>{signedIn ? 'Open the Studio' : 'Create a free account'}</button>
                </div>
                <div>
                    <p>You start with 100 tokens. A drawing usually takes {picture}, so a six-panel comic with its cast and places takes about half. Editing the words yourself costs nothing.</p>
                    <p>Paid plans aren’t open yet.</p>
                </div>
            </section>
        </main>
    );
};
