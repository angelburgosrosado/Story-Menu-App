import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comicPages, titleOnPage } from '../studio/pages';
import { closeAll, Session, setUser } from '../studio/session';
import { newMember, newPanel, newStory } from '../studio/story';

const clock = (ms: number) => vi.setSystemTime(Date.now() + ms);
const title = (value: string) => (s: any) => ({ ...s, title: value });

describe('undo and redo', () => {
    beforeEach(() => { closeAll(); setUser(null); vi.useFakeTimers({ toFake: ['Date'] }); });
    afterEach(() => { vi.useRealTimers(); });

    it('takes quick typing back as one change, and brings it back', () => {
        const session = Session.create();
        session.edit(title('The'));
        session.edit(title('The Map'));
        clock(2000);
        session.edit(title('The Lost Map'));
        session.undo();
        expect(session.story.title).toBe('The Map');
        session.undo();
        expect(session.story.title).toBe('');
        expect(session.getView()).toMatchObject({ canUndo: false, canRedo: true });
        session.redo();
        session.redo();
        expect(session.story.title).toBe('The Lost Map');
        expect(session.getView()).toMatchObject({ canUndo: true, canRedo: false });
    });

    it('keeps a drawing that was finished after the change', () => {
        const session = Session.create();
        const panel = newPanel({ caption: 'Dusk' });
        session.update(s => ({ ...s, panels: [panel] }));
        session.edit(s => ({ ...s, panels: s.panels.map(p => ({ ...p, caption: 'Dawn' })) }));
        session.update(s => ({ ...s, panels: s.panels.map(p => ({ ...p, picture: 'drawn' })) }));
        session.undo();
        expect(session.story.panels[0]).toMatchObject({ caption: 'Dusk', picture: 'drawn' });
    });

    it('brings back a deleted panel with its drawing, also after the comic was opened again', async () => {
        const session = Session.create();
        const picture = await session.addFile(new Blob(['x'], { type: 'image/png' }));
        session.update(s => ({ ...s, panels: [newPanel({ picture }), newPanel()] }));
        session.edit(s => ({ ...s, panels: s.panels.slice(1) }));
        await session.tidy();
        session.undo();
        expect(session.story.panels[0].picture).toBe(picture);
        expect(await session.file(picture)).toBeTruthy();
    });

    it('cannot go back past a new plan, and never takes back that there is a child in the photos', () => {
        const session = Session.create();
        session.edit(title('A'));
        session.update(s => ({ ...s, panels: [newPanel()] }));
        expect(session.getView().canUndo).toBe(false);
        session.edit(s => ({ ...s, minors: true, cast: [newMember()] }));
        session.undo();
        expect(session.story).toMatchObject({ minors: true, cast: [] });
    });
});

describe('the pages of a comic', () => {
    it('hold every panel once, in order', () => {
        const story = { ...newStory(), title: 'Map', panels: Array.from({ length: 12 }, () => newPanel()) };
        const pages = comicPages(story);
        expect(pages.length).toBeGreaterThan(1);
        expect(pages.flat().map(p => p.id)).toEqual(story.panels.map(p => p.id));
        expect(titleOnPage(story)).toBe(true);
    });
});
