// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { codeFor, readAndShare } from '../studio/lastPage';
import { newStory } from '../studio/story';
import { PdfDownload } from '../studio/PdfDownload';
import { ShareLink } from '../studio/ShareLink';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('sharing from the PDF', () => {
    it('makes a square code with the three corner marks scanners look for', () => {
        const code = codeFor('https://www.story.menu/read/kwZp5xVy3AX6DOBaVMwBPB06RC3A-PKf');
        const n = code.length, mark = (r: number, c: number) => [0, 6].every(i => code[r + i][c] && code[r][c + i]) && !code[r + 1][c + 1] && code[r + 3][c + 3];
        expect(code.every(row => row.length === n)).toBe(true);
        expect([mark(0, 0), mark(0, n - 7), mark(n - 7, 0), code[n - 4][n - 4] && mark(n - 7, n - 7)]).toEqual([true, true, true, false]);
    });
    it('speaks the language of the story', () => {
        expect(readAndShare('es-ES')).toBe('Lee y comparte esta historia');
        expect(readAndShare('xx')).toBe('Read and share this story');
    });
    const choice = (account: unknown, pdfLink?: boolean) => {
        const update = vi.fn(), signIn = vi.fn();
        render(<PdfDownload session={{ update } as any} view={{ story: { ...newStory('story'), pdfLink }, busy: new Set() } as any} account={account as any} signIn={signIn} />);
        return { box: screen.getByRole('checkbox') as HTMLInputElement, update, signIn };
    };
    it('keeps the link out of the file until the maker asks for it', () => {
        const { box, update } = choice({ id: 'a' });
        expect(box.checked).toBe(false);
        fireEvent.click(box);
        expect(update.mock.calls[0][0]({ title: 'T' })).toEqual({ title: 'T', pdfLink: true });
    });
    it('asks someone without an account to sign in first', () => {
        const { box, update, signIn } = choice(null);
        fireEvent.click(box);
        expect([signIn.mock.calls.length, update.mock.calls.length]).toEqual([1, 0]);
    });
});

describe('the Share button for readers', () => {
    const press = async (nav: object) => {
        vi.stubGlobal('navigator', nav);
        render(<ShareLink title="The Night Whale" />);
        await act(async () => { fireEvent.click(screen.getByRole('button')); });
        return screen.getByRole('button').textContent;
    };
    it('opens the share menu where there is one, and copies the link elsewhere', async () => {
        const share = vi.fn().mockResolvedValue(undefined), writeText = vi.fn().mockResolvedValue(undefined);
        expect(await press({ share, clipboard: { writeText } })).toBe('Share this story');
        expect(share.mock.calls[0][0].title).toBe('The Night Whale');
        expect(writeText).not.toHaveBeenCalled();
        cleanup();
        expect(await press({ clipboard: { writeText } })).toBe('Link copied');
    });
    it('says nothing when the menu is closed, and copies when it fails', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined), fail = (name: string) => vi.fn().mockRejectedValue(Object.assign(new Error('no'), { name }));
        expect(await press({ share: fail('AbortError'), clipboard: { writeText } })).toBe('Share this story');
        cleanup();
        expect(await press({ share: fail('NotAllowedError'), clipboard: { writeText } })).toBe('Link copied');
    });
});
