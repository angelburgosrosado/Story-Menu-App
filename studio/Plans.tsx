/** Plans and token packs: the list, which the website shows too, and the Studio page where they are bought. */
import React, { useCallback, useEffect, useState } from 'react';
import { comicsFrom, findPlan, FREE_TOKENS, Pack, PACKS, Plan, PLANS } from '../checkoutPrices';
import { Account, refreshAccount } from './account';
import { ApiError } from './api';
import { Bought, buy, changePlan, checkPayment, MyPlan, myPlan, openPortal, paymentsOpen, takeCheckout } from './billing';
import { Confirm, Problem } from './parts';

const count = (n: number) => n.toLocaleString('en-US');
const day = (time: number) => new Date(time).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** One spine for each comic, at the same scale everywhere, so the plans can be compared by eye */
const Spines: React.FC<{ comics: number }> = ({ comics }) => <div className="spines" aria-hidden="true">{Array.from({ length: comics }, (_, i) => <i key={i} />)}</div>;

type Action<T> = (item: T) => React.ReactNode;
export const PlanList: React.FC<{ action: Action<Plan>; current?: string | null }> = ({ action, current }) => (
    <ul className="plans">
        {PLANS.map(plan => (
            <li key={plan.id} className={current === plan.id ? 'mine' : undefined}>
                <h3>{plan.name}</h3>
                <p className="amount"><strong>${plan.price}</strong> a month</p>
                <Spines comics={comicsFrom(plan.tokens)} />
                <p><strong>About {comicsFrom(plan.tokens)} comics a month</strong><br />{count(plan.tokens)} tokens, added every month</p>
                {action(plan)}
            </li>
        ))}
    </ul>
);
export const PackList: React.FC<{ action?: Action<Pack> }> = ({ action }) => (
    <ul className="packs">
        {PACKS.map(pack => (
            <li key={pack.id}>
                <p className="amount"><strong>${pack.price}</strong> once</p>
                <p><strong>{count(pack.tokens)} tokens</strong><br />About {comicsFrom(pack.tokens)} comics</p>
                {action?.(pack)}
            </li>
        ))}
    </ul>
);

export const Plans: React.FC<{ account: Account | null; signIn: () => void }> = ({ account, signIn }) => {
    const [open, setOpen] = useState<boolean>();
    const [mine, setMine] = useState<MyPlan>();
    const [error, setError] = useState<ApiError>();
    const [busy, setBusy] = useState('');
    const [bought, setBought] = useState<Bought>();
    const who = account?.id;

    /** Runs one job at a time and shows what went wrong */
    const run = useCallback(async (name: string, work: () => Promise<unknown>) => {
        setBusy(name); setError(undefined);
        try { await work(); } catch (e) { setError(e instanceof ApiError ? e : new ApiError('Something went wrong. Please try again.', 0, 'failed')); }
        setBusy('');
    }, []);

    useEffect(() => { void paymentsOpen().then(setOpen); }, []);
    useEffect(() => {
        if (!open || !who) return;
        void run('load', async () => {
            const session = takeCheckout();
            if (session) { setBought(await checkPayment(session)); await refreshAccount(); }
            setMine(await myPlan());
        });
    }, [open, who, run]);

    const change = (plan: Plan) => run(plan.id, async () => {
        setBought(await changePlan(plan.id));
        await refreshAccount();
        setMine(await myPlan());
    });
    const ready = !!open && !!mine && !busy;
    const plan = findPlan(mine?.plan);
    const given = findPlan(mine?.given?.plan);
    const steady = mine?.status === 'active' && !mine.endsAt;

    const planButton = (item: Plan) => {
        if (!open || !account) return null;
        if (plan?.id === item.id) return <p className="yours">Your plan</p>;
        if (!plan) return <button type="button" className="btn main" disabled={!ready} onClick={() => { void run(item.id, () => buy(item.id)); }}>{busy === item.id ? 'Opening the payment page' : `Get ${item.name}`}</button>;
        if (!steady) return null;
        return busy === item.id ? <button type="button" className="btn" disabled>Changing your plan</button>
            : <Confirm label={`Change to ${item.name}`} confirm={`Pay $${item.price} and change`} onConfirm={() => { void change(item); }}
                question={`You pay $${item.price} now and a new month starts today, with ${count(item.tokens)} more tokens. The tokens you have stay. The rest of this month isn’t refunded.`} />;
    };

    return (
        <main className="billing">
            <div className="intro">
                <h1 className="display small">Plans and tokens</h1>
                {account ? <p>You have {count(account.tokens)} tokens, enough for about {comicsFrom(Math.max(0, account.tokens))} six-panel comics.</p>
                    : <p>New accounts get {FREE_TOKENS} free tokens for confirming their email, enough for a first comic.</p>}
            </div>
            {bought && <p className="notice" role="status">{bought.paid ? `Thank you. ${bought.tokens ? `${count(bought.tokens)} tokens from ${bought.name} are in your account.` : 'Your payment is in.'}` : 'Your bank is still working on the payment. The tokens arrive as soon as it goes through.'}</p>}
            <Problem error={error} signIn={signIn} />
            {open === false && <p className="notice" role="status">Payments aren’t open yet. These are the prices once they are.</p>}
            {open && !account && <div className="notice"><p>Sign in to get a plan or a pack.</p><button type="button" className="btn" onClick={signIn}>Sign in</button></div>}
            {given && <p className="notice">You have the {given.name} plan from us, without paying{mine?.given?.endsAt ? `, until ${day(mine.given.endsAt)}` : ''}. It adds {count(given.tokens)} tokens every month. If you get a paid plan, that one takes its place.</p>}
            {mine && (plan || mine.hasReceipts) && (
                <div className="picked">
                    <p>{!plan ? 'You pay for no monthly plan.' : mine.endsAt ? `${plan.name} ends on ${day(mine.endsAt)}. You keep the tokens you have.`
                        : mine.status === 'active' ? `${plan.name} renews on ${day(mine.renewsAt!)} for $${plan.price}.` : `The last payment for ${plan.name} didn’t go through. Check your card to keep the plan.`}</p>
                    <button type="button" className={`btn ${plan && mine.status !== 'active' ? 'main' : ''}`} disabled={!!busy} onClick={() => { void run('portal', openPortal); }}>{busy === 'portal' ? 'Opening' : 'Card, receipts and cancelling'}</button>
                </div>
            )}
            <section aria-labelledby="plans-title">
                <div className="intro"><h2 id="plans-title">Every month</h2><p>Tokens you don’t use stay in your account. Cancel whenever you like and keep them.</p></div>
                <PlanList action={planButton} current={plan?.id} />
            </section>
            <section aria-labelledby="packs-title">
                <div className="intro"><h2 id="packs-title">Just once</h2><p>For a few more comics, with or without a plan.</p></div>
                <PackList action={open && account ? pack => <button type="button" className="btn" disabled={!ready} onClick={() => { void run(pack.id, () => buy(pack.id)); }}>{busy === pack.id ? 'Opening the payment page' : `Get ${count(pack.tokens)} tokens`}</button> : undefined} />
            </section>
            <p className="quiet">Counts are for six-panel comics with both covers and about a third of the drawings done twice, drawn on Automatic. If a drawing fails, its tokens come back to you.</p>
        </main>
    );
};
