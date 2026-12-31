/** The price page of the website. Buying happens in the Studio, where people are signed in. */
import React, { useEffect, useState } from 'react';
import { comicsFrom, FREE_TOKENS } from './checkoutPrices';
import { calculateTokenCost } from './pricingIntelligence';
import { paymentsOpen } from './studio/billing';
import { PackList, PlanList } from './studio/Plans';

const COSTS: [string, string][] = [
    ['A short story', 'About 30 tokens for 700 words with a cover and three pictures.'],
    ['A picture book', 'About 55 tokens for eight pages.'],
    ['One picture', `${calculateTokenCost('flux-3.1-image')} tokens on Automatic. Some drawing services you can pick instead take more.`],
    ['Planning the story', 'A token or so each time the app writes for you.'],
    ['Editing the words yourself', 'Nothing, however often you change them.'],
    ['Hearing it read aloud', 'Comics only: 2 or 3 tokens for each panel with words in it.'],
    ['A picture that fails', 'Nothing. Its tokens go back to your account.'],
];

export const PricingPage: React.FC<{ signedIn: boolean; onNavigate: (view: string) => void }> = ({ signedIn, onNavigate }) => {
    const [open, setOpen] = useState<boolean>();
    useEffect(() => { void paymentsOpen().then(setOpen); }, []);
    const start = () => {
        // The Studio opens on its plans, also after signing up first
        if (open) try { sessionStorage.setItem('story_menu_page', 'plans'); } catch { /* it opens on its first page */ }
        onNavigate(signedIn ? 'studio' : 'signup');
    };
    return (
        <main className="pricing">
            <div className="masthead">
                <h1 className="display">Pay for pictures, not for features</h1>
                <p>Every style, language and AI service comes with every account. A plan only adds tokens, and tokens are what pictures cost.</p>
            </div>
            <section className="box" aria-labelledby="monthly">
                <div className="heading"><h2 id="monthly" className="display small">Every month</h2><p>One spine is one six-panel comic.</p></div>
                <PlanList action={plan => open ? <button type="button" className="btn main" onClick={start}>Get {plan.name}</button> : null} />
                <p>Tokens you don’t use stay in your account. Cancel whenever you like and keep them.</p>
                {open === false && <p className="caption-box">Paid plans aren’t open yet. These are the prices once they are.</p>}
            </section>
            <section className="box" aria-labelledby="once">
                <div className="heading"><h2 id="once" className="display small">Just once</h2><p>For a few more stories, with or without a plan.</p></div>
                <PackList action={open ? pack => <button type="button" className="btn" onClick={start}>Get {pack.tokens.toLocaleString('en-US')} tokens</button> : undefined} />
            </section>
            <section>
                <h2 className="display small">What takes tokens</h2>
                <dl className="facts">{COSTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
                <p className="how-counted">Comics are counted with six panels, both covers, and about a third of the drawings done twice: {Math.round(800 / comicsFrom(800))} tokens or so each.</p>
            </section>
            {!signedIn && <section className="first-free">
                <h2 className="display small">Your first story is free</h2>
                <p>New accounts get {FREE_TOKENS} tokens for confirming their email. No card needed.</p>
                <button type="button" className="btn main big" onClick={() => onNavigate('signup')}>Create a free account</button>
            </section>}
        </main>
    );
};
