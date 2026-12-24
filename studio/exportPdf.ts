/** Makes the comic into a PDF. Words are drawn with the browser's own text, so every language comes out right. */
import type { Words } from './ComicPage';
import { coverTitleSize, pageRows, PATHS, sectionsOf } from './story';
import type { Path, ReaderChoice } from './types';

const [PAGE_W, PAGE_H, MARGIN, GAP] = [612, 792, 36, 10]; // US Letter, in points
const PIXELS = 2.6; // picture dots per point, about 190 dpi
const FONT = '"Comic Neue", "Comic Sans MS", sans-serif';

export const wrap = (measure: (s: string) => number, text: string, width: number): string[] => {
    const lines: string[] = [];
    let line = '';
    // Languages written without spaces can break anywhere
    for (const part of text.trim().match(/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]|\s+|[^\s\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]+/g) || []) {
        if (line && measure((line + part).trimEnd()) > width) { lines.push(line.trimEnd()); line = part.trimStart(); } else line += part;
    }
    if (line.trim()) lines.push(line.trimEnd());
    return lines;
};

const drawPanel = async (picture: Blob, words: Words, w: number, h: number): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * PIXELS);
    canvas.height = Math.round(h * PIXELS);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PIXELS, PIXELS);
    const img = await createImageBitmap(picture);
    const scale = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * scale) / 2, (h - img.height * scale) / 2, img.width * scale, img.height * scale);
    img.close();

    const size = Math.max(9, Math.min(13, w * 0.034)), lead = size * 1.22;
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    const measure = (s: string) => ctx.measureText(s).width;
    let y = 0;
    const write = (lines: string[], cx: number, top: number) => {
        ctx.fillStyle = '#161A2B';
        ctx.textAlign = 'center';
        lines.forEach((l, i) => ctx.fillText(l, cx, top + lead * (i + 0.5)));
    };
    ctx.strokeStyle = '#161A2B';
    if (words.caption.trim()) {
        const lines = wrap(measure, words.caption, w * 0.72 - 14);
        const bw = Math.max(...lines.map(measure)) + 14, bh = lines.length * lead + 7;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, bw, bh);
        ctx.strokeRect(-2, -2, bw + 2, bh + 2);
        write(lines, bw / 2, 3.5);
        y = bh;
    }
    for (const { side, text } of words.dialogue.filter(d => d.text.trim())) {
        const lines = wrap(measure, text, w * 0.6 - 22);
        const bw = Math.max(...lines.map(measure)) + 22, bh = lines.length * lead + 10;
        const x = side === 'left' ? w * 0.03 : side === 'right' ? w * 0.97 - bw : (w - bw) / 2;
        const top = y + 7, tail = x + bw * (side === 'right' ? 0.66 : 0.3);
        ctx.beginPath();
        ctx.roundRect(x, top, bw, bh, Math.min(14, bh / 2));
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tail - 5, top + bh - 1);
        ctx.lineTo(tail, top + bh + 8);
        ctx.lineTo(tail + 6, top + bh - 1);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tail - 5, top + bh);
        ctx.lineTo(tail, top + bh + 8);
        ctx.lineTo(tail + 6, top + bh);
        ctx.stroke();
        write(lines, x + bw / 2, top + 5);
        y = top + bh + 8;
    }
    return canvas;
};

/** A cover fills the whole sheet. The title sits at the top of the front, the words near the bottom. */
const drawCover = async (picture: Blob, title: string, line: string, back: boolean): Promise<HTMLCanvasElement> => {
    const canvas = await drawPanel(picture, { caption: '', dialogue: [] }, PAGE_W, PAGE_H);
    const ctx = canvas.getContext('2d')!;
    const measure = (s: string) => ctx.measureText(s).width;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    if (title.trim() && !back) {
        let size = coverTitleSize(title) * PAGE_W, lines: string[] = [];
        for (; size > 14; size *= 0.94) {
            ctx.font = `800 ${size}px "Anybody Variable", "Arial Black", sans-serif`;
            lines = wrap(measure, title, PAGE_W * 0.9);
            if (Math.max(...lines.map(measure)) <= PAGE_W * 0.92 && lines.length * size <= PAGE_H * 0.36) break;
        }
        ctx.strokeStyle = '#161A2B';
        ctx.lineWidth = size * 0.2;
        ctx.fillStyle = '#FFD21F';
        const at = (i: number) => PAGE_H * 0.045 + size * (i * 1.02 + 0.5);
        lines.forEach((l, i) => ctx.strokeText(l, PAGE_W / 2, at(i)));
        lines.forEach((l, i) => ctx.fillText(l, PAGE_W / 2, at(i)));
    }
    if (line.trim()) {
        const size = 19, lead = size * 1.3, pad = 16;
        ctx.font = `700 ${size}px ${FONT}`;
        const lines = wrap(measure, line, PAGE_W * 0.76 - pad * 2);
        const w = Math.max(...lines.map(measure)) + pad * 2, h = lines.length * lead + pad * 1.4;
        const [x, y] = [(PAGE_W - w) / 2, PAGE_H * 0.95 - h];
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#161A2B';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = '#161A2B';
        lines.forEach((l, i) => ctx.fillText(l, PAGE_W / 2, y + pad * 0.7 + lead * (i + 0.5)));
    }
    return canvas;
};

