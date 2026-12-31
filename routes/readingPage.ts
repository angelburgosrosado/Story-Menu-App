/**
 * The page behind a reading link, with the comic's own title, words and picture in its head.
 * Chat apps and social sites read those tags to build a preview, and they do not run the app's scripts.
 */
import type { RequestHandler } from 'express';
import type { PublicStory } from '../studio/types';
import { publicStory } from '../studio/story';
import { findShared, Queryable } from './stories';

/** The picture that stands for a comic: its cover, or else its first panel */
export const previewPicture = (story: PublicStory): string | undefined => story.front?.picture || story.panels[0]?.picture;

const escape = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const oneLine = (text: string, max: number) => {
    const letters = [...text.replace(/\s+/g, ' ').trim()];
    return letters.length > max ? `${letters.slice(0, max - 1).join('').trimEnd()}…` : letters.join('');
};

/** Takes the site's own tags out of the page and puts others in their place */
const withTags = (html: string, remove: RegExp[], tags: string[]) =>
    remove.reduce((page, tag) => page.replace(tag, ''), html).replace(/<\/head>/i, end => `${tags.join('\n')}\n${end}`);

const ROBOTS = /<meta\s[^>]*name="robots"[^>]*>/gi;
const CANONICAL = /<link\s[^>]*rel="canonical"[^>]*>/gi;
const NO_INDEX = '<meta name="robots" content="noindex" />';
const ABOUT_THE_SITE = [/<title>[^<]*<\/title>/gi, /<meta\s[^>]*(?:name|property)="(?:description|keywords|og:[^"]*|twitter:[^"]*)"[^>]*>/gi];

const comicTags = (story: PublicStory, site: string, token: string): string[] => {
    const title = oneLine(story.title, 120) || (story.prose ? 'A story' : 'A comic');
    const words = oneLine(story.front?.line || '', 200) || oneLine(story.panels.find(p => p.caption.trim())?.caption || '', 200) || oneLine(story.prose?.blocks.find(b => b.kind === 'text')?.text || '', 200) || `Read this ${story.prose ? 'story' : 'comic'} on Story.Menu.`;
    const file = previewPicture(story);
    // The picture's id is in its address, so a new cover is not mistaken for the old one
    const picture = file ? `${site}/api/stories/shared/${token}/preview.jpg?v=${encodeURIComponent(file)}` : `${site}/og-image.jpg`;
    const meta = (kind: 'name' | 'property', values: Record<string, string>) =>
        Object.entries(values).map(([name, value]) => `<meta ${kind}="${name}" content="${escape(value)}" />`);
    return [
        `<title>${escape(`${title} | Story.Menu`)}</title>`,
        ...meta('name', { description: words }),
        ...meta('property', {
            'og:type': 'website', 'og:site_name': 'Story.Menu', 'og:title': title, 'og:description': words, 'og:url': `${site}/read/${token}`,
            'og:image': picture, 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': title,
        }),
        ...meta('name', { 'twitter:card': 'summary_large_image', 'twitter:title': title, 'twitter:description': words, 'twitter:image': picture }),
    ];
};

interface Options {
    getPool: () => Queryable | null;
    /** The built page, or null when there is none */
    readPage: () => string | null;
    /** How long a reader may wait for the database, in milliseconds. After that the page opens without the comic's tags. */
    patience?: number;
}

export const createReadingPage = ({ getPool, readPage, patience = 4000 }: Options): RequestHandler => async (req, res, next) => {
    const html = readPage();
    if (!html) return next();
    const token = String(req.params.token);
    let story: PublicStory | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const db = getPool();
        const late = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error('the database took too long')), patience); });
        const comic = db && await Promise.race([findShared(db, token), late]);
        if (comic) story = publicStory(comic.story);
    } catch (e: any) {
        console.error('[reading page] opened without a preview:', e.message);
    } finally {
        clearTimeout(timer);
    }
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'www.story.menu');
    const site = `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol}://${host}`;
    // Turning a link off has to work at once, so no copy of this page is kept
    res.set('Cache-Control', 'private, no-store').type('html');
    return res.send(withTags(html, [ROBOTS, CANONICAL, ...(story ? ABOUT_THE_SITE : [])], [NO_INDEX, ...(story ? comicTags(story, site, token) : [])]));
};

/** A wide JPEG, the shape every preview has room for. The whole drawing stays in view, over a blurred copy of itself where it is not wide enough. */
export const previewImage = async (drawing: Buffer): Promise<Buffer> => {
    const { default: sharp } = await import('sharp');
    const [width, height] = [1200, 630];
    const read = (bytes: Buffer) => sharp(bytes, { limitInputPixels: 50_000_000 });
    const whole = await read(drawing).resize(width, height, { fit: 'inside' }).flatten({ background: '#ffffff' }).toBuffer({ resolveWithObject: true });
    // Small first, because a wide blur at full size is slow
    const behind = await read(drawing).resize(120, 63, { fit: 'cover' }).flatten({ background: '#ffffff' }).blur(4).modulate({ brightness: 0.7 }).png().toBuffer();
    return read(behind).resize(width, height)
        .composite([{ input: whole.data, left: Math.round((width - whole.info.width) / 2), top: Math.round((height - whole.info.height) / 2) }])
        .jpeg({ quality: 82 }).toBuffer();
};
