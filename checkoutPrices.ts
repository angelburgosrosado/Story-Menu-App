/** What everything costs. The pages show these and the server charges them, so the two can never differ. */
import { calculateTokenCost, PROFIT_MARGIN_MULTIPLIER, TOKEN_VALUE_USD } from './pricingIntelligence';

export interface Plan { id: string; name: string; /** Dollars a month */ price: number; /** Added each month */ tokens: number }
export interface Pack { id: string; name: string; /** Dollars, once */ price: number; tokens: number }

/** What a new account starts with, once. The same number is the default in db/schema.ts. */
export const FREE_TOKENS = 100;
export const PLANS: Plan[] = [
    { id: 'starter', name: 'Starter', price: 9, tokens: 800 },
    { id: 'creator', name: 'Creator', price: 19, tokens: 2000 },
    { id: 'studio', name: 'Studio', price: 39, tokens: 4500 },
];
export const PACKS: Pack[] = [
    { id: 'pack_small', name: 'Small pack', price: 5, tokens: 350 },
    { id: 'pack_medium', name: 'Medium pack', price: 12, tokens: 1000 },
    { id: 'pack_large', name: 'Large pack', price: 25, tokens: 2200 },
];

export const findPlan = (id: unknown): Plan | null => PLANS.find(p => p.id === id) || null;
export const findPack = (id: unknown): Pack | null => PACKS.find(p => p.id === id) || null;

/** Eleven drawings (six panels, two covers, about three for the cast and places), a third of them drawn again, and the writing */
const COMIC_TOKENS = Math.ceil(11 * 4 / 3) * calculateTokenCost('flux-3.1-image') + 1;
/** How many tokens can be spent before the AI services have cost us this much, at the most */
export const freeTokensFor = (dollars: number): number => Math.floor(dollars * PROFIT_MARGIN_MULTIPLIER / TOKEN_VALUE_USD + 1e-6);
/** About how many six-panel comics these tokens make */
export const comicsFrom = (tokens: number): number => Math.floor(tokens / COMIC_TOKENS);
