/** Where the words go in a panel. The page and the PDF both use this, so they always agree. */
import type { Side } from './types';

export interface Box { x: number; y: number; w: number; h: number }
/** Heads the words have to stay off, as shares of the picture. Without a ratio they are shares of the panel itself. */
export interface Heads { ratio?: number; boxes: Box[] }
/** Where someone put a box by hand, for a panel of any size: 0 is against the left or top edge, 1 against the right or bottom one.
    `wide` is how wide the box may get, as a share of the panel, so the lines keep breaking in the same places. */
export interface Spot { x: number; y: number; wide: number }
/** The panel the words were put in place on: its width, the size of its letters, and that size as a share of the normal one */
export interface Held { width: number; size: number; letters: number }
export interface Words {
    caption: string;
    captionAt?: Spot;
    held?: Held;
    /** `head` says which of the heads is speaking */
    dialogue: { side: Side; text: string; head?: number; at?: Spot }[];
    heads?: Heads;
}

export interface Placed extends Box {
    kind: 'caption' | 'bubble';
    /** Which line of the dialogue a bubble holds */
    line?: number;
    wide: number;
    lines: string[];
    /** Two points on the edge of the bubble with the tip between them */
    tail?: [number, number][];
}
export interface Layout { size: number; lead: number; letters: number; items: Placed[] }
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
interface Option extends Placed { cost: number }
/** Widths to try, best first */
const CAPTION_WIDTHS = [0.72, 0.5, 0.97, 0.38, 0.28], BUBBLE_WIDTHS = [0.6, 0.46, 0.36, 0.8, 0.27];

/** What the person saw when they put the words in place: which boxes were on each other or on a head. Anything else is kept apart at other sizes. */
interface Seen { boxes: Set<string>; heads: Set<string> }
const touching = (words: Words, items: Placed[], w: number, h: number, by: number): Seen => {
    const id = (item: Placed) => item.line ?? -1;
    const fixed = items.filter(i => i.kind === 'caption' ? words.captionAt : words.dialogue[i.line!].at);
    return {
        boxes: new Set(fixed.flatMap(a => fixed.filter(b => id(b) > id(a) && shared(grow(a, -by), b) > 0).map(b => `${id(a)}:${id(b)}`))),
        heads: new Set(fixed.flatMap(a => headsIn(words.heads, w, h).flatMap((head, i) => shared(grow(a, -by), head) > 0 ? [`${id(a)}:${i}`] : []))),
    };
};
const LOOSE = 1.5; // less than this is rounding, not an overlap

