/** News shorts: what the Studio keeps about one, and what readers may see of it. */
import { isFresh, publicFacts, startTicked } from '../newsFacts';
import type { FoundFacts, NewsCards, PublicNews } from '../newsFacts';
import type { NewsShort, Story } from './types';

const FIRST_HOST = 'benjamin-franklin';
export const newsOf = (s: Pick<Story, 'news'>): NewsShort => s.news || { host: FIRST_HOST, ticked: [], caption: '' };
export const changeNews = (s: Story, change: Partial<NewsShort>): Story => ({ ...s, news: { ...newsOf(s), ...change } });
export const changeCard = (s: Story, part: keyof NewsCards, words: string): Story => {
    const { cards } = newsOf(s);
    return cards ? changeNews(s, { cards: { ...cards, [part]: words } }) : s;
};
/** New facts start with the sound ones ticked. Cards that were written stay, and have to pass the check again. */
export const applyFacts = (s: Story, found: FoundFacts): Story =>
    ({ ...changeNews(s, { found, ticked: startTicked(found.facts), confirmed: false, problems: undefined }), title: newsOf(s).cards ? s.title : found.headline });

/** Everything the check looked at. When any of it changes, the cards are checked again. */
export const stampOf = ({ cards, caption, ticked, found }: NewsShort): string => JSON.stringify([cards, caption.trim(), [...ticked].sort(), found?.checkedAt]);
/** The cards say what the facts say, as far as the check can tell */
export const passes = (s: Pick<Story, 'news'>): boolean => { const news = newsOf(s); return !!news.cards && news.passed === stampOf(news); };
export const factsAreFresh = (s: Pick<Story, 'news'>, now?: number): boolean => { const { found } = newsOf(s); return !!found && isFresh(found.checkedAt, now); };

/** The reading link shows the server's own copy of this instead, which only holds cards that passed the check */
export const publicNews = (s: Story): PublicNews => {
    const { cards, ticked, found, host } = newsOf(s), text = (value: unknown) => typeof value === 'string' ? value.slice(0, 600) : '';
    return {
        cards: { hook: text(cards?.hook), big: text(cards?.big), what: text(cards?.what), why: text(cards?.why), close: text(cards?.close) },
        facts: publicFacts((found?.facts || []).filter(f => ticked.includes(f.id))), checkedAt: text(found?.checkedAt), host: text(host),
    };
};
