/** Makes a short story into a PDF the size of a paperback. Words are drawn with the browser's own text, so every language comes out right. */
import { wrap } from './lettering';
import { addLastPage } from './lastPage';
import { canvasOf, drawInto, INK, lettersReady, NIGHT, paintCover, titleFontOf } from './paint';
import { BOOK_FONT, fictionNote, TITLE_FONTS } from './titleFonts';
import type { PublicBlock, PublicStory } from './types';

const [PAGE_W, PAGE_H] = [432, 648]; // 6 by 9 inches, in points
const [SIDE, TOP, BOTTOM] = [54, 54, 62];
const PIXELS = 3; // dots per point, 216 dpi
const [WIDTH, FOOT] = [PAGE_W - SIDE * 2, PAGE_H - BOTTOM];

interface Look { size: number; lead: number }
const BODY: Look = { size: 11, lead: 16.5 }, FIRST: Look = { size: 14, lead: 20 }, LINE: Look = { size: 25, lead: 29 }, NOTE: Look = { size: 9, lead: 13 };
const INDENT = 15, PAUSE = 24;

export type Style = 'body' | 'first' | 'line' | 'note';
export type Item = { kind: 'words'; style: Style; text: string; y: number; indent: number } | { kind: 'picture'; file: string; x: number; y: number; w: number; h: number };
export const LOOKS: Record<Style, Look> = { body: BODY, first: FIRST, line: LINE, note: NOTE };

/** Where every line and picture goes, page by page */
export const layOutProse = (blocks: PublicBlock[], measure: (text: string, style: Style) => number, note = ''): Item[][] => {
    const pages: Item[][] = [[]];
    let y = TOP, indent = false;
    /** Pictures that didn't fit go to the top of the next page, and the words close up behind them */
    const waiting: PublicBlock[] = [];
    const sizeOf = (b: PublicBlock) => b.beside ? { w: 210, h: 280 } : { w: WIDTH, h: WIDTH * 2 / 3 };
    const place = (b: PublicBlock) => {
        const { w, h } = sizeOf(b), top = y > TOP ? y + 12 : y;
        if (top + h > FOOT) return false;
        pages[pages.length - 1].push({ kind: 'picture', file: b.picture!, x: (PAGE_W - w) / 2, y: top, w, h });
        y = top + h + 14;
        return true;
    };
    const turn = () => {
        pages.push([]);
        y = TOP;
        while (waiting.length && place(waiting[0])) waiting.shift();
    };
    const write = (text: string, style: Style, first: boolean) => {
        const { lead } = LOOKS[style], by = first ? INDENT : 0;
        const clean = text.replace(/\s+/g, ' ').trim();
        // Only the first line starts further in. It is the only one the paragraph begins with.
        const lines = wrap(s => measure(s, style) + (by && clean.startsWith(s) ? by : 0), clean, style === 'line' ? WIDTH * 0.92 : WIDTH);
        // No page ends with the first line of a paragraph
        if (y > TOP && y + lead * Math.min(lines.length, style === 'line' ? lines.length : 2) > FOOT) turn();
        lines.forEach((line, i) => {
            if (y + lead > FOOT) turn();
            pages[pages.length - 1].push({ kind: 'words', style, text: line, y, indent: i ? 0 : by });
            y += lead;
        });
    };
    blocks.forEach((b, i) => {
        if (b.kind === 'picture') {
            if (waiting.length || !place(b)) waiting.push(b);
            indent = false;
        } else if (b.kind === 'gap') {
            if (y > TOP) y += PAUSE;
            indent = false;
        } else if (b.kind === 'line') {
            if (y > TOP) y += 12;
            write(b.text, 'line', false);
            y += 16;
            indent = false;
        } else {
            write(b.text, i ? 'body' : 'first', indent);
            if (!i) y += 6;
            indent = i > 0;
        }
    });
    while (waiting.length) turn();
    if (note) { y += PAUSE; write(note, 'note', false); }
    return pages;
};

export const makeProsePdf = async (story: PublicStory, file: (id: string) => Promise<Blob>, link?: string): Promise<Blob> => {
    const { jsPDF } = await import('jspdf');
    const { blocks, titleStyle, realPeople } = story.prose!;
    const fonts: Record<Style, string> = {
        body: `400 ${BODY.size}px ${BOOK_FONT}`, first: `400 ${FIRST.size}px ${BOOK_FONT}`, note: `400 ${NOTE.size}px ${BOOK_FONT}`,
        line: titleFontOf(titleStyle, LINE.size),
    };
    await lettersReady(story);

    const doc = new jsPDF({ unit: 'pt', format: [PAGE_W, PAGE_H] });
    doc.setProperties({ title: story.title || 'Story', creator: 'Story.Menu' });
    const add = (canvas: HTMLCanvasElement) => { doc.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, PAGE_W, PAGE_H); };

    const [cover, ctx] = canvasOf(PAGE_W, PAGE_H, story.front ? NIGHT : '#FFFFFF', PIXELS);
    await paintCover(ctx, story, file, PAGE_W, PAGE_H);
    add(cover);

    const rtl = /^(ar|he)/.test(story.language);
    const pages = layOutProse(blocks, (text, style) => { ctx.font = fonts[style]; return ctx.measureText(text).width; }, realPeople ? fictionNote(story.language) : '');
    for (const [n, items] of pages.entries()) {
        const [canvas, pen] = canvasOf(PAGE_W, PAGE_H, '#FFFFFF', PIXELS);
        pen.textBaseline = 'middle';
        if (rtl) pen.direction = 'rtl';
        for (const item of items) {
            if (item.kind === 'picture') { await drawInto(pen, await file(item.file), item.x, item.y, item.w, item.h, 0.35, story.satire && 'foot'); continue; }
            const centered = item.style === 'line' && !TITLE_FONTS[titleStyle]?.atEdge;
            pen.font = fonts[item.style];
            pen.fillStyle = item.style === 'note' ? '#4C566E' : INK;
            pen.textAlign = centered ? 'center' : rtl ? 'right' : 'left';
            pen.fillText(item.text, centered ? PAGE_W / 2 : rtl ? PAGE_W - SIDE - item.indent : SIDE + item.indent, item.y + LOOKS[item.style].lead / 2);
        }
        pen.font = fonts.note;
        pen.fillStyle = '#4C566E';
        pen.textAlign = 'center';
        pen.fillText(String(n + 1), PAGE_W / 2, PAGE_H - 34);
        doc.addPage();
        add(canvas);
    }
    await addLastPage(doc, PAGE_W, PAGE_H, { title: story.title, credit: story.credit, satire: story.satire, language: story.language, font: size => titleFontOf(titleStyle, size), link, ...(story.front && { picture: await file(story.front.picture) }) });
    return doc.output('blob');
};
