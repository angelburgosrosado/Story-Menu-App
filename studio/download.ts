import type { Account } from './account';
import { makePdf } from './exportPdf';
import { findHeads } from './make';
import type { Session } from './session';
import { publicCredit } from './credit';
import { isSatire, coversOf, isShortStory, letteringOf, publicStory, readable, saysFiction, titleOf, wordsOf } from './story';
import { fictionNote } from './titleFonts';
import type { CoverKind } from './types';

const save = (file: Blob, name: string, ending = 'pdf') => {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${ending}`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/** The pictures of a short story, for the PDF, the e-book and the cards */
export const pictureOf = (session: Session) => async (id: string): Promise<Blob> => {
    const picture = await session.file(id);
    if (!picture) throw new Error('One of the pictures is still on another device. Open the story there and try again.');
    return picture;
};

/** Problems show up under "epub" */
export const downloadEpub = (session: Session) => session.run('epub', async () => {
    const { makeEpub } = await import('./epub');
    const story = publicStory(session.story);
    save(await makeEpub(session.id, story, pictureOf(session)), story.title || 'story', 'epub');
});

const asFiles = (cards: Blob[], name: string) => cards.map((card, i) => new File([card], `${name} ${i + 1}.jpg`, { type: 'image/jpeg' }));

/** Whether this is a phone or tablet whose share menu takes pictures */
export const sharesPictures = (): boolean => window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: asFiles([new Blob(['1'])], 'card') });

/** On a phone the cards go to its share menu, where they can be saved to the photos or posted at once. Elsewhere they come as one file. */
export const saveCards = (session: Session, cards: Blob[]) => session.run('cards', async () => {
    const title = publicStory(session.story).title || 'story';
    const name = title.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const files = asFiles(cards, name);
    if (sharesPictures()) {
        try { await navigator.share({ files }); return; } catch (e) {
            // Closing the menu is not a problem
            if (e instanceof Error && e.name === 'AbortError') return;
        }
    }
    const { zip } = await import('./zip');
    save(await zip(files.map(file => ({ name: file.name, data: file }))), `${title} cards`, 'zip');
});

/** Makes the finished part of the comic or the short story into a PDF and hands it to the browser. Problems show up under "pdf".
 *  The reading link goes in unless the maker said no. A button with no choice beside it (`asked` is off) never turns the link on by itself. */
export const downloadPdf = (session: Session, account: Account | null, asked = false) => session.run('pdf', async () => {
    const link = account && session.story.pdfLink !== false && (asked || session.getView().shareToken) ? await session.readingLink() : undefined;
    if (isShortStory(session.story)) {
        const story = publicStory(session.story);
        const make = story.prose!.pictureBook ? (await import('./bookPdf')).makeBookPdf : (await import('./prosePdf')).makeProsePdf;
        return save(await make(story, pictureOf(session), link), story.title || 'story');
    }
    if (account) await findHeads(session);
    const { story } = session;
    const { panels: shown, choice } = readable(story);
    const panels = [];
    for (const p of shown) {
        const picture = await session.file(p.picture!);
        if (!picture) throw new Error('One of the drawings is still on another device. Open the comic there and try again.');
        panels.push({ path: p.path, shot: p.shot, picture, words: letteringOf(p, wordsOf(story, p)) });
    }
    const covers = coversOf(story);
    const coverFor = async (kind: CoverKind) => {
        const file = covers[kind].picture;
        if (!file) return undefined;
        const picture = await session.file(file);
        if (!picture) throw new Error('One of the covers is still on another device. Open the comic there and try again.');
        return { picture, line: wordsOf(story, covers[kind]).caption };
    };
    save(await makePdf(titleOf(story), panels, await coverFor('front'), await coverFor('back'), choice && { ...choice, language: story.readIn }, { language: story.readIn, ...(isSatire(story) && { satire: true as const }), note: saysFiction(story) ? fictionNote(story.readIn) : undefined, link, credit: publicCredit(story.credit) }), titleOf(story) || 'comic');
});
