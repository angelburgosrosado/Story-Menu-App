import type { Format } from './studio/story';

/** What someone wrote or picked on the homepage. It waits in this tab until the Studio opens, through signing up if needed. */
const KEY = 'story_menu_idea';
const FORMATS: Format[] = ['story', 'picture-book', 'comic', 'news'];
export interface HomeIdea { premise?: string; artStyle?: string; format?: Format }

/** Where "Make your own" on a news short leads: a new news short, through signing up if needed */
export const MAKE_NEWS = '/make-news';

export const keepIdea = (idea: HomeIdea) => {
    try {
        sessionStorage.setItem(KEY, JSON.stringify(idea));
        // The Studio opens on its last page, and the idea belongs on the first
        sessionStorage.setItem('story_menu_page', 'start');
    } catch { /* storage is off, so the Studio opens empty */ }
};

/** Hands the idea over once */
export const takeIdea = (): HomeIdea | null => {
    try {
        const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        sessionStorage.removeItem(KEY);
        if (!saved || typeof saved !== 'object') return null;
        const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
        const idea = { premise: text(saved.premise), artStyle: text(saved.artStyle), format: FORMATS.find(f => f === saved.format) };
        return idea.premise || idea.artStyle || idea.format ? idea : null;
    } catch { return null; }
};
