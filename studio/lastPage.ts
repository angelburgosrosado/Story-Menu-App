/** The last page of every PDF. With a reading link it has a button and a code to scan, so whoever gets the file can open the story and pass it on. */
import type { jsPDF } from 'jspdf';
import qrcode from 'qrcode-generator';
import type { PublicCredit } from './types';
import { canvasOf, drawInto, fitWords, INK, NIGHT } from './paint';

/** In the language of the story, like the rest of the file */
const READ_AND_SHARE: Record<string, string> = {
    en: 'Read and share this story', es: 'Lee y comparte esta historia', fr: 'Lire et partager cette histoire', de: 'Diese Geschichte lesen und teilen',
    it: 'Leggi e condividi questa storia', pt: 'Leia e compartilhe esta história', nl: 'Lees en deel dit verhaal', pl: 'Przeczytaj i udostępnij tę historię',
    uk: 'Читайте та діліться цією історією', tr: 'Bu hikâyeyi oku ve paylaş', ar: 'اقرأ هذه القصة وشاركها', he: 'לקרוא ולשתף את הסיפור',
    hi: 'यह कहानी पढ़ें और साझा करें', ja: 'この物語を読む・シェアする', ko: '이 이야기 읽고 공유하기', zh: '阅读并分享这个故事',
};
export const readAndShare = (language: string): string => READ_AND_SHARE[language.slice(0, 2)] || READ_AND_SHARE.en;

/** The dark squares of the code, row by row */
export const codeFor = (text: string): boolean[][] => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const all = [...Array(code.getModuleCount()).keys()];
    return all.map(row => all.map(col => code.isDark(row, col)));
};

const PLAIN = '"Archivo Variable", "Archivo", "Helvetica Neue", Arial, sans-serif';

export interface LastPage { title: string; language: string; credit?: PublicCredit; /** The typeface of the title */ font: (size: number) => string; /** The cover, when there is one */ picture?: Blob; /** The cover needs its satire label */ satire?: true; /** The reading link, when the maker wants it in the file */ link?: string; /** Tells readers that it is fiction, when a real person is in it */ note?: string }

/** Puts the profiles side by side, on as many lines as they need */
const lineUp = (ctx: CanvasRenderingContext2D, profiles: PublicCredit['profiles'], size: number, width: number) => {
    const wideOf = (text: string, weight: number) => { ctx.font = `${weight} ${size}px ${PLAIN}`; return ctx.measureText(text).width; };
    const rows: { wide: number; items: (PublicCredit['profiles'][number] & { x: number; gap: number; wide: number })[] }[] = [];
    for (const p of profiles) {
        const gap = wideOf(p.site, 400) + size * 0.4, wide = gap + wideOf(p.label, 600);
        let row = rows[rows.length - 1];
        if (!row || row.wide + size * 1.6 + wide > width) rows.push(row = { wide: 0, items: [] });
        const x = row.items.length ? row.wide + size * 1.6 : 0;
        row.items.push({ ...p, x, gap, wide });
        row.wide = x + wide;
    }
    return rows;
};

