/** Where the words go in a panel. The page and the PDF both use this, so they always agree. */
import type { Side } from './types';

export interface Box { x: number; y: number; w: number; h: number }
/** Heads the words have to stay off, as shares of the picture. Without a ratio they are shares of the panel itself. */
export interface Heads { ratio?: number; boxes: Box[] }
export interface Words {
    caption: string;
    /** `head` says which of the heads is speaking */
    dialogue: { side: Side; text: string; head?: number }[];
    heads?: Heads;
}

export interface Placed extends Box {
    kind: 'caption' | 'bubble';
    lines: string[];
    /** Two points on the edge of the bubble with the tip between them */
    tail?: [number, number][];
}
export interface Layout { size: number; lead: number; items: Placed[] }
type Measure = (text: string, size: number) => number;

// Where a line may end: at spaces, after a dash, and anywhere in languages written without spaces
const pieces = (text: string): string[] =>
    text.trim().match(/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]|\s+|[^\s\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f\-\u2010-\u2015]*[\-\u2010-\u2015]+|[^\s\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f\-\u2010-\u2015]+/g) || [];

export const wrap = (measure: (s: string) => number, text: string, width: number): string[] => {
    const lines: string[] = [];
    let line = '';
    // A word that is wider than the line is broken
    const parts = pieces(text).flatMap(part => measure(part) > width ? [...part] : [part]);
    for (const part of parts) {
        if (line && measure((line + part).trimEnd()) > width) { lines.push(line.trimEnd()); line = part.trimStart(); } else line += part;
    }
    if (line.trim()) lines.push(line.trimEnd());
    return lines;
};

const shared = (a: Box, b: Box): number =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const apart = (a: Box, b: Box): number =>
    Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(Math.max(low, high), value));

/** The heads in panel units. The picture fills the panel, so its edges can be cut off. */
export const headsIn = (heads: Heads | undefined, w: number, h: number): Box[] => {
    const ratio = heads?.ratio || w / h, scale = Math.max(w / ratio, h);
    const [left, top] = [(w - ratio * scale) / 2, (h - scale) / 2];
    return (heads?.boxes || []).map(b => ({ x: left + b.x * ratio * scale, y: top + b.y * scale, w: b.w * ratio * scale, h: b.h * scale }));
};

const tailTo = (bubble: Box, target: { x: number; y: number }, gap: number, size: number): [number, number][] => {
    const middle = { x: bubble.x + bubble.w / 2, y: bubble.y + bubble.h / 2 };
    const [dx, dy] = [target.x - middle.x, target.y - middle.y];
    const half = size * 0.42, length = Math.min(size * 0.95, Math.max(size * 0.4, gap * 0.8)), round = Math.min(size, bubble.h / 2);
    if (Math.abs(dy) / bubble.h >= Math.abs(dx) / bubble.w) {
        const x = clamp(target.x, bubble.x + round + half, bubble.x + bubble.w - round - half), y = dy > 0 ? bubble.y + bubble.h : bubble.y;
        const lean = clamp((target.x - x) * 0.5, -length, length);
        return [[x - half, y], [x + lean, y + Math.sign(dy || 1) * length], [x + half, y]];
    }
    const y = middle.y, x = dx > 0 ? bubble.x + bubble.w : bubble.x;
    return [[x, y - half], [x + Math.sign(dx) * length, y + clamp((target.y - y) * 0.5, -length, length)], [x, y + half]];
};

const SIDE_X: Record<Side, number> = { left: 0.22, center: 0.5, right: 0.78 };
interface Spot extends Placed { cost: number }