/** What stands on paper where a screen has buttons, in the language of the comic: how to go on, and the end */
const PRINTED: Record<string, [string, string]> = {
    en: ['Go to page {n}', 'The end'], es: ['Ve a la página {n}', 'Fin'], fr: ['Va à la page {n}', 'Fin'], de: ['Weiter auf Seite {n}', 'Ende'], it: ['Vai a pagina {n}', 'Fine'], pt: ['Vá para a página {n}', 'Fim'],
    nl: ['Ga naar pagina {n}', 'Einde'], pl: ['Przejdź na stronę {n}', 'Koniec'], uk: ['Перейди на сторінку {n}', 'Кінець'], tr: ['{n}. sayfaya git', 'Son'], ar: ['انتقل إلى الصفحة {n}', 'النهاية'], he: ['עברו לעמוד {n}', 'סוף'],
    hi: ['पृष्ठ {n} पर जाएँ', 'समाप्त'], ja: ['{n}ページへ', 'おわり'], ko: ['{n}쪽으로', '끝'], zh: ['翻到第{n}页', '完'],
};

interface Placed<T> { page: number; y: number; h: number; row: ReturnType<typeof pageRows<T & { shot: string }>>[number] }
/** Where each row goes. Pages count from 0. */
export const layOut = <T extends { shot: string }>(panels: T[], page: number, y: number): { rows: Placed<T>[]; page: number; y: number } => {
    const width = PAGE_W - MARGIN * 2, rows: Placed<T>[] = [];
    for (const row of pageRows(panels)) {
        const w = (width - GAP * (row.panels.length - 1)) / row.panels.length;
        const h = row.ratio === '16:9' ? w * 9 / 16 : w * 3 / 4;
        if (y + h > PAGE_H - MARGIN) { page++; y = MARGIN; }
        rows.push({ page, y, h, row });
        y += h + GAP;
    }
    return { rows, page, y };
};

const strip = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * PIXELS);
    canvas.height = Math.round(height * PIXELS);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PIXELS, PIXELS);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = '#161A2B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    draw(ctx);
    return canvas;
};

/** The question, with the page each answer leads to */
const drawChoice = (choice: ReaderChoice, go: string, pages: Record<Path, number>, width: number): { canvas: HTMLCanvasElement; height: number; boxes: Record<Path, { x: number; y: number; w: number; h: number }> } => {
    const half = (width - 48) / 2, ask = `700 21px ${FONT}`, say = `700 15px ${FONT}`;
    const probe = document.createElement('canvas').getContext('2d')!;
    const measure = (s: string) => probe.measureText(s).width;
    probe.font = ask;
    const question = wrap(measure, choice.question, width - 48);
    probe.font = say;
    const answers = { a: wrap(measure, choice.options.a, half - 24), b: wrap(measure, choice.options.b, half - 24) };
    const top = 16 + question.length * 27 + 10, h = Math.max(answers.a.length, answers.b.length) * 19 + 44, height = top + h + 16;
    const boxes = { a: { x: 16, y: top, w: half, h }, b: { x: 32 + half, y: top, w: half, h } };
    const canvas = strip(width, height, ctx => {
        ctx.fillStyle = '#FFD21F';
        ctx.fillRect(0, 0, width, height);
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, width - 2, height - 2);
        ctx.fillStyle = '#161A2B';
        ctx.font = ask;
        question.forEach((l, i) => ctx.fillText(l, width / 2, 16 + 27 * (i + 0.5)));
        for (const path of PATHS) {
            const box = boxes[path], middle = box.x + box.w / 2;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(box.x, box.y, box.w, box.h);
            ctx.strokeRect(box.x, box.y, box.w, box.h);
            ctx.fillStyle = '#161A2B';
            ctx.font = say;
            answers[path].forEach((l, i) => ctx.fillText(l, middle, box.y + 12 + 19 * (i + 0.5)));
            ctx.font = `700 13px ${FONT}`;
            ctx.fillText(go.replace('{n}', String(pages[path])), middle, box.y + box.h - 16, box.w - 16);
        }
    });
    return { canvas, height, boxes };
};

