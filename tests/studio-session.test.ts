import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ stories: new Map<string, { story: any; revision: number }>(), files: new Map<string, string[]>() }));
vi.mock('../studio/api', async (original) => {
    const real = await original<typeof import('../studio/api')>();
    const found = (id: string) => {
        const saved = server.stories.get(id);
        if (!saved) throw new real.ApiError('Not found', 404, 'not_found');
        return { ...saved, shareToken: null, files: server.files.get(id) || [] };
    };
    return {
        ...real,
        cloud: {
            get: async (id: string) => found(id),
            save: async (id: string, story: any, revision: number) => {
                const now = server.stories.get(id)?.revision || 0;
                if (now !== revision) throw new real.ApiError('Changed', 409, 'changed_elsewhere', { revision: now });
                server.stories.set(id, { story: structuredClone(story), revision: now + 1 });
                return { revision: now + 1 };
            },
            putFile: async (id: string, file: string) => { server.files.set(id, [...(server.files.get(id) || []), file]); },
            remove: async (id: string) => { server.stories.delete(id); },
        },
    };
});

import * as local from '../studio/localStore';
import { closeAll, Session, setUser } from '../studio/session';
import { newMember, newPanel } from '../studio/story';

const say = (premise: string) => (s: any) => ({ ...s, premise });

describe('an open story', () => {
    beforeEach(() => { server.stories.clear(); server.files.clear(); closeAll(); setUser(null); });

    it('is kept in this browser without signing in, and joins the account after signing in', async () => {
        const session = Session.create();
        session.update(say('A map in a bottle'));
        await vi.waitFor(async () => expect((await local.getStory(session.id))?.story.premise).toBe('A map in a bottle'));
        await session.sync();
        expect(server.stories.size).toBe(0);

        setUser('ana');
        await session.sync();
        expect(server.stories.get(session.id)?.story.premise).toBe('A map in a bottle');
        expect(session.getView().save).toBe('saved');
    });

    it('sends drawings to the account but never the photos', async () => {
        setUser('ana');
        const session = Session.create();
        const blob = new Blob(['x'], { type: 'image/png' });
        const [photo, sheet, picture] = [await session.addFile(blob), await session.addFile(blob), await session.addFile(blob)];
        session.update(s => ({
            ...s, photos: [{ id: photo, label: 'Beach' } as any],
            cast: [newMember({ name: 'Nora', sheet, photos: [photo] })], panels: [newPanel({ picture })],
        }));
        await session.sync();
        expect(server.files.get(session.id)?.sort()).toEqual([sheet, picture].sort());
        expect(JSON.stringify(server.stories.get(session.id))).not.toContain(photo);
    });

    it('asks which copy to keep after a change on another device', async () => {
        setUser('ana');
        const session = Session.create();
        session.update(say('First'));
        await session.sync();
        const other = () => { const saved = server.stories.get(session.id)!; server.stories.set(session.id, { story: { ...saved.story, premise: 'Other device' }, revision: saved.revision + 1 }); };

        other();
        session.update(say('This device'));
        await session.sync();
        expect(session.getView().save).toBe('conflict');
        expect(server.stories.get(session.id)?.story.premise).toBe('Other device');
        await session.resolveConflict('this');
        expect(server.stories.get(session.id)?.story.premise).toBe('This device');

        other();
        session.update(say('Again'));
        await session.sync();
        await session.resolveConflict('other');
        expect(session.story.premise).toBe('Other device');
    });

    it('does not open or send a story that belongs to someone else on the same browser', async () => {
        setUser('ana');
        const session = Session.create();
        session.update(say('Private'));
        await session.sync();
        server.stories.delete(session.id);
        closeAll(); setUser('ben');
        await expect(Session.load(session.id)).rejects.toMatchObject({ status: 404 });
        session.update(say('Late change'));
        await session.sync();
        expect(server.stories.has(session.id)).toBe(false);
    });

    it('leaves nothing behind when it is deleted', async () => {
        setUser('ana');
        const session = Session.create();
        session.update(say('Gone'));
        await session.sync();
        await session.remove();
        expect(server.stories.has(session.id)).toBe(false);
        expect(await local.getStory(session.id)).toBeUndefined();
    });
});
