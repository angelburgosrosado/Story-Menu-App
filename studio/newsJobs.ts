/** The steps of a news short that ask the server for something. Each one saves its answer into the story it started from. */
import { enoughTicked, FoundFacts, NewsItem, Problem, TICK_MORE } from '../newsFacts';
import { personById } from '../publicPeople';
import { ApiError, Providers, send } from './api';
import { copyPortrait, drawPanel } from './make';
import { applyFacts, changeNews, newsOf, stampOf } from './news';
import type { Session } from './session';
import { addPerson, newPanel } from './story';
import type { NewsShort, Story } from './types';

export interface Today { on: boolean; items: NewsItem[]; madeAt: string | null; old: boolean }
export const getToday = (): Promise<Today> => send('GET', '/api/news/today');
export const refreshToday = (): Promise<Today> => send('POST', '/api/ai/news-today');

const need = (message: string | false) => { if (message) throw new ApiError(message, 0, 'incomplete'); };

const LOOKS = 12, LOOK_EVERY = 3000;
/** The facts that were being looked up when the phone locked or the connection dropped. They are paid for, so they are collected. */
const collectFacts = async (session: Session, before: string | undefined): Promise<FoundFacts | undefined> => {
    for (let look = 0; look < LOOKS; look++) {
        await new Promise(resolve => setTimeout(resolve, LOOK_EVERY));
        const found: FoundFacts | undefined = await send('GET', `/api/news/pieces/${session.id}`).catch(() => undefined);
        if (found && found.checkedAt !== before) return found;
    }
    return undefined;
};
export const lookUpFacts = (session: Session) => session.run('facts', async () => {
    const topic = session.story.premise.trim(), before = newsOf(session.story).found?.checkedAt;
    need(topic.length < 3 && 'Pick a story, type a topic or paste a link first.');
    const answer: FoundFacts = await send('POST', '/api/ai/news-facts', { id: session.id, topic }).catch(async e => {
        const found = e instanceof ApiError && e.code === 'offline' && await collectFacts(session, before);
        if (found) return found;
        throw e;
    });
    const { headline, serious, facts, checkedAt } = answer;
    session.update(s => applyFacts(s, { topic: answer.topic, headline, serious, facts, checkedAt }));
});

const asked = ({ story, id }: Session) => {
    const { ticked, confirmed, found, host } = newsOf(story);
    need(!enoughTicked(found?.facts || [], ticked) && TICK_MORE);
    need(!confirmed && 'Say that you checked the facts first.');
    return { id, ticked, confirmed, host };
};
/** What the check said about exactly these words. Anything typed since then still has to be checked. */
const checked = (s: Story, looked: NewsShort, problems: Problem[]): Partial<NewsShort> => ({ problems, passed: problems.length ? undefined : stampOf({ ...looked, found: looked.found ?? newsOf(s).found }) });

export const writeCards = (session: Session) => session.run('write', async () => {
    const body = asked(session), before = newsOf(session.story);
    const { cards, caption, scene, problems } = await send('POST', '/api/ai/news-short', { ...body, language: session.story.language });
    session.update(s => ({
        ...changeNews(s, { cards, caption, ...checked(s, { ...before, cards, caption }, problems) }), title: cards.hook,
        // A picture that is paid for stays until somebody asks for another one
        panels: s.panels.some(p => p.picture) ? s.panels : [newPanel({ action: scene })],
    }));
});

export const checkCards = (session: Session) => session.run('check', async () => {
    const body = asked(session), looked = newsOf(session.story);
    const { problems } = await send('POST', '/api/ai/news-check', { ...body, cards: looked.cards, caption: looked.caption });
    session.update(s => ({ ...changeNews(s, checked(s, looked, problems)), title: looked.cards!.hook }));
});

/** Another host takes over the scene that was written. Somebody else's picture stays until it is drawn again. */
export const setHost = (s: Story, id: string): Story => {
    const [before, after] = [personById(newsOf(s).host), personById(id)];
    return { ...changeNews(s, { host: id }), panels: s.panels.map(p => before && after ? { ...p, action: p.action.replaceAll(before.name, after.name) } : p) };
};
/** Draws the host for the first card, from their portrait in the library */
export const drawHost = async (session: Session, providers: Providers | null): Promise<void> => {
    const ready = await session.run('host', async () => {
        const person = personById(newsOf(session.story).host);
        need(!person && 'Choose who presents the news first.');
        need(!session.story.panels.length && 'Write the cards first.');
        if (session.story.cast[0]?.figure !== person!.id) {
            const { file, artStyle } = await copyPortrait(session, person!);
            session.update(s => addPerson({ ...s, cast: [] }, person!, file, artStyle));
        }
        session.update(s => ({ ...s, panels: s.panels.map(p => ({ ...p, characters: [{ id: s.cast[0].id, side: 'center' as const }] })) }));
    });
    if (ready) await drawPanel(session, session.story.panels[0].id, providers);
};