/** With `seen`, boxes placed by hand may step aside, as little as possible, for what they did not cover before */
const arrange = (words: Words, w: number, h: number, size: number, measure: Measure, seen?: Seen): { cost: number; items: Placed[] } => {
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
        return { lines, broken, wide: share, w: Math.max(...lines.map(l => measure(l, size))) + padX * 2, h: lines.length * lead + padY * 2 };
    };

    /** The one place for a box that was put there by hand. It only gets another width when its words don't fit. */
    const byHand = ({ x, y, wide }: Spot, widths: number[], box: (share: number) => ReturnType<typeof shape>) =>
        [wide, ...widths.filter(s => s > wide).sort((a, b) => a - b)].map((share, i) => {
            const made = box(share);
            return { ...made, wide, x: Math.max(0, w - made.w) * x, y: Math.max(0, h - made.h) * y, cost: made.broken + i * 1.5 + (made.h > h ? 300 : 0) };
        }).sort((a, b) => a.cost - b.cost)[0];

    /** The same box in nearby places. The place it was given wins unless it is in the way there. */
    const aside = (pin: Option, widths: number[], box: (share: number) => ReturnType<typeof shape>, id: number): Option[] => {
        if (!seen) return [pin];
        const faces = headsIn(words.heads, w, h).filter((_, i) => !seen.heads.has(`${id}:${i}`));
        const cover = (at: Box) => faces.reduce((sum, head) => { const part = shared(grow(at, -LOOSE), head); return part ? sum + 1000 + 3000 * part / Math.max(1, head.w * head.h) : sum; }, 0);
        const middle = (at: Box) => [at.x + at.w / 2, at.y + at.h / 2], [px, py] = middle(pin);
        return [{ ...pin, cost: pin.cost + cover(pin) }, ...[pin.wide, ...widths].flatMap((share, i) => {
            const made = box(share);
            return Array.from({ length: 15 * 15 }, (_, n): Option => {
                const at = { ...pin, ...made, wide: pin.wide, x: Math.max(0, w - made.w) * (n % 15) / 14, y: Math.max(0, h - made.h) * Math.floor(n / 15) / 14 };
                const [x, y] = middle(at);
                return { ...at, cost: 5 + Math.hypot(x - px, y - py) / Math.min(w, h) * 60 + i * 1.5 + made.broken + cover(at) + (made.h > h ? 300 : 0) };
            });
        })].sort((a, b) => a.cost - b.cost).slice(0, 150);
    };

    const captionBox = (share: number) => shape(words.caption, share, size * 0.6, size * 0.28);
    const captionSpots = (): Option[] => words.captionAt ? aside({ ...byHand(words.captionAt, CAPTION_WIDTHS, captionBox), kind: 'caption' }, CAPTION_WIDTHS, captionBox, -1) : CAPTION_WIDTHS.flatMap((share, i) => {
        const box = captionBox(share);
        return ([[0, 0, 0], [w - box.w, 0, 3], [0, h - box.h, 9], [w - box.w, h - box.h, 9]] as const).map(([x, y, cost]) => {
            const at = { ...box, x, y };
            return { ...at, kind: 'caption' as const, cost: cost + box.broken + i * 1.5 + onBody(at) * 6 + covered(at) + (box.h > h * 0.6 ? 300 : 0) };
        });
    });

    const bubbleSpots = ({ side, text, head, at: put }: Words['dialogue'][number], line: number): Option[] => {
        const found = head === undefined ? undefined : headsIn(words.heads, w, h)[head];
        const speaker = found || { x: w * SIDE_X[side], y: h * 0.55, w: 0, h: 0 };
        const mouth = { x: speaker.x + speaker.w / 2, y: speaker.y + speaker.h * 0.65 };
        const others = heads.filter(b => found && Math.abs(b.x - found.x) + Math.abs(b.y - found.y) > 1);
        const bubble = (share: number) => shape(text, share, size * 0.95, size * 0.42);
        if (put) {
            return aside({ ...byHand(put, BUBBLE_WIDTHS, bubble), kind: 'bubble', line }, BUBBLE_WIDTHS, bubble, line).map(at => {
                // A bubble on top of the one who speaks needs no tail
                const over = shared(at, { x: mouth.x, y: mouth.y, w: 0.01, h: 0.01 }) > 0;
                return { ...at, ...(!over && { tail: tailTo(at, mouth, found ? apart(at, speaker) : size * 1.2, size) }) };
            });
        }
        const spots = BUBBLE_WIDTHS.flatMap((share, i) => {
            const box = bubble(share);
            const [across, down] = [w - margin * 2 - box.w, h - margin * 2 - box.h];
            return Array.from({ length: 15 * 15 }, (_, n): Option => {
                const at = { ...box, x: margin + Math.max(0, across) * (n % 15) / 14, y: margin + Math.max(0, down) * Math.floor(n / 15) / 14 };
                const near = apart(at, speaker), middle = { x: at.x + at.w / 2, y: at.y + at.h / 2 };
                const crosses = others.some(o => [0.2, 0.4, 0.6, 0.8].some(t => shared({ x: middle.x + (mouth.x - middle.x) * t, y: middle.y + (mouth.y - middle.y) * t, w: 0.01, h: 0.01 }, o) > 0));
                const cost = covered(at) + near / Math.min(w, h) * 25 + (middle.y > mouth.y ? 9 : at.y + at.h > speaker.y ? 2 : 0) + onBody(at) * 14 + at.y / h * 3 + i * 1.5 + box.broken
                    + (others.some(o => apart(at, o) < near) ? 8 : 0) + (crosses ? 15 : 0) + (down < 0 || across < 0 ? 300 : 0);
                return { ...at, kind: 'bubble', line, cost, tail: tailTo(at, mouth, found ? near : size * 1.2, size) };
            });
        });
        return spots.sort((a, b) => a.cost - b.cost).slice(0, 420);
    };

    const parts = [
        ...(words.caption.trim() ? [{ order: -1, fixed: !!words.captionAt, spots: captionSpots() }] : []),
        ...words.dialogue.flatMap((d, order) => d.text.trim() ? [{ order, fixed: !!d.at, spots: bubbleSpots(d, order) }] : []),
    ].sort((a, b) => Number(b.fixed) - Number(a.fixed)); // the others go around what was put in place by hand
    let best: { cost: number; items: Option[] }[] = [{ cost: 0, items: [] }];
    parts.forEach(({ order, fixed, spots }) => {
        best = best.flatMap(({ cost, items }) => spots.map(spot => {
            let more = spot.cost;
            for (const [i, other] of items.entries()) {
                if (fixed && parts[i].fixed) {
                    const part = seen && !seen.boxes.has([order, parts[i].order].sort((a, b) => a - b).join(':')) ? shared(grow(spot, -LOOSE), other) : 0;
                    if (part) more += 500 + 1500 * part / (spot.w * spot.h);
                    continue;
                }
                const part = shared(grow(spot, gap), other);
                if (part) more += 500 + 1500 * part / (spot.w * spot.h);
                // Tails need room too
                for (const [tail, box] of [[other.tail, spot], [spot.tail, other]] as const) if (tail && shared({ x: tail[1][0] - 1, y: tail[1][1] - 1, w: 2, h: 2 }, box)) more += 200;
                // Read from the top left to the bottom right
                const [first, second] = parts[i].order < order ? [other, spot] : [spot, other];
                const level = second.y < first.y + first.h * 0.6;
                if (level && !(second.y >= first.y - lead && second.x >= first.x + first.w * 0.6)) more += 180;
            }
            return { cost: cost + more, items: [...items, spot] };
        })).sort((a, b) => a.cost - b.cost).slice(0, 40);
    });
    const read = (item: Placed) => item.line ?? -1;
    return { ...best[0], items: [...best[0].items].sort((a, b) => read(a) - read(b)) };
};

