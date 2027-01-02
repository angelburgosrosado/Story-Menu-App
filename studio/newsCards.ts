/** Four cards to post, painted from a news short: the host with the headline, what happened, why, and a last line with the sources. */
import type { PublicNews } from '../newsFacts';
import { wrap } from './lettering';
import { canvasOf, drawInto, fitWords, titleFontOf, toJpeg } from './paint';
import './titleFonts';
import { checkedOn, newsWords } from './newsWords';

export type CardShape = '4:5' | '9:16';
const WIDTH = 1080, EDGE = 72, ROOM = WIDTH - EDGE * 2;
/** In the tall shape the apps put their own buttons over the top and the foot, so words stay out of there */
const SHAPES: Record<CardShape, { height: number; picture: number; top: number; foot: number }> = {
    '4:5': { height: 1350, picture: 810, top: 84, foot: 1276 },
    '9:16': { height: 1920, picture: 1060, top: 270, foot: 1560 },
};
const BLUE = '#1F51A6', YELLOW = '#FFC72C', INK = '#101A3C', CREAM = '#F7E9CE', WHITE = '#FFFFFF';
const plain = (size: number, weight = 600) => `${weight} ${size}px "Archivo Variable", Arial, sans-serif`;
const title = (size: number) => titleFontOf('modern', size / 0.84);

/** Where the facts come from, each place once, those behind the most facts first */
export const sourceNames = (facts: PublicNews['facts'], most = 4): string[] => {
    const times = new Map<string, number>();
    for (const { name } of facts.flatMap(f => f.sources)) times.set(name, (times.get(name) || 0) + 1);
    return [...times].sort((a, b) => b[1] - a[1]).slice(0, most).map(([name]) => name);
};

export const makeNewsCards = async ({ cards, facts, checkedAt }: PublicNews, language: string, picture: Blob | null, shape: CardShape): Promise<Blob[]> => {
    const { height, picture: pictureFoot, top, foot } = SHAPES[shape], said = newsWords(language), rtl = /^(ar|he)/.test(language);
    const names = sourceNames(facts), letters = [...new Set([...Object.values(cards), ...Object.values(said), ...names, '0123456789/'].join(''))].join('');
    await Promise.all([plain(40), plain(40, 700), title(80)].map(font => document.fonts?.load(font, letters).catch(() => [])));

    const made: Blob[] = [];
    const card = async (paper: string, ink: string, paint: (ctx: CanvasRenderingContext2D, write: Write) => unknown) => {
        const [canvas, ctx] = canvasOf(WIDTH, height, paper, 1);
        if (rtl) ctx.direction = 'rtl';
        const start = rtl ? WIDTH - EDGE : EDGE, sides: CanvasTextAlign[] = rtl ? ['right', 'left'] : ['left', 'right'];
        const write: Write = (words, font, from, to, largest, lead) => {
            const { size, lines } = fitWords(ctx, words, font, ROOM, to - from, largest, lead, 24);
            lines.forEach((line, i) => ctx.fillText(line, start, from + (i + 0.5) * size * lead));
            return from + lines.length * size * lead;
        };
        [ctx.textBaseline, ctx.textAlign, ctx.fillStyle] = ['middle', sides[0], ink];
        await paint(ctx, write);
        ctx.fillStyle = ink;
        ctx.font = title(32);
        ctx.textAlign = sides[0];
        ctx.fillText(said.made, start, foot);
        ctx.textAlign = sides[1];
        ctx.fillText(`${made.length + 1}/4`, WIDTH - start, foot);
        made.push(await toJpeg(canvas));
    };
    const end = foot - 60;

    await card(BLUE, WHITE, async (ctx, write) => {
        if (picture) await drawInto(ctx, picture, 0, 0, WIDTH, pictureFoot, 0.3);
        else { ctx.fillStyle = '#6FA3EE'; ctx.fillRect(0, 0, WIDTH, pictureFoot); ctx.fillStyle = WHITE; }
        write(cards.hook, title, pictureFoot + 48, end, 92, 1.05);
    });
    await card(YELLOW, INK, (_ctx, write) => {
        if (!cards.big) return write(cards.what, title, top, end, 96, 1.1);
        const under = write(cards.big, title, top, top + 430, 230, 0.96);
        return write(cards.what, size => plain(size), under + 56, end, 66, 1.2);
    });
    await card(INK, WHITE, (ctx, write) => {
        ctx.fillStyle = YELLOW;
        ctx.fillRect(rtl ? WIDTH - EDGE - 150 : EDGE, top, 150, 18);
        ctx.fillStyle = WHITE;
        write(cards.why, title, top + 76, end, 92, 1.14);
    });
    await card(CREAM, INK, (ctx, write) => {
        const notes = [checkedOn(language, checkedAt), said.ai];
        const wide = (font: string, words: string) => { ctx.font = font; return wrap(s => ctx.measureText(s).width, words, ROOM); };
        const small = [...wide(plain(40, 750), said.from).map(line => [line, 750] as const), ...names.flatMap(n => wide(plain(38), n)).map(line => [line, 500] as const)];
        const under = notes.flatMap(n => wide(plain(32), n));
        const from = end - small.length * 52 - under.length * 42 - 24;
        ctx.fillRect(EDGE, from - 40, ROOM, 5);
        small.forEach(([line, weight], i) => { ctx.font = plain(weight === 750 ? 40 : 38, weight); ctx.fillText(line, rtl ? WIDTH - EDGE : EDGE, from + i * 52 + 26); });
        ctx.font = plain(32, 500);
        under.forEach((line, i) => ctx.fillText(line, rtl ? WIDTH - EDGE : EDGE, from + small.length * 52 + 24 + i * 42 + 21));
        write(cards.close, title, top, from - 90, 124, 1.04);
    });
    return made;
};
/** Writes as large as fits between two heights, and says where it stopped */
type Write = (words: string, font: (size: number) => string, from: number, to: number, largest: number, lead: number) => number;
