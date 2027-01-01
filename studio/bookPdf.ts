/** Makes a picture book into a PDF, one picture and its words on every page */
import { wrap } from './lettering';
import { pagesOf } from './bookPages';
import type { BookPage } from './bookPages';
import { addLastPage } from './lastPage';
import { canvasOf, drawInto, INK, lettersReady, NIGHT, paintCover, titleFontOf, toJpeg } from './paint';
import type { GetFile } from './paint';
import { BOOK_FONT, fictionNote } from './titleFonts';
import type { PublicBlock, PublicStory } from './types';

const [W, H] = [576, 720]; // 8 by 10 inches, in points
const PIXELS = 2.5; // 180 dpi, all that the drawings hold
const [SIDE, FOOT] = [48, H - 44];
const [LARGEST, SMALLEST, LEAD] = [20, 17, 1.36];
const LEAST_PICTURE = 380;
const AIR = 26;

export interface BookSheet { picture?: { file: string; h: number }; size: number; lines: string[]; top: number }
/** The picture fills the width. The longest page sets one size of type for the whole book. Words that still don't fit take room from the picture, and then go on to another page. */
export const layOutBook = (pages: BookPage<PublicBlock>[], measure: (text: string, size: number) => number): BookSheet[] => {
    const set = ({ words }: BookPage<PublicBlock>, size: number) => words.flatMap(b => wrap(s => measure(s, size), b.text.replace(/\s+/g, ' ').trim(), W - SIDE * 2));
    const tall = (size: number, lines: string[]) => lines.length * size * LEAD + AIR * 1.6;
    let size = LARGEST;
    for (const page of pages) while (page.picture && size > SMALLEST && tall(size, set(page, size)) > FOOT - W) size--;
    return pages.flatMap(page => {
        const { picture } = page, lines = set(page, size);
        const h = picture ? Math.min(W, Math.max(LEAST_PICTURE, FOOT - tall(size, lines))) : 0;
        const sheets: BookSheet[] = [];
        for (let at = 0, first = true; first || at < lines.length; first = false) {
            const over = first ? h : 0, room = FOOT - over - AIR, fits = Math.max(1, Math.floor(room / (size * LEAD)));
            const here = lines.slice(at, at + fits);
            sheets.push({ ...(first && picture && { picture: { file: picture.picture!, h } }), size, lines: here, top: over + AIR + (first && picture ? Math.max(0, room - here.length * size * LEAD) / 3 : 0) });
            at += fits;
        }
        return sheets;
    });
};

export const makeBookPdf = async (story: PublicStory, file: GetFile, link?: string): Promise<Blob> => {
    const { jsPDF } = await import('jspdf');
    const { blocks, realPeople } = story.prose!, note = realPeople ? fictionNote(story.language) : '';
    await lettersReady(story, note);
    const doc = new jsPDF({ unit: 'pt', format: [W, H] });
    doc.setProperties({ title: story.title || 'Story', creator: 'Story.Menu' });
    const add = async (canvas: HTMLCanvasElement) => doc.addImage(new Uint8Array(await (await toJpeg(canvas)).arrayBuffer()), 'JPEG', 0, 0, W, H);
    const [cover, ctx] = canvasOf(W, H, story.front ? NIGHT : '#FFFFFF', PIXELS);
    // The cover was drawn for a narrower page, so it keeps its sky and loses some of its foot
    ctx.save();
    ctx.scale(W / 432, W / 432);
    await paintCover(ctx, story, file, 432, H * 432 / W, true);
    ctx.restore();
    await add(cover);

    const rtl = /^(ar|he)/.test(story.language);
    const font = (size: number) => `400 ${size}px ${BOOK_FONT}`;
    const sheets = layOutBook(pagesOf(blocks), (text, size) => { ctx.font = font(size); return ctx.measureText(text).width; });
    for (const [n, sheet] of sheets.entries()) {
        const [canvas, pen] = canvasOf(W, H, '#FFFFFF', PIXELS);
        if (sheet.picture) await drawInto(pen, await file(sheet.picture.file), 0, 0, W, sheet.picture.h, 0.35, story.satire && 'foot');
        if (rtl) pen.direction = 'rtl';
        pen.textBaseline = 'middle';
        pen.textAlign = rtl ? 'right' : 'left';
        pen.font = font(sheet.size);
        pen.fillStyle = INK;
        sheet.lines.forEach((line, i) => pen.fillText(line, rtl ? W - SIDE : SIDE, sheet.top + (i + 0.5) * sheet.size * LEAD));
        pen.font = font(9);
        pen.fillStyle = '#4C566E';
        pen.textAlign = 'center';
        pen.fillText(n === sheets.length - 1 && note ? note : String(n + 1), W / 2, H - 24, W - SIDE);
        doc.addPage();
        await add(canvas);
    }
    await addLastPage(doc, W, H, { title: story.title, credit: story.credit, satire: story.satire, language: story.language, font: size => titleFontOf(story.prose!.titleStyle, size), link, ...(story.front && { picture: await file(story.front.picture) }) });
    return doc.output('blob');
};