interface CoverSheet { picture: Blob; line: string }
export const makePdf = async (title: string, panels: { path?: Path; shot: string; picture: Blob; words: Words }[], front?: CoverSheet, back?: CoverSheet, choice?: (ReaderChoice & { language: string }) | null): Promise<Blob> => {
    const { jsPDF } = await import('jspdf');
    await document.fonts?.load(`700 12px "Comic Neue"`).catch(() => []);
    if (front) await document.fonts?.load(`800 12px "Anybody Variable"`, title).catch(() => []);
    const doc = new jsPDF({ unit: 'pt', format: [PAGE_W, PAGE_H] });
    doc.setProperties({ title: title || 'Comic', creator: 'Story.Menu' });
    const width = PAGE_W - MARGIN * 2;
    let y = MARGIN;
    if (front) {
        doc.addImage(await drawCover(front.picture, title, front.line, false), 'JPEG', 0, 0, PAGE_W, PAGE_H);
        doc.addPage();
    } else if (title.trim()) {
        const canvas = document.createElement('canvas');
        canvas.width = width * PIXELS;
        canvas.height = 44 * PIXELS;
        const ctx = canvas.getContext('2d')!;
        ctx.scale(PIXELS, PIXELS);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, 44);
        ctx.fillStyle = '#161A2B';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 26px ${FONT}`;
        ctx.fillText(title, width / 2, 20, width);
        doc.addImage(canvas, 'JPEG', MARGIN, y, width, 44);
        y += 50;
    }
    const skip = front ? 1 : 0; // the cover is not a numbered page
    const show = (page: number) => { while (doc.getNumberOfPages() < page + 1 + skip) doc.addPage(); doc.setPage(page + 1 + skip); };
    const place = async (rows: Placed<typeof panels[number]>[]) => {
        for (const { page, y, h, row } of rows) {
            show(page);
            const w = (width - GAP * (row.panels.length - 1)) / row.panels.length;
            for (const [i, { panel }] of row.panels.entries()) {
                const x = MARGIN + i * (w + GAP);
                doc.addImage(await drawPanel(panel.picture, panel.words, w, h), 'JPEG', x, y, w, h);
                doc.setLineWidth(2).setDrawColor('#161A2B').rect(x, y, w, h);
            }
        }
    };
    if (!choice) await place(layOut(panels, 0, y).rows);
    else {
        // On paper the reader turns to a page, so the pages are numbered and each ending starts on its own
        const [go, end] = PRINTED[choice.language.slice(0, 2)] || PRINTED.en;
        const [opening, first, second] = [undefined, ...PATHS].map(path => sectionsOf(panels).find(s => s.path === path)?.panels || []);
        const start = layOut(opening, 0, y);
        const measured = drawChoice(choice, go, { a: 88, b: 88 }, width);
        const asked = start.y + measured.height > PAGE_H - MARGIN ? { page: start.page + 1, y: (PAGE_H - measured.height) / 2 } : { page: start.page, y: start.y };
        const a = layOut(first, asked.page + 1, MARGIN), b = layOut(second, a.page + 1, MARGIN);
        const pages = { a: asked.page + 2, b: a.page + 2 };
        await place([...start.rows, ...a.rows, ...b.rows]);
        show(asked.page);
        const { canvas, height, boxes } = drawChoice(choice, go, pages, width);
        doc.addImage(canvas, 'JPEG', MARGIN, asked.y, width, height);
        for (const path of PATHS) doc.link(MARGIN + boxes[path].x, asked.y + boxes[path].y, boxes[path].w, boxes[path].h, { pageNumber: pages[path] + skip });
        for (let page = 0; page <= b.page; page++) {
            show(page);
            const last = page === a.page || page === b.page;
            doc.addImage(strip(width, 24, ctx => {
                ctx.font = `700 12px ${FONT}`;
                ctx.fillText(String(page + 1), width - 10, 12);
                if (last) { ctx.font = `700 17px ${FONT}`; ctx.fillText(end, width / 2, 12); }
            }), 'JPEG', MARGIN, PAGE_H - MARGIN + 6, width, 24);
        }
        show(b.page);
    }
    if (back) {
        doc.addPage();
        doc.addImage(await drawCover(back.picture, title, back.line, true), 'JPEG', 0, 0, PAGE_W, PAGE_H);
    }
    return doc.output('blob');
};
