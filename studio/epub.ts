/** Makes a short story into an EPUB, the e-book file that Apple Books, Kindle and Kobo open. The reader's own app sets the letters. */
import { canvasOf, lettersReady, NIGHT, paintCover, toJpeg } from './paint';
import type { GetFile } from './paint';
import { fictionNote } from './titleFonts';
import type { PublicBlock, PublicStory } from './types';
import { zip } from './zip';

const [COVER_W, COVER_H] = [432, 648];
const WIDEST = 1600;

/** Letters that XML does not allow are left out */
const esc = (text: string) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const CSS = `body { margin: 0 5%; line-height: 1.55; }
h1 { font-size: 1.9em; line-height: 1.15; text-align: center; margin: 2em 0 0.4em; }
.under { text-align: center; font-style: italic; margin: 0 0 2.5em; }
p { margin: 0; text-indent: 1.3em; }
.first, .after { text-indent: 0; }
.first { font-size: 1.2em; margin-bottom: 0.6em; }
.line { font-size: 1.6em; line-height: 1.2; text-align: center; text-indent: 0; margin: 1.2em 0; }
.gap { margin: 1.6em 0; border: 0; height: 0; }
figure { margin: 1.4em 0; text-align: center; page-break-inside: avoid; break-inside: avoid; }
figure img { max-width: 100%; height: auto; }
figure.beside img { max-width: 62%; }
.page { page-break-before: always; break-before: page; margin: 0 0 1em; }
.page img { max-height: 70vh; }
.told { font-size: 1.3em; line-height: 1.4; text-indent: 0; margin-bottom: 0.6em; page-break-inside: avoid; break-inside: avoid; }
.note { font-size: 0.85em; text-indent: 0; margin-top: 3em; }
.maker { text-indent: 0; margin-top: 2em; }
.cover { margin: 0; text-align: center; }
.cover img { max-width: 100%; max-height: 100%; }
`;

export interface EpubParts { id: string; story: PublicStory; made: Date }
/** Every text file in the book. Pictures are named p1.jpg, p2.jpg and so on, in reading order. */
export const epubTexts = ({ id, story, made }: EpubParts): { name: string; data: string }[] => {
    const { blocks, realPeople, pictureBook } = story.prose!;
    const lang = esc(story.language || 'en'), dir = /^(ar|he)/.test(story.language) ? 'rtl' : 'ltr', title = esc(story.title.trim() || 'Story');
    const page = (head: string, body: string, attrs = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}" dir="${dir}">
<head><title>${title}</title><link rel="stylesheet" type="text/css" href="style.css"/>${head}</head>
<body${attrs}>
${body}
</body>
</html>
`;
    let picture = 0, last: PublicBlock['kind'] | '' = '';
    const words = blocks.map((b, i) => {
        const before = last;
        last = b.kind;
        if (b.kind === 'picture') return `<figure${pictureBook ? ' class="page"' : b.beside ? ' class="beside"' : ''}><img src="p${++picture}.jpg" alt="${esc(b.text)}"/></figure>`;
        if (b.kind === 'gap') return '<hr class="gap"/>';
        return `<p${pictureBook ? ' class="told"' : b.kind === 'line' ? ' class="line"' : i === 0 ? ' class="first"' : before === 'text' ? '' : ' class="after"'}>${esc(b.text)}</p>`;
    }).join('\n');
    const under = story.front?.line ? `<p class="under">${esc(story.front.line)}</p>\n` : '';
    const { credit } = story;
    const maker = credit ? `\n<p class="maker">${[credit.name && `<strong>${esc(credit.name)}</strong>`, ...credit.profiles.map(p => `${p.site} <a href="${esc(p.url)}">${esc(p.label)}</a>`)].filter(Boolean).join('<br/>')}</p>` : '';
    const note = realPeople ? `\n<p class="note">${esc(fictionNote(story.language))}</p>` : '';
    const item = (name: string, type: string, id: string, more = '') => `<item id="${id}" href="${name}" media-type="${type}"${more}/>`;
    return [
        { name: 'META-INF/container.xml', data: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>
` },
        { name: 'book/book.opf', data: `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:story-menu:${esc(id)}</dc:identifier>
<dc:title>${title}</dc:title>
<dc:language>${lang}</dc:language>
${credit?.name ? `<dc:creator>${esc(credit.name)}</dc:creator>\n` : ''}${story.front?.line ? `<dc:description>${esc(story.front.line)}</dc:description>\n` : ''}<meta property="dcterms:modified">${made.toISOString().slice(0, 19)}Z</meta>
<meta name="cover" content="cover-image"/>
</metadata>
<manifest>
${[item('cover.jpg', 'image/jpeg', 'cover-image', ' properties="cover-image"'), item('cover.xhtml', 'application/xhtml+xml', 'cover'), item('story.xhtml', 'application/xhtml+xml', 'story'), item('nav.xhtml', 'application/xhtml+xml', 'nav', ' properties="nav"'), item('toc.ncx', 'application/x-dtbncx+xml', 'ncx'), item('style.css', 'text/css', 'style'),
        ...Array.from({ length: picture }, (_, i) => item(`p${i + 1}.jpg`, 'image/jpeg', `p${i + 1}`))].join('\n')}
</manifest>
<spine toc="ncx" page-progression-direction="${dir}"><itemref idref="cover"/><itemref idref="story"/></spine>
</package>
` },
        { name: 'book/cover.xhtml', data: page('', `<figure class="cover"><img src="cover.jpg" alt="${title}"/></figure>`, ' epub:type="cover"') },
        { name: 'book/story.xhtml', data: page('', `<section epub:type="bodymatter">\n<h1>${title}</h1>\n${under}${words}${note}${maker}\n</section>`) },
        { name: 'book/nav.xhtml', data: page('', `<nav epub:type="toc"><ol><li><a href="story.xhtml">${title}</a></li></ol></nav>`) },
        // Older readers look for this list instead
        { name: 'book/toc.ncx', data: `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="urn:story-menu:${esc(id)}"/></head><docTitle><text>${title}</text></docTitle><navMap><navPoint id="n1" playOrder="1"><navLabel><text>${title}</text></navLabel><content src="story.xhtml"/></navPoint></navMap></ncx>
` },
        { name: 'book/style.css', data: CSS },
    ];
};

/** Kindle does not open WebP, so every picture becomes a JPEG */
const jpegOf = async (picture: Blob): Promise<Blob> => {
    const img = await createImageBitmap(picture), scale = Math.min(1, WIDEST / Math.max(img.width, img.height));
    const [canvas, ctx] = canvasOf(img.width * scale, img.height * scale, '#FFFFFF', 1);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    return toJpeg(canvas);
};

export const makeEpub = async (id: string, story: PublicStory, file: GetFile): Promise<Blob> => {
    await lettersReady(story);
    const [cover, ctx] = canvasOf(COVER_W, COVER_H, story.front ? NIGHT : '#FFFFFF', WIDEST / COVER_W);
    await paintCover(ctx, story, file, COVER_W, COVER_H);
    const files: { name: string; data: Blob | string }[] = [{ name: 'mimetype', data: 'application/epub+zip' }, ...epubTexts({ id, story, made: new Date() }), { name: 'book/cover.jpg', data: await toJpeg(cover) }];
    let n = 0;
    for (const b of story.prose!.blocks) if (b.kind === 'picture') files.push({ name: `book/p${++n}.jpg`, data: await jpegOf(await file(b.picture!)) });
    return zip(files, 'application/epub+zip');
};