export const addLastPage = async (doc: jsPDF, w: number, h: number, { title, language, credit, font, picture, satire, link, note }: LastPage) => {
    const says = readAndShare(language), home = window.location.origin;
    await document.fonts?.load(`600 14px ${PLAIN}`, `${says}Made with Story.Menu${credit?.name ?? ''}`).catch(() => []);
    const [canvas, ctx] = canvasOf(w, h, NIGHT, 2.5);
    const side = w * 0.1, width = w - side * 2, top = h * (credit ? 0.42 : 0.5), rtl = /^(ar|he)/.test(language);
    if (picture) {
        await drawInto(ctx, picture, 0, 0, w, top, 0.6, satire && 'top');
        const shade = ctx.createLinearGradient(0, top * 0.45, 0, top);
        shade.addColorStop(0, `${NIGHT}00`); shade.addColorStop(1, NIGHT);
        ctx.fillStyle = shade;
        ctx.fillRect(0, top * 0.45, w, top * 0.55 + 1);
    }
    if (rtl) ctx.direction = 'rtl';
    ctx.textAlign = rtl ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    const from = rtl ? w - side : side;

    // The title stands on what is under it, over the foot of the picture
    const foot = link ? h * 0.6 : h * 0.8, areas: [number, number, number, number, string][] = [];
    const small = Math.max(11, w * 0.029), row = small * 1.9;
    const rows = credit ? lineUp(ctx, credit.profiles, small, width) : [];
    const under = foot - (credit ? (credit.name ? w * 0.065 : 0) + rows.length * row + h * 0.008 : 0);
    ctx.fillStyle = '#FFFFFF';
    const { size, lines } = fitWords(ctx, title, font, width, h * (credit ? 0.12 : 0.17), w * 0.09, 1.08, 14);
    lines.forEach((line, i) => ctx.fillText(line, from, under - (lines.length - i - 0.5) * size * 1.08));

    // Who made it, in names and links only, so it reads the same in every language
    let at = under + h * 0.008;
    if (credit?.name) {
        const { size: s, lines: [name] } = fitWords(ctx, credit.name, n => `700 ${n}px ${PLAIN}`, width, w * 0.05, w * 0.038, 1.15, 8);
        ctx.font = `700 ${s}px ${PLAIN}`;
        ctx.fillText(name, from, at + w * 0.0325);
        at += w * 0.065;
    }
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    for (const line of rows) {
        for (const { site, label, url, x, gap, wide } of line.items) {
            const left = (rtl ? w - side - line.wide : side) + x;
            ctx.font = `400 ${small}px ${PLAIN}`;
            ctx.fillStyle = '#C3CCDD';
            ctx.fillText(site, left, at + row / 2);
            ctx.font = `600 ${small}px ${PLAIN}`;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(label, left + gap, at + row / 2);
            areas.push([left, at, wide, row, url]);
        }
        at += row;
    }

    if (link) {
        const code = codeFor(link), box = Math.min(w * 0.3, h * 0.22), y = foot + h * 0.045;
        const left = rtl ? w - side - box : side;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(left, y, box, box);
        // Scanners need four empty squares around the code
        const dot = box / (code.length + 8);
        ctx.fillStyle = INK;
        code.forEach((row, r) => row.forEach((dark, c) => { if (dark) ctx.fillRect(left + (c + 4) * dot, y + (r + 4) * dot, dot + 0.05, dot + 0.05); }));
        areas.push([left, y, box, box, link]);

        const gap = w * 0.05, room = width - box - gap, x = rtl ? side : side + box + gap, tall = Math.max(44, h * 0.075), middle = y + box / 2;
        ctx.fillStyle = '#FFD21F';
        ctx.beginPath();
        ctx.roundRect(x, middle - tall / 2, room, tall, 8);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.textAlign = 'center';
        const words = fitWords(ctx, says, s => `700 ${s}px ${PLAIN}`, room - 24, w * 0.036 * 1.2, w * 0.036, 1.15, 10);
        words.lines.forEach((line, i) => ctx.fillText(line, x + room / 2, middle + (i - (words.lines.length - 1) / 2) * words.size * 1.15));
        areas.push([x, middle - tall / 2, room, tall, link]);
    }
    if (note) {
        ctx.direction = rtl ? 'rtl' : 'ltr';
        ctx.textAlign = rtl ? 'right' : 'left';
        ctx.fillStyle = '#FFFFFF';
        const fits = fitWords(ctx, note, s => `400 ${s}px ${PLAIN}`, width, h * 0.045, w * 0.0195, 1.35, 8);
        fits.lines.forEach((line, i) => ctx.fillText(line, from, h * 0.904 - (fits.lines.length - i - 0.5) * fits.size * 1.35));
    }
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#C3CCDD';
    ctx.font = `600 ${w * 0.026}px ${PLAIN}`;
    const made = 'Made with Story.Menu', base = h * 0.925;
    ctx.fillText(made, side, base);
    areas.push([side, base - 12, ctx.measureText(made).width, 24, home]);

    doc.setProperties({ title, ...(credit?.name && { author: credit.name }), creator: 'Story.Menu' });
    doc.addPage();
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h);
    for (const [x, y, aw, ah, url] of areas) doc.link(x, y, aw, ah, { url });
};
