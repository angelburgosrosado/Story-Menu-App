/** Four pictures to post, made from a finished short story: the cover, the opening, the big line and an invitation to read. */
import { wrap } from './lettering';
import { canvasOf, drawInto, fitWords, INK, lettersReady, NIGHT, paintCover, titleFontOf, toJpeg } from './paint';
import type { GetFile } from './paint';
import { countWords } from './story';
import { BOOK_FONT, fictionNote } from './titleFonts';
import type { PublicStory } from './types';

const [W, H] = [432, 540]; // 4 by 5
const PIXELS = 2.5; // 1080 by 1350
const EDGE = 34;

export type Card =
    | { kind: 'cover' }
    | { kind: 'opening'; text: string; picture?: string }
    | { kind: 'line'; text: string; note: string }
    | { kind: 'end'; title: string; about: string; picture?: string; note: string };

/** What the story is called when it is offered to readers, in its own language */
const SHORT_STORY: Record<string, string> = {
    en: 'A short story', es: 'Un cuento', fr: 'Une nouvelle', de: 'Eine Kurzgeschichte', it: 'Un racconto', pt: 'Um conto', nl: 'Een kort verhaal', pl: 'Opowiadanie',
    uk: 'Оповідання', tr: 'Bir öykü', ar: 'قصة قصيرة', he: 'סיפור קצר', hi: 'एक कहानी', ja: '短編小説', ko: '단편 소설', zh: '短篇小说',
};
const PICTURE_BOOK: typeof SHORT_STORY = {
    en: 'A picture book', es: 'Un álbum ilustrado', fr: 'Un album illustré', de: 'Ein Bilderbuch', it: 'Un albo illustrato', pt: 'Um livro ilustrado', nl: 'Een prentenboek', pl: 'Książka obrazkowa',
    uk: 'Книжка-картинка', tr: 'Resimli bir kitap', ar: 'كتاب مصوّر', he: 'ספר תמונות', hi: 'एक चित्र पुस्तक', ja: '絵本', ko: '그림책', zh: '绘本',
};
/** "A short story, 4 minutes" */
export const aboutStory = ({ language, prose }: PublicStory): string => {
    const known = language.slice(0, 2) in SHORT_STORY ? language.slice(0, 2) : 'en';
    const words = countWords(prose!.blocks.filter(b => b.kind === 'text' || b.kind === 'line').map(b => b.text).join(' '));
    const time = new Intl.NumberFormat(known, { style: 'unit', unit: 'minute', unitDisplay: 'long' }).format(Math.max(1, Math.round(words / 230)));
    return `${(prose!.pictureBook ? PICTURE_BOOK : SHORT_STORY)[known]}${{ ar: '، ', ja: '、', zh: '，' }[known] || ', '}${time}`;
};

