/**
 * News shorts: what a fact is, and the rules about facts that the browser and the server share.
 */
import { PEOPLE, PublicPerson } from './publicPeople';

export interface NewsSource { url: string; name: string }
export interface NewsFact {
    id: string;
    kind: 'what' | 'number' | 'when' | 'where' | 'who' | 'why' | 'next';
    text: string;
    /** The story doesn't stand without it */
    key: boolean;
    sources: NewsSource[];
    /** What another source says instead */
    differs?: string;
}
export type CardPart = 'hook' | 'what' | 'why' | 'close';
export interface NewsCards {
    hook: string;
    /** The one number or date that stands large on the second card. Empty when there is none. */
    big: string;
    what: string;
    why: string;
    close: string;
}
export const CARD_PARTS: (keyof NewsCards)[] = ['hook', 'big', 'what', 'why', 'close'];
/** How many letters fit on a card */
export const CARD_ROOM: Record<keyof NewsCards, number> = { hook: 80, big: 16, what: 190, why: 230, close: 130 };

export interface NewsItem { title: string; about: string; serious: boolean; sources: NewsSource[] }

/** Facts are looked up again when they are older than this */
export const FRESH_HOURS = 24;
export const isFresh = (checkedAt: string, now = Date.now()): boolean => now - Date.parse(checkedAt) < FRESH_HOURS * 3600_000;

const TWO_PART = /^(co|com|org|net|gov|gob|edu|ac)\.[a-z]{2}$/;
/** The site behind an address, so two pages of one newspaper count as one source */
export const siteOf = (url: string): string => {
    try {
        const parts = new URL(url).hostname.toLowerCase().split('.');
        return parts.slice(TWO_PART.test(parts.slice(-2).join('.')) ? -3 : -2).join('.');
    } catch { return ''; }
};
export const sitesOf = (sources: NewsSource[]): number => new Set(sources.map(s => siteOf(s.url)).filter(Boolean)).size;

/** Why a fact starts unticked. Empty when it is sound. */
export const doubtAbout = (fact: NewsFact): '' | 'differs' | 'one-source' => fact.differs ? 'differs' : fact.key && sitesOf(fact.sources) < 2 ? 'one-source' : '';
export const startTicked = (facts: NewsFact[]): string[] => facts.filter(f => !doubtAbout(f)).map(f => f.id);

/** Numbers as they are read: 1,000 and 1000 are the same */
const numbersIn = (text: string): string[] => (text.match(/\d+(?:[.,:]\d+)*/g) || []).map(n => n.replace(/,(?=\d{3}\b)/g, '').replace(/^0+(?=\d)/, ''));
/** Numbers on the cards that are in none of the facts */
export const strayNumbers = (cards: NewsCards, facts: string[]): string[] => {
    const known = new Set(facts.flatMap(numbersIn));
    return [...new Set(CARD_PARTS.flatMap(part => numbersIn(cards[part])))].filter(n => !known.has(n));
};

/** People from long ago can present the news: nobody can take it for something they said. People who died recently are left out. */
export const canHost = (p: PublicPerson | undefined): boolean => p?.group === 'Long ago';
export const HOSTS: PublicPerson[] = PEOPLE.filter(canHost);
