/** Drawing the pages of a short story: its cover, its pictures and its letters. For the PDF, the e-book and the cards to post. */
import { wrap } from './lettering';
import { LABEL, LABEL_EDGE, LABEL_SHAPE, LABEL_WIDTH } from '../satireMark';
import { BOOK_FONT, TITLE_FONTS } from './titleFonts';
import type { PublicStory, TitleStyle } from './types';

export type GetFile = (id: string) => Promise<Blob>;
export const INK = '#161A2B', NIGHT = '#101B33';

export const titleFontOf = (style: TitleStyle, size: number): string => {
    const font = TITLE_FONTS[style] || TITLE_FONTS.elegant;
    return `${font.weight} ${size * font.size}px ${font.family}`;
};

/** Waits for the typefaces. Only the letters that are used have to be there. */
export const lettersReady = async ({ title, front, prose }: PublicStory, more = ''): Promise<void> => {
    const letters = [...new Set(`${title}${front?.line || ''}${prose!.blocks.map(b => b.text).join('')}${more}0123456789`)].join('');
    await Promise.all([`400 11px ${BOOK_FONT}`, titleFontOf(prose!.titleStyle, 25)].map(font => document.fonts?.load(font, letters).catch(() => [])));
};

export const canvasOf = (w: number, h: number, paper: string, pixels: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * pixels);
    canvas.height = Math.round(h * pixels);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(pixels, pixels);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    return [canvas, ctx];
};

export const toJpeg = (canvas: HTMLCanvasElement): Promise<Blob> =>
    new Promise((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(new Error('This browser could not make the picture. Please try again.')), 'image/jpeg', 0.9));

/** Where a satire picture needs its label again. 'foot' is where the picture has it, 'top' is for boxes with words over their foot. */
export type Mark = 'foot' | 'top' | '' | undefined;
/** Where the label goes in a box, or null when the picture still shows its own. `cut` is how much of the picture's foot the box leaves out. */
export const labelBox = (mark: Mark, w: number, h: number, cut: number) => {
    const edge = w * LABEL_EDGE, wide = w * LABEL_WIDTH, high = wide * LABEL_SHAPE;
    if (!mark || (mark === 'foot' && cut <= edge / 2)) return null;
    return { x: (w - wide) / 2, y: mark === 'top' ? edge : h - high - edge, w: wide, h: high };
};

/** Fills the box with the picture and cuts off what doesn't fit. `focus` is the height that stays in view: 0 the top, 1 the foot. */
export const drawInto = async (ctx: CanvasRenderingContext2D, picture: Blob, x: number, y: number, w: number, h: number, focus = 0.5, mark?: Mark) => {
    const img = await createImageBitmap(picture);
    const scale = Math.max(w / img.width, h / img.height), [iw, ih] = [img.width * scale, img.height * scale];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) * focus, iw, ih);
    ctx.restore();
    img.close();
    const at = labelBox(mark, w, h, (ih - h) * (1 - focus));
    if (!at) return;
    const label = await createImageBitmap(new Blob([Uint8Array.from(atob(LABEL), c => c.charCodeAt(0))], { type: 'image/png' }));
    ctx.drawImage(label, x + at.x, y + at.y, at.w, at.h);
    label.close();
};

/** The largest letters that fit the box. A word is never broken to keep them large. Leaves the font set. */
export const fitWords = (ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, width: number, height: number, largest: number, lead: number, smallest = 12): { size: number; lines: string[] } => {
    const wide = (s: string) => ctx.measureText(s).width;
    for (let size = largest; ; size *= 0.94) {
        ctx.font = font(size);
        const lines = wrap(wide, text, width);
        if (size <= smallest || (lines.length * size * lead <= height && Math.max(0, ...text.split(/\s+/).map(wide)) <= width)) return { size, lines };
    }
};

/** `short` is for a shape lower than a book. It keeps the sky the title stands in, and leaves out the line under it. */
export const paintCover = async (ctx: CanvasRenderingContext2D, story: PublicStory, file: GetFile, w: number, h: number, short = false) => {
    const { front, title } = story;
    if (front) {
        await drawInto(ctx, await file(front.picture), 0, 0, w, h, short ? 0 : 1, story.satire && 'foot');
        const shade = ctx.createLinearGradient(0, 0, 0, h * 0.42);
        shade.addColorStop(0, '#0C1730E6'); shade.addColorStop(0.6, '#0C173099'); shade.addColorStop(1, '#0C173000');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, w, h * 0.42);
    }
    ctx.fillStyle = front ? '#FFFFFF' : INK;
    const rtl = /^(ar|he)/.test(story.language), edge = TITLE_FONTS[story.prose!.titleStyle]?.atEdge === true;
    if (rtl) ctx.direction = 'rtl';
    ctx.textAlign = !edge ? 'center' : rtl ? 'right' : 'left';
    const x = !edge ? w / 2 : rtl ? w - 30 : 30;
    ctx.textBaseline = 'top';
    const { size, lines } = fitWords(ctx, title, s => titleFontOf(story.prose!.titleStyle, s), w - 60, h * 0.24, 60, 1, 18);
    let y = front ? 38 : h * 0.3;
    for (const line of lines) { ctx.fillText(line, x, y); y += size * (edge ? 0.94 : 1.04); }
    if (!short && front?.line) {
        ctx.font = `400 13px ${BOOK_FONT}`;
        y += 8;
        for (const line of wrap(s => ctx.measureText(s).width, front.line, w - 90)) { ctx.fillText(line, x, y); y += 18; }
    }
};
