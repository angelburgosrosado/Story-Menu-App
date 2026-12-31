import type { Account } from './account';
import { makePdf } from './exportPdf';
import { findHeads } from './make';
import type { Session } from './session';
import { coversOf, isShortStory, letteringOf, publicStory, readable, titleOf, wordsOf } from './story';
import type { CoverKind } from './types';

const save = (pdf: Blob, name: string) => {
    const url = URL.createObjectURL(pdf);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/** Makes the finished part of the comic or the short story into a PDF and hands it to the browser. Problems show up under "pdf". */
export const downloadPdf = (session: Session, account: Account | null) => session.run('pdf', async () => {
    if (isShortStory(session.story)) {
        const { makeProsePdf } = await import('./prosePdf');
        const story = publicStory(session.story);
        return save(await makeProsePdf(story, async id => {
            const picture = await session.file(id);
            if (!picture) throw new Error('One of the pictures is still on another device. Open the story there and try again.');
            return picture;
        }), story.title || 'story');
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
    save(await makePdf(titleOf(story), panels, await coverFor('front'), await coverFor('back'), choice && { ...choice, language: story.readIn }), titleOf(story) || 'comic');
});
