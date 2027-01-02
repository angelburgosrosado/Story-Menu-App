/** Paying for plans and token packs. The paying itself happens on Stripe's pages. */
import { ApiError, send } from './api';

export interface MyPlan { plan: string | null; hasReceipts: boolean; status?: string; renewsAt?: number | null; endsAt?: number | null; /** A plan from us, without a payment */ given?: { plan: string; endsAt: number | null } }
export interface Bought { paid: boolean; name?: string; tokens?: number }

/** Whether anything can be bought yet. False when the server cannot say. */
export const paymentsOpen = (): Promise<boolean> => send('GET', '/api/checkout').then(r => r.open === true, () => false);
export const myPlan = (): Promise<MyPlan> => send('GET', '/api/checkout/plan');
export const changePlan = (item: string): Promise<Bought> => send('POST', '/api/checkout/change', { item });
export const checkPayment = (session: string): Promise<Bought> => send('POST', '/api/checkout/done', { session });

const leaveFor = async (path: string, body?: object) => {
    const { url } = await send('POST', path, body);
    if (!/^https:\/\//.test(url || '')) throw new ApiError('The payment page did not open. Please try again.', 502, 'no_address');
    window.location.assign(url);
};
export const buy = (item: string) => leaveFor('/api/checkout', { item });
export const openPortal = () => leaveFor('/api/checkout/portal');

/** Shows the plans, from wherever someone runs out of tokens */
export const PLANS_EVENT = 'open-plans';
export const showPlans = () => window.dispatchEvent(new Event(PLANS_EVENT));

/**
 * What Stripe's page sent back on the address: a finished checkout, or 'no' (went back) or 'billing'.
 * It is taken off the address at once, so a reload or a copied link does not carry it.
 */
const back = (() => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href), paid = url.searchParams.get('paid') || '';
    if (!paid) return '';
    url.searchParams.delete('paid');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    try { sessionStorage.setItem('story_menu_page', 'plans'); } catch { /* the Studio opens on its first page */ }
    return paid;
})();
export const cameBack = !!back;
let unread = back.startsWith('cs_') ? back : '';
/** The checkout that was just finished. Only the first caller gets it. */
export const takeCheckout = () => { const id = unread; unread = ''; return id; };
