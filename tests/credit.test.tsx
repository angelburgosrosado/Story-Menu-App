// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
const listStories = vi.fn();
vi.mock('../studio/localStore', () => ({ listStories: (...a: unknown[]) => listStories(...a) }));
import { profileOf, publicCredit } from '../studio/credit';
import { CreditFields } from '../studio/CreditFields';
import { epubTexts } from '../studio/epub';
import { newStory, publicStory } from '../studio/story';

afterEach(() => { cleanup(); listStories.mockReset(); });
const url = (id: any, typed: unknown) => profileOf(id, typed)?.url;

describe('who made a story', () => {
    it('takes a name or a pasted link', () => {
        for (const typed of ['maya.draws', '@maya.draws', 'https://www.instagram.com/maya.draws/?hl=en', 'instagram.com/maya.draws']) expect(profileOf('instagram', typed)).toEqual({ label: '@maya.draws', url: 'https://www.instagram.com/maya.draws' });
        expect(url('tiktok', 'https://www.tiktok.com/@maya')).toBe('https://www.tiktok.com/@maya');
        expect(url('x', 'https://twitter.com/maya')).toBe('https://x.com/maya');
        expect(url('youtube', 'https://youtube.com/channel/UCabcdefghijklmnopqrstuv')).toBe('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv');
        expect(profileOf('website', 'www.maya.com/books/')).toEqual({ label: 'maya.com/books', url: 'https://www.maya.com/books/' });
    });
    it('lets nothing else through', () => {
        for (const [id, typed] of [['instagram', 'https://evil.com/maya'], ['instagram', 'https://instagram.com.evil.com/maya'], ['x', 'my name'], ['tiktok', 'javascript:alert(1)'], ['youtube', 'https://youtube.com/watch?v=1'],
            ['website', 'javascript:alert(1)'], ['website', 'data:text/html,x'], ['website', 'https://bank.com@evil.com'], ['website', 'localhost'], ['website', 'hello there'], ['x', { a: 1 }], ['x', '']] as const) expect(profileOf(id, typed)).toBeNull();
        expect(publicCredit({ name: 5, profiles: null } as any)).toBeUndefined();
        expect(publicCredit({ name: ' ', profiles: { x: 'not ok!' } })).toBeUndefined();
    });
    const signed = { ...newStory('story'), title: 'T', credit: { name: 'Maya & Co', profiles: { instagram: '@maya', x: 'no good' } } };
    it('goes to readers and into the e-book', () => {
        expect(publicStory(signed).credit).toEqual({ name: 'Maya & Co', profiles: [{ site: 'Instagram', label: '@maya', url: 'https://www.instagram.com/maya' }] });
        expect('credit' in publicStory(newStory('story'))).toBe(false);
        const texts = epubTexts({ id: '1', story: publicStory({ ...signed, prose: [] }), made: new Date(0) }).map(f => f.data).join('');
        expect(texts).toContain('<dc:creator>Maya &amp; Co</dc:creator>');
        expect(texts).toContain('<a href="https://www.instagram.com/maya">@maya</a>');
    });
    const fields = (story: object, shareToken: string | null = null) => {
        const session = { update: vi.fn(), edit: vi.fn() };
        render(<CreditFields session={session as any} view={{ story: { ...newStory('story'), id: 'new', ...story }, shareToken } as any} account={{ id: 'me' } as any} />);
        return session;
    };
    it('fills in what this person typed last time, never someone else’s', async () => {
        listStories.mockResolvedValue([{ id: 'a', owner: null, story: { credit: { name: 'Guest', profiles: {} } } }, { id: 'b', owner: 'me', story: { credit: signed.credit } }]);
        const { update } = fields({});
        await waitFor(() => expect(update).toHaveBeenCalled());
        expect(update.mock.calls[0][0]({ id: 'new' }).credit).toEqual(signed.credit);
    });
    it('leaves a story alone that is signed or already shared', () => {
        fields({ credit: { name: '', profiles: {} } }); cleanup(); fields({}, 'token');
        expect(listStories).not.toHaveBeenCalled();
    });
    it('keeps what is typed, and says when a profile is wrong', () => {
        const { edit } = fields({ credit: signed.credit });
        expect(screen.getAllByRole('status')).toHaveLength(1);
        fireEvent.change(screen.getByLabelText(/^TikTok/), { target: { value: 'maya' } });
        expect(edit.mock.calls[0][0](signed).credit.profiles).toEqual({ instagram: '@maya', x: 'no good', tiktok: 'maya' });
    });
});