/** Whole sentences from the start, as many as fit. A long first sentence stops between two words. */
export const openingOf = (text: string, room = 230): string => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= room) return clean;
    let end = 0;
    for (const m of clean.matchAll(/[.!?…]+[”"’»)]*(?=\s)|[。！？]+[」』）]*/g)) if (m.index + m[0].length <= room) end = m.index + m[0].length;
    if (end > room * 0.25) return clean.slice(0, end);
    const cut = clean.slice(0, room);
    return `${cut.slice(0, cut.lastIndexOf(' ') > room / 2 ? cut.lastIndexOf(' ') : room).replace(/[\s,;:–—-]+$/, '')}…`;
};

export const cardsOf = (story: PublicStory): Card[] => {
    const { blocks, realPeople } = story.prose!;
    const pictures = blocks.flatMap(b => b.kind === 'picture' && b.picture ? [b.picture] : []);
    const opening = blocks.find(b => b.kind === 'text')?.text, line = blocks.find(b => b.kind === 'line' && b.text.trim())?.text.trim() || story.front?.line;
    // Cards travel without the story, so each one with invented words or deeds says that it is made up
    const note = realPeople ? fictionNote(story.language) : '';
    return [
        { kind: 'cover' },
        ...(opening ? [{ kind: 'opening' as const, text: openingOf(opening), picture: pictures[0] }] : []),
        ...(line ? [{ kind: 'line' as const, text: line, note }] : []),
        // Never the last picture, which may give the ending away
        { kind: 'end', title: story.title, about: aboutStory(story), picture: pictures.length > 2 ? pictures[1] : story.front?.picture, note },
    ];
};

/** Words to post with the cards. The reading link goes in when they are copied. */
export const captionOf = (story: PublicStory): string => {
    const line = story.front?.line?.trim();
    return [line, `${story.title ? `${story.title}. ` : ''}${aboutStory(story)}.`, story.prose!.realPeople && fictionNote(story.language)].filter(Boolean).join('\n\n');
};

export const makeCards = async (story: PublicStory, file: GetFile): Promise<Blob[]> => {
    const cards = cardsOf(story), style = story.prose!.titleStyle, rtl = /^(ar|he)/.test(story.language);
    await lettersReady(story, cards.map(c => Object.values(c).join('')).join(''));
    const made: Blob[] = [];
    for (const card of cards) {
        const [canvas, ctx] = canvasOf(W, H, card.kind === 'opening' ? '#FFFFFF' : card.kind === 'line' ? '#FFD21F' : NIGHT, PIXELS);
        if (rtl) ctx.direction = 'rtl';
        const x = rtl ? W - EDGE : EDGE, width = W - EDGE * 2;
        const wide = (s: string) => ctx.measureText(s).width;
        /** Lines from `y` down. Gives back where they stop. */
        const write = (lines: string[], y: number, lead: number) => { for (const line of lines) { ctx.fillText(line, x, y + lead / 2); y += lead; } return y; };
        /** The note at the foot. Gives back where it starts. */
        const foot = (note: string, colour: string) => {
            if (!note) return H - EDGE;
            ctx.font = `400 11px ${BOOK_FONT}`;
            const lines = wrap(wide, note, width), top = H - EDGE + 6 - lines.length * 15;
            ctx.fillStyle = colour;
            write(lines, top, 15);
            return top - 16;
        };
        if (card.kind === 'cover') {
            if (!story.front) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); }
            await paintCover(ctx, story, file, W, H, true);
            made.push(await toJpeg(canvas));
            continue;
        }
        ctx.textAlign = rtl ? 'right' : 'left';
        ctx.textBaseline = 'middle';
        if (card.kind === 'opening') {
            const top = card.picture ? W * (story.prose!.pictureBook ? 0.85 : 2 / 3) : 0;
            if (card.picture) await drawInto(ctx, await file(card.picture), 0, 0, W, top, 0.35, story.satire && 'foot');
            const room = H - top - 52;
            const { size, lines } = fitWords(ctx, card.text, s => `400 ${s}px ${BOOK_FONT}`, width, room, card.picture ? 23 : 32, 1.42);
            ctx.fillStyle = INK;
            write(lines, top + 26 + (room - lines.length * size * 1.42) / 2, size * 1.42);
        } else if (card.kind === 'line') {
            const end = foot(card.note, '#3A3620'), room = end - EDGE;
            const { size, lines } = fitWords(ctx, card.text, s => titleFontOf(style, s), width, room, 54, 1.14);
            ctx.fillStyle = INK;
            write(lines, EDGE + (room - lines.length * size * 1.14) / 2, size * 1.14);
        } else {
            if (card.picture) await drawInto(ctx, await file(card.picture), 0, 0, W, H * 0.68, 0.35, story.satire && 'top');
            const shade = ctx.createLinearGradient(0, H * 0.4, 0, H * 0.68);
            shade.addColorStop(0, `${NIGHT}00`); shade.addColorStop(1, NIGHT);
            ctx.fillStyle = shade;
            ctx.fillRect(0, H * 0.4, W, H * 0.3);
            const end = foot(card.note, '#C3CCDD');
            ctx.font = `400 17px ${BOOK_FONT}`;
            const about = wrap(wide, card.about, width), under = end - about.length * 24;
            ctx.fillStyle = '#FFFFFF';
            write(about, under, 24);
            const { size, lines } = fitWords(ctx, card.title, s => titleFontOf(style, s), width, 130, 46, 1.06);
            write(lines, under - 8 - lines.length * size * 1.06, size * 1.06);
        }
        made.push(await toJpeg(canvas));
    }
    return made;
};