const arrange = (words: Words, w: number, h: number, size: number, measure: Measure): { cost: number; items: Placed[] } => {
    const lead = size * 1.22, margin = w * 0.025, gap = size * 0.5;
    const heads = headsIn(words.heads, w, h).filter(b => shared(b, { x: 0, y: 0, w, h }) > 0), wide = heads.map(b => grow(b, size * 0.35));
    const covered = (box: Box) => wide.reduce((sum, head, i) => {
        const part = shared(box, head);
        return part ? sum + 1000 + 3000 * part / Math.max(1, heads[i].w * heads[i].h) : sum;
    }, 0);
    // Bodies may be covered when there is no better place
    const bodies = heads.map(b => ({ x: b.x - b.w * 0.4, y: b.y + b.h, w: b.w * 1.8, h: b.h * 3.5 }));
    const onBody = (box: Box) => bodies.reduce((sum, body) => sum + shared(box, body), 0) / (box.w * box.h);
    const shape = (text: string, share: number, padX: number, padY: number) => {
        const room = w * share - padX * 2;
        const lines = wrap(s => measure(s, size), text, room);
        // Any other width is better than one that breaks a word
        const broken = pieces(text).some(piece => measure(piece, size) > room) ? 60 : 0;
        return { lines, broken, w: Math.max(...lines.map(l => measure(l, size))) + padX * 2, h: lines.length * lead + padY * 2 };
    };

    const captionSpots = (): Spot[] => [0.72, 0.5, 0.97, 0.38, 0.28].flatMap((share, i) => {
        const box = shape(words.caption, share, size * 0.6, size * 0.28);
        return ([[0, 0, 0], [w - box.w, 0, 3], [0, h - box.h, 9], [w - box.w, h - box.h, 9]] as const).map(([x, y, cost]) => {
            const at = { ...box, x, y };
            return { ...at, kind: 'caption' as const, cost: cost + box.broken + i * 1.5 + onBody(at) * 6 + covered(at) + (box.h > h * 0.6 ? 300 : 0) };
        });
    });

    const bubbleSpots = ({ side, text, head }: Words['dialogue'][number]): Spot[] => {
        const found = head === undefined ? undefined : headsIn(words.heads, w, h)[head];
        const speaker = found || { x: w * SIDE_X[side], y: h * 0.55, w: 0, h: 0 };
        const mouth = { x: speaker.x + speaker.w / 2, y: speaker.y + speaker.h * 0.65 };
        const others = heads.filter(b => found && Math.abs(b.x - found.x) + Math.abs(b.y - found.y) > 1);
        const spots = [0.6, 0.46, 0.36, 0.8, 0.27].flatMap((share, i) => {
            const box = shape(text, share, size * 0.95, size * 0.42);
            const [across, down] = [w - margin * 2 - box.w, h - margin * 2 - box.h];
            return Array.from({ length: 15 * 15 }, (_, n): Spot => {
                const at = { ...box, x: margin + Math.max(0, across) * (n % 15) / 14, y: margin + Math.max(0, down) * Math.floor(n / 15) / 14 };
                const near = apart(at, speaker), middle = { x: at.x + at.w / 2, y: at.y + at.h / 2 };
                const crosses = others.some(o => [0.2, 0.4, 0.6, 0.8].some(t => shared({ x: middle.x + (mouth.x - middle.x) * t, y: middle.y + (mouth.y - middle.y) * t, w: 0.01, h: 0.01 }, o) > 0));
                const cost = covered(at) + near / Math.min(w, h) * 25 + (middle.y > mouth.y ? 9 : at.y + at.h > speaker.y ? 2 : 0) + onBody(at) * 14 + at.y / h * 3 + i * 1.5 + box.broken
                    + (others.some(o => apart(at, o) < near) ? 8 : 0) + (crosses ? 15 : 0) + (down < 0 || across < 0 ? 300 : 0);
                return { ...at, kind: 'bubble', cost, tail: tailTo(at, mouth, found ? near : size * 1.2, size) };
            });
        });
        return spots.sort((a, b) => a.cost - b.cost).slice(0, 420);
    };

    const parts = [...(words.caption.trim() ? [captionSpots()] : []), ...words.dialogue.filter(d => d.text.trim()).map(bubbleSpots)];
    let best: { cost: number; items: Spot[] }[] = [{ cost: 0, items: [] }];
    for (const spots of parts) {
        best = best.flatMap(({ cost, items }) => spots.map(spot => {
            let more = spot.cost;
            for (const other of items) {
                const part = shared(grow(spot, gap), other);
                if (part) more += 500 + 1500 * part / (spot.w * spot.h);
                // Tails need room too
                for (const [tail, box] of [[other.tail, spot], [spot.tail, other]] as const) if (tail && shared({ x: tail[1][0] - 1, y: tail[1][1] - 1, w: 2, h: 2 }, box)) more += 200;
                // Read from the top left to the bottom right
                const level = spot.y < other.y + other.h * 0.6;
                if (level && !(spot.y >= other.y - lead && spot.x >= other.x + other.w * 0.6)) more += 180;
            }
            return { cost: cost + more, items: [...items, spot] };
        })).sort((a, b) => a.cost - b.cost).slice(0, 40);
    }
    return best[0];
};

/** Places the caption and the bubbles off everyone's head, close to who speaks and in reading order. Uses smaller letters only when nothing else fits. */
export const placeWords = (words: Words, w: number, h: number, sizes: { size: number; smallest: number }, measure: Measure): Layout => {
    let found: (Layout & { cost: number }) | undefined;
    for (const share of [1, 0.9, 0.8, 0.7]) {
        const size = Math.max(sizes.smallest, sizes.size * share);
        if (found && size >= found.size) continue;
        const { cost, items } = arrange(words, w, h, size, measure);
        if (!found || cost < found.cost) found = { cost, size, lead: size * 1.22, items };
        if (found.cost < 150) break;
    }
    return found!;
};

/** The tail with its foot inside the bubble, so filling it hides the bubble's outline there */
export const tailShape = (bubble: Box, [from, tip, to]: [number, number][]): [number, number][] => {
    const inside = ([x, y]: [number, number]): [number, number] => from[0] === to[0]
        ? [x + (x > bubble.x + bubble.w / 2 ? -2 : 2), y] : [x, y + (y > bubble.y + bubble.h / 2 ? -2 : 2)];
    return [inside(from), from, tip, to, inside(to)];
};
