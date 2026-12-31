/** Makes a short story into a PDF the size of a paperback. Words are drawn with the browser's own text, so every language comes out right. */
import { wrap } from './lettering';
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

const canvasOf = (w: number, h: number, paper: string): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * PIXELS);
    canvas.height = Math.round(h * PIXELS);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PIXELS, PIXELS);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    return [canvas, ctx];
};
const drawInto = async (ctx: CanvasRenderingContext2D, picture: Blob, x: number, y: number, w: number, h: number, focus = 0.5) => {
    const img = await createImageBitmap(picture);
    const scale = Math.max(w / img.width, h / img.height), [iw, ih] = [img.width * scale, img.height * scale];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) * focus, iw, ih);
    ctx.restore();
    img.close();
};

export const makeProsePdf = async (story: PublicStory, file: (id: string) => Promise<Blob>): Promise<Blob> => {
    const { jsPDF } = await import('jspdf');
    const { blocks, titleStyle, realPeople } = story.prose!;
    const title = TITLE_FONTS[titleStyle] || TITLE_FONTS.elegant;
    const fonts: Record<Style, string> = {
        body: `400 ${BODY.size}px ${BOOK_FONT}`, first: `400 ${FIRST.size}px ${BOOK_FONT}`, note: `400 ${NOTE.size}px ${BOOK_FONT}`,
        line: `${title.weight} ${LINE.size * title.size}px ${title.family}`,
    };
    const heading = (size: number) => `${title.weight} ${size * title.size}px ${title.family}`;
    // Only the letters that are used have to be there
    const letters = [...new Set(`${story.title}${story.front?.line || ''}${blocks.map(b => b.text).join('')}0123456789`)].join('');
    await Promise.all([fonts.body, fonts.line].map(font => document.fonts?.load(font, letters).catch(() => [])));

    const doc = new jsPDF({ unit: 'pt', format: [PAGE_W, PAGE_H] });
    doc.setProperties({ title: story.title || 'Story', creator: 'Story.Menu' });
    const add = (canvas: HTMLCanvasElement) => { doc.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, PAGE_W, PAGE_H); };

    const [cover, ctx] = canvasOf(PAGE_W, PAGE_H, story.front ? '#101B33' : '#FFFFFF');
    if (story.front) {
        await drawInto(ctx, await file(story.front.picture), 0, 0, PAGE_W, PAGE_H, 1);
        const shade = ctx.createLinearGradient(0, 0, 0, PAGE_H * 0.42);
        shade.addColorStop(0, '#0C1730E6'); shade.addColorStop(0.6, '#0C173099'); shade.addColorStop(1, '#0C173000');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, PAGE_W, PAGE_H * 0.42);
    }
    ctx.fillStyle = story.front ? '#FFFFFF' : '#161A2B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const wide = (s: string) => ctx.measureText(s).width;
    let size = 60, lines: string[] = [];
    for (; size > 18; size *= 0.94) {
        ctx.font = heading(size);
        lines = wrap(wide, story.title, PAGE_W - 60);
        // A word is never broken to keep the letters large
        if (lines.length * size <= PAGE_H * 0.24 && Math.max(0, ...story.title.split(/\s+/).map(wide)) <= PAGE_W - 60) break;
    }
    let y = story.front ? 38 : PAGE_H * 0.3;
    for (const line of lines) { ctx.fillText(line, PAGE_W / 2, y); y += size * 1.04; }
    if (story.front?.line) {
        ctx.font = `400 13px ${BOOK_FONT}`;
        y += 8;
        for (const line of wrap(wide, story.front.line, PAGE_W - 90)) { ctx.fillText(line, PAGE_W / 2, y); y += 18; }
    }
    add(cover);

    const rtl = /^(ar|he)/.test(story.language);
    const pages = layOutProse(blocks, (text, style) => { ctx.font = fonts[style]; return ctx.measureText(text).width; }, realPeople ? fictionNote(story.language) : '');
    for (const [n, items] of pages.entries()) {
        const [canvas, pen] = canvasOf(PAGE_W, PAGE_H, '#FFFFFF');
        pen.textBaseline = 'middle';
        if (rtl) pen.direction = 'rtl';
        for (const item of items) {
            if (item.kind === 'picture') { await drawInto(pen, await file(item.file), item.x, item.y, item.w, item.h, 0.35); continue; }
            const centered = item.style === 'line';
            pen.font = fonts[item.style];
            pen.fillStyle = item.style === 'note' ? '#4C566E' : '#161A2B';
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
    return doc.output('blob');
};