/** Places the caption and the bubbles off everyone's head, close to who speaks and in reading order. Uses smaller letters only when nothing else fits. */
export const placeWords = (words: Words, w: number, h: number, sizes: { size: number; smallest: number }, measure: Measure): Layout => {
    let found: (Layout & { cost: number }) | undefined;
    // On a smaller panel the letters are larger next to the picture, so boxes that stood apart could end up on each other or on a face
    const { held } = words;
    const seen = held && touching(words, arrange(words, held.width, held.width * h / w, held.size, measure).items, held.width, held.width * h / w, 0);
    const news = (now: Seen) => [...now.boxes].some(b => !seen!.boxes.has(b)) || [...now.heads].some(b => !seen!.heads.has(b));
    for (const share of [1, 0.9, 0.8, 0.7]) {
        if (share > (held?.letters ?? 1) + 0.001) continue;
        const size = Math.max(sizes.smallest, sizes.size * share);
        if (found && size >= found.size) continue;
        let { cost, items } = arrange(words, w, h, size, measure);
        if (seen && news(touching(words, items, w, h, LOOSE))) ({ cost, items } = arrange(words, w, h, size, measure, seen));
        if (!found || cost < found.cost) found = { cost, size, letters: share, lead: size * 1.22, items };
        if (found.cost < 150) break;
    }
    return found!;
};

/** Holds every box where it is now, so moving one leaves the others alone */
export const holdWords = <T extends Words>(words: T, { items, letters, size }: Layout, w: number, h: number): T => {
    const spot = ({ x, y, w: wide, h: tall, wide: share }: Placed): Spot => ({ x: portion(x, w - wide), y: portion(y, h - tall), wide: share });
    const caption = items.find(i => i.kind === 'caption');
    return {
        ...words, held: { width: w, size, letters }, ...(caption && { captionAt: spot(caption) }),
        dialogue: words.dialogue.map((d, line) => { const item = items.find(i => i.line === line); return item ? { ...d, at: spot(item) } : d; }),
    };
};
const portion = (at: number, room: number) => room > 0.5 ? Math.round(clamp(at / room, 0, 1) * 1e4) / 1e4 : 0;
/** Moves one box, the caption without a `line`, by a distance on the panel */
export const moveWords = <T extends Words>(held: T, item: Placed, dx: number, dy: number, w: number, h: number): T => {
    const move = (at: Spot): Spot => ({ ...at, x: portion(item.x + dx, w - item.w), y: portion(item.y + dy, h - item.h) });
    return item.kind === 'caption' ? { ...held, captionAt: held.captionAt && move(held.captionAt) }
        : { ...held, dialogue: held.dialogue.map((d, i) => i === item.line && d.at ? { ...d, at: move(d.at) } : d) };
};

/** The tail with its foot inside the bubble, so filling it hides the bubble's outline there */
export const tailShape = (bubble: Box, [from, tip, to]: [number, number][]): [number, number][] => {
    const inside = ([x, y]: [number, number]): [number, number] => from[0] === to[0]
        ? [x + (x > bubble.x + bubble.w / 2 ? -2 : 2), y] : [x, y + (y > bubble.y + bubble.h / 2 ? -2 : 2)];
    return [inside(from), from, tip, to, inside(to)];
};
