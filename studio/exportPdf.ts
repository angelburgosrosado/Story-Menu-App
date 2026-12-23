/** Makes the comic into a PDF. Words are drawn with the browser's own text, so every language comes out right. */
import type { Words } from './ComicPage';
import { pageRows } from './story';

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

export const makePdf = async (title: string, panels: { shot: string; picture: Blob; words: Words }[]): Promise<Blob> => {
    const { jsPDF } = await import('jspdf');
    await document.fonts?.load(`700 12px "Comic Neue"`).catch(() => []);
    const doc = new jsPDF({ unit: 'pt', format: [PAGE_W, PAGE_H] });
    doc.setProperties({ title: title || 'Comic', creator: 'Story.Menu' });
    const width = PAGE_W - MARGIN * 2;
    let y = MARGIN;
    if (title.trim()) {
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
    for (const row of pageRows(panels)) {
        const w = (width - GAP * (row.panels.length - 1)) / row.panels.length;
        const h = row.ratio === '16:9' ? w * 9 / 16 : w * 3 / 4;
        if (y + h > PAGE_H - MARGIN) { doc.addPage(); y = MARGIN; }
        for (const [i, { panel }] of row.panels.entries()) {
            const x = MARGIN + i * (w + GAP);
            doc.addImage(await drawPanel(panel.picture, panel.words, w, h), 'JPEG', x, y, w, h);
            doc.setLineWidth(2).setDrawColor('#161A2B').rect(x, y, w, h);
        }
        y += h + GAP;
    }
    return doc.output('blob');
};
