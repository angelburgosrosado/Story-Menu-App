/** The rules of a story, with no screen, storage or network in them. */
import { isCartoonOnly, libraryWith, personById, personNamed, portraitFor, PublicPerson, SATIRE_LOOK, SATIRE_STYLE } from '../publicPeople';
import { publicCredit } from './credit';
import type { Heads, Spot, Words } from './lettering';
import { newsOf, passes, publicNews } from './news';
import type { Area, Block, CastMember, CoverKind, Covers, Head, MadeFrom, Panel, Path, Photo, Place, PublicBlock, PublicCover, PublicPanel, PublicProse, PublicStory, ReaderChoice, SetAside, Shot, Side, Sighting, Step, Story, StoryLength, Time, TitleStyle } from './types';

export const SHOTS: Record<Shot, string> = {
    wide: 'Wide', medium: 'Medium', 'close-up': 'Close', full: 'Full figure',
    'over-the-shoulder': 'Over the shoulder', 'high-angle': 'From above', 'low-angle': 'From below',
};
export const SIDES: Side[] = ['left', 'center', 'right'];
export const SIDE_NAMES: Record<Side, string> = { left: 'Left', center: 'Middle', right: 'Right' };
export const TIMES: Record<Time, string> = { day: 'Day', evening: 'Evening', night: 'Night' };
/** What the artist is told for each picture style. Names are saved with stories, so change the words but keep the names. */
export const ART_STYLES: Record<string, string> = {
    'Modern editorial': 'contemporary magazine illustration, bold simplified geometric shapes, long elegant figures, no outlines, fine airbrushed grain in the shadows, dramatic scale, generous empty space',
    'Painted 3D': 'modern stylized 3D animation, hand-painted brush texture on every surface, angular expressive faces, graphic shadow shapes, saturated complementary light, visible brush marks in the background, energetic camera',
    'Cinematic light': 'cinematic digital painting, key frame from an animated feature for adults, believable proportions, one strong light source, colored rim light, haze, rich contrast, crisp faces, clearly painted and not a photograph',
    'Clay and knit': 'handmade stop-motion miniature, matte clay figures with fingerprints, real knitted and felt fabrics, tiny built set, soft studio light, shallow depth of field, refined modern colors',
    'Bold ink print': 'contemporary risograph art print, three overlapping spot inks in fluorescent pink, deep blue and yellow, visible paper grain, bold silhouettes, no outlines, ink runs off all four edges with no paper border',
    'Bold ink and flat color': 'comic book illustration, bold clean ink outlines, flat bright colors',
    'Soft watercolor': 'loose watercolor storybook, wet pale washes bleeding at the edges, visible white paper, thin pencil lines, simple gentle faces',
    'Color anime': 'hand-drawn color anime film, clean line art, soft cel shading, lush painted background',
    'Black and white manga': 'black and white manga, crisp ink lines, gray screentone dots, strong shadow shapes, strictly black, white and gray with no color at all',
    '3D cartoon film': '3D animated family film, soft rounded shapes, detailed materials, warm cinematic light',
    'Classic newspaper strip': 'classic newspaper comic strip, simple rounded ink shapes, limited color palette',
    'Painted graphic novel': 'painted graphic novel, thick visible brush strokes, loose gouache, bold color blocks, dramatic light and deep shadow, no outlines',
    'Vintage superhero': '1960s comic book print, large visible halftone dots, thick black ink, only flat red, yellow, blue and black',
    'Realistic comic': 'realistic comic art, lifelike proportions and faces, detailed ink cross-hatching, muted natural color',
    'Noir ink': 'noir comic, pure black and white ink, huge solid black shadows, hard light, no gray and no color except one small accent of red',
    'Cut paper': 'cut-paper collage, flat simple shapes cut from colored construction paper, layered with drop shadows, no drawn lines, no realistic detail',
    'Block world': '3D world built entirely from cubes, blocky characters and scenery, low-resolution square textures',
    'Pixel art': '16-bit pixel art, crisp square pixels, limited palette, no smoothing',
    'Retro science fiction': '1970s science fiction poster, airbrushed gradients, heavy film grain, only teal, orange, cream and black, graphic shapes',
    'Simple lines': 'minimalist line drawing, very few clean lines, two flat colors, a lot of empty white space',
};
export const DEFAULT_STYLE = 'Bold ink and flat color';
/** What someone can choose to make. A picture book is kept as a short story with pages. */
export type Format = 'story' | 'picture-book' | 'comic' | 'news';
/** The look a story starts with. Pictures between paragraphs suit flat shapes and paint better than comic ink. */
const styleFor = (format: Format | undefined): string => format === 'story' || format === 'news' ? 'Modern editorial' : format === 'picture-book' ? 'Soft watercolor' : DEFAULT_STYLE;
export const formatOf = (s: Pick<Story, 'format' | 'pictureBook'>): Format => s.format === 'news' ? 'news' : s.format !== 'story' ? 'comic' : s.pictureBook ? 'picture-book' : 'story';
/** Turns a story into another format. A picture style somebody chose stays, and a starting style makes way for the other one. */
export const inFormat = ({ pictureBook, ...s }: Story, format: Format): Story => ({
    ...s, format: format === 'picture-book' ? 'story' : format, ...(format === 'picture-book' && { pictureBook: true }),
    artStyle: s.artStyle === styleFor(formatOf({ ...s, pictureBook })) ? styleFor(format) : s.artStyle,
});

/** Choices that may be left open. The first option of each list on screen is "any". */
export const COLORS: Record<string, string> = {
    'Bright': 'bright, saturated colors', 'Soft pastels': 'soft pastel colors', 'Warm': 'warm golden and red colors', 'Cool': 'cool blue and green colors',
    'Muted': 'muted, earthy colors', 'Neon at night': 'dark scenes lit by neon pink and cyan', 'Black and white': 'black, white and gray only, no color at all',
};
export const GENRES = ['Adventure', 'Superhero', 'Mystery', 'Science fiction', 'Fantasy', 'Spooky', 'Comedy', 'History', 'Everyday life', 'After the end', 'True story'];
export const MOODS = ['Action-packed', 'Funny', 'Warm and wholesome', 'Thoughtful', 'Dramatic', 'Mysterious', 'Quippy'];
export const READERS: Record<string, string> = {
    'Teenagers': 'Teenagers.', 'Grown-ups': 'Grown-ups.',
};
/** No longer offered. Stories that were made for them keep their choice until it is changed. */
export const OLD_READERS: Record<string, string> = {
    'Young children': 'Young children, simple short sentences.', 'Older children': 'Children of 8 to 12.',
};

/** Styles that only work in their own colors, so the color choice does not apply to them */
export const OWN_COLORS = ['Black and white manga', 'Noir ink', 'Vintage superhero', 'Retro science fiction', 'Simple lines', 'Bold ink print'];
/** The colors a style has until someone picks others */
const FIRST_COLORS: Record<string, string> = {
    'Modern editorial': 'mostly ultramarine, coral, warm cream and near-black', 'Cinematic light': 'deep teal and amber',
};

/** Someone in the cast is only ever drawn as a satire cartoon, so the whole story is drawn that way. The style that was picked comes back when they leave. */
export const isSatire = (s: { cast?: CastMember[] }): boolean => !!s.cast?.some(c => isCartoonOnly(c.figure));
export const styleOf = (s: { artStyle: string; cast?: CastMember[] }): string => isSatire(s) ? SATIRE_STYLE : s.artStyle;

/** Style and colors in one line for the artist */
export const artDirection = (story: Pick<Story, 'artStyle' | 'colors'> & { cast?: CastMember[] }): string =>
{
    if (isSatire(story)) return SATIRE_LOOK;
    const { artStyle, colors } = story;
    const palette = (!OWN_COLORS.includes(artStyle) && COLORS[colors || '']) || FIRST_COLORS[artStyle];
    return [ART_STYLES[artStyle] || ART_STYLES[DEFAULT_STYLE], palette && `Colors: ${palette}`].filter(Boolean).join('. ');
};
/** Who the story is for. The rule about children comes first, so nothing can push it out. */
export const audienceFor = ({ cast, readers }: Pick<Story, 'cast' | 'readers'>): string =>
    [cast.some(c => c.under18) && 'Some characters are children, so keep every scene safe and wholesome.', readers && { ...OLD_READERS, ...READERS }[readers]].filter(Boolean).join(' ');

export const PANEL_COUNTS = [4, 6, 8, 12, 16, 24];
/** How long a short story can be, and how many pictures go in it besides the cover */
export const LENGTHS: Record<StoryLength, { name: string; words: number; pictures: number }> = {
    quick: { name: 'Quick read', words: 700, pictures: 3 }, short: { name: 'Full story', words: 1500, pictures: 5 }, long: { name: 'Long read', words: 3000, pictures: 8 },
};
/** The same three sizes for a picture book, which has one picture on every page (PAGES in ai/prose.ts) */
export const BOOK_LENGTHS: typeof LENGTHS = {
    quick: { name: '8 pages', words: 250, pictures: 8 }, short: { name: '12 pages', words: 400, pictures: 12 }, long: { name: '16 pages', words: 550, pictures: 16 },
};
type Sized = Pick<Story, 'length' | 'pictureBook'>;
export const lengthsOf = (s: Sized) => s.pictureBook ? BOOK_LENGTHS : LENGTHS;
/** The one that is chosen. Every page of a picture book is a picture to pay for, so it starts with the smallest. */
export const lengthId = (s: Sized): StoryLength => s.length && s.length in LENGTHS ? s.length : s.pictureBook ? 'quick' : 'short';
export const lengthOf = (s: Sized) => lengthsOf(s)[lengthId(s)];
export const isShortStory = (s: Pick<Story, 'format'>): boolean => s.format === 'story';
export const isNews = (s: Pick<Story, 'format'>): boolean => s.format === 'news';
/** What to call it on screen */
export const nameOf = (s: Pick<Story, 'format'>): 'story' | 'comic' | 'news short' => isNews(s) ? 'news short' : isShortStory(s) ? 'story' : 'comic';
export const TITLE_STYLES: Record<TitleStyle, string> = { modern: 'Modern', elegant: 'Elegant', round: 'Playful', bold: 'Bold', old: 'Old tale' };
const TITLE_FOR: Record<string, TitleStyle> = {
    Adventure: 'bold', Superhero: 'bold', 'Science fiction': 'bold', 'After the end': 'bold', Comedy: 'round', Fantasy: 'old', Spooky: 'old',
};
/** The picture styles that start with modern lettering. Stories in the older styles keep the letters they had. */
const MODERN = ['Modern editorial', 'Painted 3D', 'Cinematic light', 'Clay and knit', 'Bold ink print'];
/** The lettering someone picked, or one that suits the pictures or the kind of story */
export const titleStyleOf = (s: Pick<Story, 'titleStyle' | 'genre' | 'mood'> & { artStyle?: string }): TitleStyle =>
    s.titleStyle && s.titleStyle in TITLE_STYLES ? s.titleStyle : MODERN.includes(s.artStyle || '') ? 'modern' : TITLE_FOR[s.genre || ''] || (s.mood === 'Funny' ? 'round' : 'elegant');
export const MAX_PHOTOS = 8;
const MAX_REFERENCES = 9;

export const newId = (): string => crypto.randomUUID();

export const newStory = (format?: Story['format']): Story => ({
    id: newId(), ...(format && { format }), title: '', premise: '', minors: null, language: 'en-US', readIn: 'en-US', readAloud: false,
    artStyle: styleFor(format), colors: '', genre: '', mood: '', readers: '', panelCount: 6, photos: [], cast: [], places: [], panels: [], translations: {},
});

const drawn = { photos: [], sheet: null, previous: null, fromPhoto: false, kept: false };
export const newMember = (over: Partial<CastMember> = {}): CastMember => ({ ...drawn, id: newId(), name: '', description: '', under18: false, ...over });
export const newPlace = (over: Partial<Place> = {}): Place => ({ ...drawn, id: newId(), name: '', description: '', landmarks: [], ...over });
export const newPanel = (over: Partial<Panel> = {}): Panel => ({
    id: newId(), placeId: '', shot: 'medium', time: 'day', characters: [], action: '', caption: '', dialogue: [],
    picture: null, previous: null, drawnFrom: null, fromPhoto: false, kept: false, narration: null, ...over,
});

export const isEmpty = (s: Story) => !s.photos.length && !s.premise.trim() && !s.cast.length && !s.places.length && !s.panels.length && !s.prose?.length;

export const replaceIn = <T extends { id: string }>(items: T[], id: string, change: Partial<NoInfer<T>>): T[] =>
    items.map(item => item.id === id ? { ...item, ...change } : item);

// ── Photos of children ──────────────────────────────────────────────────────
// A photo with anyone under 18 in it is held back whole, whoever else is in it. When in doubt, it is held back.

const hasPhoto = (c: CastMember, id: string) => c.photos.includes(id) || !!c.seen?.some(s => s.photo === id);
/** Someone in the cast who is under 18 is in this photo, whatever else was said about it */
export const childInPhoto = (s: Story, id: string): boolean => s.cast.some(c => c.under18 && hasPhoto(c, id));
const isHeld = (s: Story, photo: Photo): boolean => !(photo.adults ?? s.minors === false) || childInPhoto(s, photo.id);
/** May any AI service see this photo? Only when everyone in it is known to be 18 or over. */
export const maySend = (s: Story, id: string): boolean => s.photos.some(p => p.id === id && !isHeld(s, p));
export const heldPhotos = (s: Story): Photo[] => s.photos.filter(p => isHeld(s, p));
/** Some photos still need an answer about who is in them */
export const needsAnswer = (s: Story): boolean => s.minors === null && s.photos.some(p => p.on && p.adults === undefined);

/** Changing a no to a yes asks about every photo again */
export const answerMinors = (s: Story, minors: boolean): Story => s.minors === minors ? s
    : { ...s, minors, photos: s.minors === null && minors ? s.photos : s.photos.map(({ adults: _, ...p }) => p) };
/** A no was about the photos that were there, so a new one is asked about again */
export const addPhoto = (s: Story, photo: Photo): Story => s.minors === false && photo.adults === undefined
    ? { ...s, minors: null, photos: [...s.photos.map(p => ({ ...p, adults: !isHeld(s, p) })), photo] }
    : { ...s, minors: s.minors === null && [...s.photos, photo].every(p => p.adults) ? false : s.minors, photos: [...s.photos, photo] };
/** What is known about each photo on its own, so that an answer given on another device doesn't reach these */
const settlePhotos = (s: Story): Photo[] => s.photos.map(p => s.minors === null && p.adults === undefined ? p : { ...p, adults: !isHeld(s, p) });
/** Someone under 18 turned out to be in these photos. What is known about the others stays. */
export const holdBack = (s: Story, ids: string[]): Story =>
    ({ ...s, minors: true, photos: s.photos.map(p => ({ ...p, adults: !ids.includes(p.id) && !isHeld(s, p) })) });
export const markChild = (s: Story, id: string, under18: boolean): Story => {
    const photos = s.photos.filter(p => s.cast.some(c => c.id === id && hasPhoto(c, p.id))).map(p => p.id);
    return { ...(under18 && photos.length ? holdBack(s, photos) : s), cast: replaceIn<CastMember>(s.cast, id, { under18 }) };
};

/** Does a drawing go back to a photo of someone under 18? Asked again each time, because answers can change after it was drawn. */
export const fromChildPhoto = (s: Story, drawing: { fromPhoto: boolean; madeFrom?: MadeFrom }): boolean => {
    if (!drawing.fromPhoto) return false;
    const { madeFrom } = drawing;
    if (!madeFrom) return !!s.minors || s.cast.some(c => c.under18 && (c.fromPhoto || c.photos.length > 0));
    return madeFrom.child || madeFrom.ids.some(id => s.cast.some(c => c.id === id && c.under18) || s.photos.some(p => p.id === id && isHeld(s, p)));
};
type Drawing = { fromPhoto: boolean; madeFrom?: MadeFrom };
/** What leaves this device about where a drawing came from: whether a child was in the photos, and never which photos */
const withoutPhotos = <T extends Drawing>(s: Story, drawing: T): T =>
    drawing.madeFrom ? { ...drawing, madeFrom: { ids: drawing.madeFrom.ids.filter(id => s.cast.some(c => c.id === id)), child: fromChildPhoto(s, drawing) } } : drawing;
/** Writes down which drawings go back to a child before the photo or the person that says so is gone */
const settle = (s: Story): Story => {
    const one = <T extends Drawing>(d: T): T => d.madeFrom && !d.madeFrom.child && fromChildPhoto(s, d) ? { ...d, madeFrom: { ...d.madeFrom, child: true } } : d;
    const all = <T extends Drawing & { previous: SetAside | null }>(d: T): T => ({ ...one(d), previous: d.previous && one(d.previous) });
    return { ...mapPanels(s, all), cast: s.cast.map(c => ({ ...all(c), ...(c.reused && { reused: one(c.reused) }) })), places: s.places.map(all) };
};
export const removePhoto = (s: Story, id: string): Story => ({ ...settle(s), photos: s.photos.filter(p => p.id !== id) });

// ── Covers ──────────────────────────────────────────────────────────────────

export const COVERS: Record<CoverKind, string> = { front: 'Front cover', back: 'Back cover' };
export const isCover = (id: string): id is CoverKind => id === 'front' || id === 'back';

/** The covers of a story, or a first plan for them when it has none yet */
export const coversOf = (s: Story): Covers => s.covers || {
    front: newPanel({
        id: 'front', shot: 'full', placeId: s.places[0]?.id || '', characters: s.cast.slice(0, 3).map((c, i) => ({ id: c.id, side: (['left', 'right', 'center'] as const)[i] })),
        action: s.premise.trim() ? `The moment that sums up the story: ${s.premise.trim().slice(0, 400)}` : '',
    }),
    back: newPanel({ id: 'back', shot: 'wide', placeId: s.places[0]?.id || '', action: 'The place, quiet and empty, after the story.' }),
};
export const findPanel = (s: Story, id: string): Panel | undefined => isCover(id) ? coversOf(s)[id] : s.panels.find(p => p.id === id);
/** Changes one panel or cover */
export const changePanel = (s: Story, id: string, change: (panel: Panel) => Panel): Story => {
    if (!isCover(id)) return { ...s, panels: s.panels.map(p => p.id === id ? change(p) : p) };
    const covers = coversOf(s);
    return { ...s, covers: { ...covers, [id]: change(covers[id]) } };
};
const mapPanels = (s: Story, change: (panel: Panel) => Panel): Story =>
    ({ ...s, panels: s.panels.map(change), ...(s.covers && { covers: { front: change(s.covers.front), back: change(s.covers.back) } }) });
/** Every panel, and the covers after them */
const drawnParts = (s: Story): Panel[] => s.covers ? [...s.panels, s.covers.front, s.covers.back] : s.panels;

/** How big the title is, as a share of the cover's width, so long titles still fit */
export const coverTitleSize = (title: string): number => {
    const letter = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(title) ? 1 : 0.74;
    const longest = letter === 1 ? 1 : Math.max(1, ...title.split(/\s+/).map(w => w.length));
    return Math.min(0.16, 0.9 / (longest * letter), Math.sqrt(0.36 / (Math.max(1, title.length) * letter)));
};

// ── The reader's choice ─────────────────────────────────────────────────────
// New stories have one ending. This keeps comics that were made with two working.

export const PATHS: Path[] = ['a', 'b'];
/** The parts of a story that are read in one go: everything before the choice, then each path */
export const sectionsOf = <T extends { path?: Path }>(panels: T[]): { path?: Path; panels: T[] }[] =>
    [undefined, ...PATHS].map(path => ({ path, panels: panels.filter(p => p.path === path) })).filter(s => s.panels.length);
/** The panel a reader saw just before this one, whichever way the story went */
const panelBefore = (panels: Panel[], index: number): number => {
    const path = panels[index]?.path;
    for (let i = index - 1; i >= 0; i--) if (!panels[i].path || panels[i].path === path) return i;
    return -1;
};
/** Every part of a story with a choice needs a panel, or the choice leads nowhere */
export const canDelete = (s: Story, panel: Panel): boolean => !s.choice || s.panels.filter(p => p.path === panel.path).length > 1;
/** The drawn panels, as readers get them. Until every part has a drawing, the story stops before the choice. */
export const readable = (s: Story): { panels: Panel[]; choice: ReaderChoice | null } => {
    const panels = (Array.isArray(s.panels) ? s.panels : []).filter(p => p?.picture);
    if (s.choice && [undefined, ...PATHS].every(path => panels.some(p => p.path === path))) return { panels, choice: choiceWords(s) };
    return { panels: panels.filter(p => !p.path), choice: null };
};
const originalChoice = (c: ReaderChoice) => JSON.stringify([c.question, c.options?.a, c.options?.b]);
/** The question and the two answers in the language the story is read in */
export const choiceWords = (s: Story): ReaderChoice | null => {
    const t = s.readIn !== s.language ? s.translations?.[s.readIn]?.choice : undefined;
    return s.choice && t?.from === originalChoice(s.choice) ? t.words : s.choice || null;
};

// ── Characters from earlier comics ──────────────────────────────────────────

/** What is known about one of someone's comics when looking for its characters */
export interface CastSource { id: string; title: string; artStyle: string; minors: boolean | null; updatedAt: number; cast: CastMember[] }
/** One of this device's comics as a source. Which photos were of children is worked out here, while they are at hand. */
export const castSource = (story: Story, updatedAt: number): CastSource =>
    ({ id: story.id, title: story.title, artStyle: styleOf(story), minors: story.minors, updatedAt, cast: (story.cast || []).map(c => withoutPhotos(story, c)) });
export interface Character { key: string; comic: string; title: string; artStyle: string; minors: boolean; member: CastMember }

const originOf = (c: CastMember) => c.reused?.id || c.id;
/** Everyone who has been drawn, once each, as they looked last */
export const collectCharacters = (sources: CastSource[]): Character[] => {
    const found = new Map<string, Character>();
    for (const s of [...sources].sort((a, b) => b.updatedAt - a.updatedAt)) for (const member of s.cast || []) {
        const key = originOf(member);
        // Public people are in their own library
        if (!member.figure && member.sheet && member.name?.trim() && !found.has(key)) found.set(key, { key, comic: s.id, title: s.title, artStyle: s.artStyle, minors: !!s.minors, member });
    }
    return [...found.values()];
};
export const hasCharacter = (s: Story, key: string): boolean => s.cast.some(c => originOf(c) === key);

/** Adds someone from an earlier comic, with their drawing already copied into this one as `file` */
export const addCharacter = (s: Story, { key, title, artStyle, minors, member }: Character, file: string): Story => {
    if (hasCharacter(s, key)) return s;
    const id = newId();
    const look = { fromPhoto: member.fromPhoto, ...(member.fromPhoto && { madeFrom: { ids: [id], child: member.under18 || (member.madeFrom ? member.madeFrom.child : minors) } }) };
    return { ...s, cast: [...s.cast, newMember({ id, name: member.name, description: member.description, under18: member.under18, sheet: file, ...look, reused: { id: key, title, file, artStyle, ...look } })] };
};
// ── Public people ───────────────────────────────────────────────────────────

const figureKey = (person: PublicPerson) => `public-${person.id}`;
export const hasPerson = (s: Story, person: PublicPerson): boolean => hasCharacter(s, figureKey(person));
/** The library portrait that suits the story best, so it is redrawn only when it has to be */
export const portraitIn = (s: Story, person: PublicPerson) => portraitFor(person.id, isSatire(s));
const asPerson = (member: CastMember, person: PublicPerson, file: string, artStyle: string): CastMember => ({
    ...member, name: person.name, description: person.look, under18: false, figure: person.id, sheet: file, fromPhoto: false, madeFrom: undefined,
    reused: { id: figureKey(person), title: '', file, artStyle, fromPhoto: false },
});
/** Puts someone from the library in the story, with their portrait already copied into it as `file` */
export const addPerson = (s: Story, person: PublicPerson, file: string, artStyle = portraitIn(s, person).artStyle): Story =>
    hasPerson(s, person) ? s : { ...s, cast: [...s.cast, asPerson(newMember(), person, file, artStyle)] };
/** Who in the cast is in the library but was only described in words so far */
export const unportrayed = (s: Story, cartoons = false): { id: string; person: PublicPerson }[] => s.cast.flatMap(c => {
    const person = !c.figure && !c.sheet && !c.photos.length && !c.under18 && personNamed(c.name);
    return person && libraryWith(cartoons).includes(person) && !hasPerson(s, person) ? [{ id: c.id, person }] : [];
});
export const portray = (s: Story, id: string, person: PublicPerson, file: string, artStyle = portraitIn(s, person).artStyle): Story =>
    hasPerson(s, person) ? s : { ...s, cast: s.cast.map(c => c.id === id ? asPerson(c, person, file, artStyle) : c) };
/** Library ids of the public people among these, also of those whose name was typed by hand */
export const figuresIn = (cast: CastMember[]): string[] => [...new Set(list(cast).flatMap((c: CastMember) => (personById(c?.figure) || personNamed(String(c?.name || '')))?.id || []))];
/** Readers are always told that it is fiction when someone from the library is in it */
export const mustSayFiction = (s: Story): boolean => figuresIn(s.cast).length > 0;
export const saysFiction = (s: Story): boolean => s.realPeople === true || mustSayFiction(s);

/** Someone still shown the way they were drawn in an earlier comic, in another style than this one */
export const inOldStyle = (s: Story, item: CastMember | Place): boolean =>
    'reused' in item && !!item.reused && item.sheet === item.reused.file && item.reused.artStyle !== styleOf(s);
/** In a short story, places are described in words, so nobody pays for a drawing that isn't in it */
export const needsDrawing = (s: Story, item: CastMember | Place): boolean => (isShortStory(s) && 'landmarks' in item) ? false : !item.sheet || (!item.kept && inOldStyle(s, item));

// ── Photos to cast ──────────────────────────────────────────────────────────

/** Turns a reading of the photos into cast and places. `sent` are the photos in the order they were sent. */
export const applyReading = (story: Story, reading: any, sent: Photo[]): Story => {
    const ids = (numbers: number[]) => numbers.map(n => sent[n - 1]?.id).filter(Boolean);
    const people = (reading.people || []) as any[];
    const children = people.filter(p => p.looksUnder18).map(p => ids([...(p.photos || []), ...((p.seen || []) as any[]).map(s => s.photo)]));
    // A guess can hold photos back, but never let go of one. A child who can't be placed holds back everything that was read.
    const before = settle(story);
    const known = children.length ? holdBack(before, children.some(c => !c.length) ? sent.map(p => p.id) : children.flat()) : before;
    return {
        ...known,
        cast: [...known.cast.filter(c => c.reused), ...people.map(p => newMember({ description: p.description, under18: !!p.looksUnder18, photos: ids(p.photos),
            seen: ((p.seen || []) as any[]).flatMap(s => ids([s.photo]).map(photo => ({ ...s, photo }))) }))],
        places: ((reading.places || []) as any[]).map(p => newPlace({ name: p.name, description: p.description, landmarks: p.landmarks, photos: ids(p.photos) })),
        photos: known.photos.map(photo => {
            const at = sent.findIndex(s => s.id === photo.id);
            return at < 0 ? photo : { ...photo, label: reading.photos?.[at]?.summary || photo.label };
        }),
    };
};

/** Gives someone, or a place, a photo that was added for them. It takes the place of the photos they had. `person` is who they are in it, when that is known. */
export const attachPhoto = (story: Story, kind: 'cast' | 'places', id: string, photo: Photo, person?: any): Story => {
    const s = addPhoto(story, photo);
    if (kind === 'places') return { ...s, places: replaceIn<Place>(s.places, id, { photos: [photo.id] }) };
    return { ...s, cast: s.cast.map(c => c.id !== id ? c : {
        ...c, photos: [photo.id], description: c.description.trim() ? c.description : person?.description || '',
        seen: ((person?.seen || []) as any[]).map(({ head, body }) => ({ photo: photo.id, head, body })),
    }) };
};
/** There is a photo the drawing was not made from yet */
export const photoWaiting = (s: Story, item: CastMember | Place): boolean => {
    const usable = item.photos.filter(id => maySend(s, id));
    return !!item.sheet && usable.length > 0 && !(item.madeFrom ? usable.some(id => item.madeFrom!.ids.includes(id)) : item.fromPhoto);
};

/** Turns cast and places suggested from the idea into ones that can be edited and drawn. What the person added meanwhile stays.
    `known` says the cast was sent along, so the people suggested come on top of it. */
export const applySuggestion = (story: Story, suggestion: any, known = false): Story => ({
    ...story,
    cast: story.cast.length && !known ? story.cast : [...story.cast, ...((suggestion.people || []) as any[])
        .filter(p => !story.cast.some(c => c.name.trim().toLowerCase() === String(p.name).trim().toLowerCase()))
        .map(p => newMember({ name: p.name, description: p.description, under18: !!p.under18 }))],
    places: story.places.length ? story.places : ((suggestion.places || []) as any[]).map(p => newPlace({ name: p.name, description: p.description, landmarks: p.landmarks })),
});

/** Pictures a story needs: every panel, and one reference drawing for each person and place that has none. A short story has a cover too. */
export const picturesNeeded = (s: Story): number => (isShortStory(s) ? (s.prose?.length ? s.panels.length : lengthOf(s).pictures) + 1 : s.panels.length || s.panelCount) + (s.cast.length ? s.cast.filter(c => needsDrawing(s, c)).length : 2) + (isShortStory(s) ? 0 : s.places.length || 1);

/** Works for languages written without spaces too */
export const countWords = (text: string): number => {
    const letters = text.match(/[\u3040-\u30ff\u3400-\u9fff]/g)?.length || 0;
    return Math.round(letters / 2) + (text.replace(/[\u3040-\u30ff\u3400-\u9fff]/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}’'-]*/gu)?.length || 0);
};
export const wordsIn = (s: Story): number => (s.prose || []).reduce((sum, b) => sum + (b.kind === 'text' || b.kind === 'line' ? countWords(b.text) : 0), 0);

/** Where someone left off, and how to say it */
export const progressOf = (s: Story): { step: Step; text: string } => {
    const drawn = s.panels.filter(p => p.picture).length;
    if (isNews(s)) {
        const { cards, found } = newsOf(s);
        return passes(s) && drawn ? { step: 'share', text: 'Finished, 4 cards' } : cards ? { step: 'cards', text: 'Cards written' } : found ? { step: 'facts', text: 'Facts found' } : { step: 'topic', text: 'Choosing the news' };
    }
    if (isShortStory(s) && s.prose?.length) {
        const words = `${wordsIn(s).toLocaleString('en-US')} words`;
        return drawn === s.panels.length && s.covers?.front.picture ? { step: 'share', text: `Finished, ${words}` } : { step: 'write', text: drawn ? `${words}, ${drawn} of ${s.panels.length} pictures drawn` : words };
    }
    if (s.panels.length && drawn === s.panels.length) return { step: 'share', text: `Finished, ${drawn} panels` };
    if (drawn) return { step: 'draw', text: `${drawn} of ${s.panels.length} panels drawn` };
    if (s.panels.length) return { step: 'board', text: 'Storyboard planned' };
    if (s.cast.length || s.places.length) return { step: 'cast', text: 'Choosing the cast' };
    return { step: 'photos', text: 'Just started' };
};
/** The picture that stands for a story in a list */
export const coverOf = (s: Story): { file: string; kind: 'drawing' | 'photo' } | null => {
    const drawing = s.covers?.front.picture || s.panels.find(p => p.picture)?.picture || [...s.cast, ...s.places].find(x => x.sheet)?.sheet;
    if (drawing) return { file: drawing, kind: 'drawing' };
    return s.photos[0] ? { file: s.photos[0].id, kind: 'photo' } : null;
};

/** What still has to be filled in before the story can be planned, or null */
export const missingForPlan = (s: Story): string | null => {
    if (!s.premise.trim()) return 'Say what happens in the story first.';
    if (!s.cast.length) return 'Add at least one person or animal.';
    if (!s.places.length) return 'Add at least one place.';
    if (s.cast.some(c => !c.name.trim())) return 'Give everyone in the cast a name.';
    if (s.cast.some(c => !c.description.trim())) return 'Say what everyone in the cast looks like.';
    if (s.places.some(p => !p.name.trim() && !p.description.trim())) return 'Give every place a name or a description.';
    return null;
};

export const applyStoryboard = (story: Story, board: any): Story => ({
    ...story,
    title: board.title || story.title,
    translations: {},
    readIn: story.language,
    choice: undefined,
    panels: (board.panels as any[]).map(p => newPanel({
        placeId: p.placeId, shot: p.shot, time: p.time, characters: p.characters, action: p.action, caption: p.caption, dialogue: p.dialogue,
    })),
    covers: board.covers && {
        front: newPanel({ id: 'front', shot: 'full', placeId: board.covers.front.placeId, characters: board.covers.front.characters, action: board.covers.front.action }),
        back: newPanel({ id: 'back', shot: 'wide', placeId: board.covers.back.placeId, action: board.covers.back.action, caption: board.covers.back.words }),
    },
});

// ── Storyboard ──────────────────────────────────────────────────────────────

/** Moves someone to a side, or out of the panel with null. Their speech goes with them. */
export const placeCharacter = (panel: Panel, id: string, side: Side | null): Panel => ({
    ...panel,
    characters: side === null ? panel.characters.filter(c => c.id !== id)
        : panel.characters.some(c => c.id === id) ? panel.characters.map(c => c.id === id ? { ...c, side } : c)
            : [...panel.characters, { id, side }],
    dialogue: side === null ? panel.dialogue.filter(d => d.characterId !== id) : panel.dialogue,
});

export const movePanel = (panels: Panel[], id: string, by: -1 | 1): Panel[] => {
    const from = panels.findIndex(p => p.id === id);
    const to = from + by;
    if (from < 0 || !panels[to] || panels[to].path !== panels[from].path) return panels;
    const next = [...panels];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
};

/** A new panel in the same scene as the one before it, so nobody jumps */
export const addPanelAfter = (panels: Panel[], id: string): { panels: Panel[]; added: string } => {
    const at = panels.findIndex(p => p.id === id);
    const before = panels[at];
    const panel = newPanel(before && { ...(before.path && { path: before.path }), placeId: before.placeId, time: before.time, characters: before.characters });
    return { panels: [...panels.slice(0, at + 1), panel, ...panels.slice(at + 1)], added: panel.id };
};

/** Puts a new drawing in place and sets the old one aside */
export const newSheet = <T extends CastMember | Place>(item: T, sheet: string, fromPhoto: boolean, madeFrom?: MadeFrom): T =>
    ({ ...item, sheet, fromPhoto, madeFrom, kept: false, previous: item.sheet ? { file: item.sheet, fromPhoto: item.fromPhoto, drawnFrom: null, ...(item.madeFrom && { madeFrom: item.madeFrom }) } : null });
export const newPicture = (panel: Panel, picture: string, fromPhoto: boolean, drawnFrom: string | null, madeFrom?: MadeFrom): Panel =>
    ({ ...panel, picture, fromPhoto, madeFrom, drawnFrom, kept: false, previous: panel.picture ? { file: panel.picture, fromPhoto: panel.fromPhoto, drawnFrom: panel.drawnFrom, ...(panel.madeFrom && { madeFrom: panel.madeFrom }) } : null });

/** Takes a person or place out of the story without leaving panels that point at nothing */
export const removeMember = (s: Story, id: string): Story => ({
    ...mapPanels(settle(s), p => placeCharacter(p, id, null)), cast: settle(s).cast.filter(c => c.id !== id),
});
export const removePlace = (s: Story, id: string): Story => {
    const places = s.places.filter(p => p.id !== id);
    return { ...mapPanels(s, p => p.placeId === id ? { ...p, placeId: places[0]?.id || '' } : p), places };
};

export interface Warning { text: string; fix?: { label: string; apply: (s: Story) => Story } }

const TIME_CAPTIONS: Record<Time, string> = { day: 'The next day.', evening: 'That evening.', night: 'That night.' };

/** Things a reader would trip over between one panel and the next */
export const warningsFor = (story: Story, index: number): Warning[] => {
    const last = panelBefore(story.panels, index);
    const [before, panel] = [story.panels[last], story.panels[index]];
    if (!before || !panel) return [];
    const warnings: Warning[] = [];
    const change = (over: Partial<Panel>) => (s: Story): Story => ({ ...s, panels: replaceIn(s.panels, panel.id, over) });
    // Ready-made captions are English, so they are only offered for stories in English
    const captionFix = (caption: string) => story.language.startsWith('en') ? { label: `Add “${caption.replace(/\.$/, '')}”`, apply: change({ caption }) } : undefined;

    if (before.placeId !== panel.placeId) {
        const place = story.places.find(p => p.id === panel.placeId);
        if (!panel.caption.trim() && panel.shot !== 'wide') warnings.push({
            text: `The story moves to ${place?.name || 'a new place'} here. Start with a wide view so readers see where they are.`,
            fix: { label: 'Make it wide', apply: change({ shot: 'wide' }) },
        });
    } else {
        for (const { id, side } of panel.characters) {
            const was = before.characters.find(c => c.id === id)?.side;
            if (!was || was === side || was === 'center' || side === 'center') continue;
            const name = story.cast.find(c => c.id === id)?.name || 'Someone';
            warnings.push({
                text: `${name} is on the ${was} in panel ${last + 1} and on the ${side} in panel ${index + 1}. It may look like a jump.`,
                fix: { label: `Keep ${name} on the ${was}`, apply: change({ characters: placeCharacter(panel, id, was).characters }) },
            });
        }
    }
    if (before.time !== panel.time && !panel.caption.trim()) warnings.push({
        text: `It’s ${before.time} in panel ${last + 1} and ${panel.time} in panel ${index + 1}. Readers may think they missed something.`,
        fix: captionFix(TIME_CAPTIONS[panel.time]),
    });
    return warnings;
};

// ── Drawing ─────────────────────────────────────────────────────────────────

/** Everything about a panel that changes its picture. Words are left out: they sit on top. */
export const planOf = (story: Story, panel: Panel): string => {
    const place = story.places.find(p => p.id === panel.placeId);
    return JSON.stringify([
        panel.shot, panel.time, panel.action.trim(), panel.characters.map(c => `${c.id}:${c.side}`).sort(),
        panel.characters.map(c => story.cast.find(m => m.id === c.id)?.sheet ?? null).sort(), place?.id ?? null, place?.sheet ?? null,
    ]);
};
export const planChanged = (story: Story, panel: Panel): boolean => !!panel.picture && panel.drawnFrom !== planOf(story, panel);

export type AspectRatio = '16:9' | '4:3' | '3:4';
/** Wide panels get a full row, the others stand in pairs. A panel without a partner gets a full row too. */
export const pageRows = <T extends { shot: string }>(panels: T[]): { panels: { panel: T; index: number }[]; ratio: AspectRatio }[] => {
    const rows: { panels: { panel: T; index: number }[]; ratio: AspectRatio }[] = [];
    for (let i = 0; i < panels.length; i++) {
        const pair = panels[i].shot !== 'wide' && panels[i + 1] && panels[i + 1].shot !== 'wide';
        rows.push(pair
            ? { panels: [{ panel: panels[i], index: i }, { panel: panels[i + 1], index: ++i }], ratio: '4:3' }
            : { panels: [{ panel: panels[i], index: i }], ratio: '16:9' });
    }
    return rows;
};
export const ratioOf = (panels: Panel[], id: string): AspectRatio => isCover(id) ? '3:4'
    : pageRows(panels.filter(p => p.path === panels.find(x => x.id === id)?.path)).find(row => row.panels.some(p => p.panel.id === id))?.ratio || '4:3';

export interface ReferencePlan { role: 'character' | 'place' | 'previous-panel' | 'style'; id?: string; name?: string; file: string; fromPhoto: boolean; madeFrom?: MadeFrom }

/** Where someone's face shows best, largest first */
export const bestFaces = (member: CastMember, count: number): Sighting[] =>
    [...member.seen || []].sort((a, b) => b.head.w * b.head.h - a.head.w * a.head.h).slice(0, count);
/** The same area with some room around it, kept inside the picture. The room makes up for a box that is slightly off. */
export const withRoom = ({ x, y, w, h }: Area, room: number): Area => {
    const [left, top] = [Math.max(0, x - w * room), Math.max(0, y - h * room)];
    return { x: left, y: top, w: Math.min(1, x + w * (1 + room)) - left, h: Math.min(1, y + h * (1 + room)) - top };
};
/** Whose real face goes along with a panel. Only people whose sheet came from a photo, as far as there is room beside the other references.
    `minorsOk` says the drawing service is approved for photos of children. */
export const facesFor = (story: Story, panel: Panel, minorsOk = false): { member: CastMember; face: Sighting }[] =>
    panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m?.sheet && m.fromPhoto)
        .flatMap(member => bestFaces({ ...member, seen: member.seen?.filter(s => minorsOk || maySend(story, s.photo)) }, 1).map(face => ({ member, face }))).slice(0, MAX_REFERENCES - referencesFor(story, panel).length);

/** What a panel or cover is drawn from: who is in it, where it is, and the last finished panel in the same place */
export const referencesFor = (story: Story, panel: Panel): ReferencePlan[] => {
    const at = story.panels.findIndex(p => p.id === panel.id);
    const cast = panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m?.sheet);
    const place = story.places.find(p => p.id === panel.placeId);
    const front = panel.id === 'back' && coversOf(story).front;
    // In a picture book the page before is left out: every page came out as nearly the same picture
    const before = isCover(panel.id) || story.pictureBook ? undefined : story.panels.slice(0, at).reverse().find(p => p.picture && p.placeId === panel.placeId && (!p.path || p.path === panel.path));
    const scene: ReferencePlan[] = [
        ...(place?.sheet ? [{ role: 'place' as const, id: place.id, name: place.name, file: place.sheet, fromPhoto: place.fromPhoto, madeFrom: place.madeFrom }] : []),
        ...(before ? [{ role: 'previous-panel' as const, file: before.picture!, fromPhoto: before.fromPhoto, madeFrom: before.madeFrom }] : []),
        // Both covers belong together
        ...(front && front.picture ? [{ role: 'style' as const, file: front.picture, fromPhoto: front.fromPhoto, madeFrom: front.madeFrom }] : []),
    ];
    return [
        ...cast.slice(0, MAX_REFERENCES - scene.length).map(m => ({ role: 'character' as const, id: m.id, name: m.name, file: m.sheet!, fromPhoto: m.fromPhoto, madeFrom: m.madeFrom })),
        ...scene,
    ];
};

/** Extra direction whenever a child is drawn */
export const childNote = (names: string[]): string => names.length
    ? `${names.join(', ')} ${names.length > 1 ? 'are children' : 'is a child'}. Draw them at their real age, fully dressed in everyday clothes, in a safe and wholesome scene.` : '';

export const describePlan = (story: Story, panel: Panel): string => {
    const names = panel.characters.map(c => story.cast.find(m => m.id === c.id)?.name).filter(Boolean);
    return panel.action || [names.join(' and '), story.places.find(p => p.id === panel.placeId)?.name].filter(Boolean).join(', ') || 'Nothing planned yet';
};

// ── Words, translation and reading ──────────────────────────────────────────

const originalWords = (p: Panel) => JSON.stringify([p.caption, p.dialogue.map(d => d.text)]);

/** The words of a panel in the language the story is read in, or the original where there is no current translation */
export const wordsOf = (story: Story, panel: Panel): { caption: string; dialogue: Panel['dialogue'] } => {
    const t = story.readIn !== story.language ? story.translations?.[story.readIn]?.panels?.[panel.id] : undefined;
    if (!t || t.from !== originalWords(panel)) return { caption: panel.caption, dialogue: panel.dialogue };
    return { caption: t.caption, dialogue: panel.dialogue.map((d, i) => ({ ...d, text: t.lines[i] ?? d.text })) };
};

/** Roughly where heads are in a view, for panels nobody has looked at: how wide, how high up and how tall */
const HEAD_GUESS: Partial<Record<Shot, [number, number, number]>> = { wide: [0.14, 0.25, 0.3], full: [0.16, 0.15, 0.3], 'high-angle': [0.16, 0.2, 0.35], 'close-up': [0.44, 0.1, 0.62] };
const HEAD_X: Record<Side, number> = { left: 0.26, center: 0.5, right: 0.74 };
const headsOf = (panel: Panel): { ratio?: number; found: Head[] } => {
    if (panel.picture && panel.heads?.picture === panel.picture) return panel.heads;
    const [w, y, h] = HEAD_GUESS[panel.shot] || [0.28, 0.14, 0.42];
    return { found: panel.characters.map(({ id, side }) => ({ who: id, x: HEAD_X[side] - w / 2, y, w, h })) };
};
/** Words with what is needed to place them: who says what, and the heads to stay off */
export const letteringOf = (panel: Panel, { caption, dialogue }: Pick<Panel, 'caption' | 'dialogue'> = panel): Words & { heads: Heads } => {
    const { ratio, found } = headsOf(panel);
    return {
        caption,
        ...(panel.captionAt && { captionAt: panel.captionAt }),
        ...(panel.held && isPlacedByHand(panel) && { held: panel.held }),
        dialogue: dialogue.map(d => {
            const head = found.findIndex(f => f.who === d.characterId);
            return { side: panel.characters.find(c => c.id === d.characterId)?.side || 'center', text: d.text, ...(head >= 0 && { head }), ...(d.at && { at: d.at }) };
        }),
        heads: { ...(ratio && { ratio }), boxes: found.map(({ x, y, w, h }) => ({ x, y, w, h })) },
    };
};
/** Keeps the caption and the bubbles where the person put them */
export const placeByHand = (panel: Panel, { captionAt, held, dialogue }: Words): Panel =>
    ({ ...panel, captionAt, held, dialogue: panel.dialogue.map((d, i) => ({ ...d, at: dialogue[i]?.at })) });
export const isPlacedByHand = (panel: Panel): boolean => !!panel.captionAt || panel.dialogue.some(d => d.at);
/** Lets the app find a place for the words again */
export const placeByApp = ({ captionAt, held, ...panel }: Panel): Panel => ({ ...panel, dialogue: panel.dialogue.map(({ at, ...d }) => d) });
export const titleOf = (story: Story): string => (story.readIn !== story.language && story.translations?.[story.readIn]?.title) || story.title;

export const isTranslated = (story: Story, language: string): boolean => language === story.language
    || drawnParts(story).every(p => (!p.caption.trim() && !p.dialogue.length) || story.translations[language]?.panels[p.id]?.from === originalWords(p))
    && (!story.choice || story.translations[language]?.choice?.from === originalChoice(story.choice));

/** Every line to translate, numbered, so the answer can be put back in place */
export const linesToTranslate = (story: Story): string[] =>
    [story.title || 'Untitled', ...drawnParts(story).flatMap(p => [p.caption, ...p.dialogue.map(d => d.text)]),
        ...(story.choice ? [story.choice.question, story.choice.options.a, story.choice.options.b] : [])].map(l => l.replace(/\s+/g, ' ').trim());

export const numberLines = (lines: string[]): string => lines.map((l, i) => l && `${i + 1}. ${l}`).filter(Boolean).join('\n');

/** Reads numbered lines back. Returns null when any line went missing, so a story is never half translated. */
export const readNumberedLines = (answer: string, lines: string[]): string[] | null => {
    const found = new Map<number, string>();
    for (const line of answer.split('\n')) {
        const match = line.match(/^\s*(\d+)[.)、．:]\s*(.+)$/);
        if (match) found.set(Number(match[1]), match[2].trim());
    }
    const result = lines.map((l, i) => l ? found.get(i + 1) : '');
    return result.every(l => l !== undefined) ? result as string[] : null;
};

export const applyTranslation = (story: Story, language: string, translated: string[]): Story => {
    const rest = translated.slice(1);
    const panels = Object.fromEntries(drawnParts(story).map(p => {
        const caption = rest.shift()!;
        return [p.id, { from: originalWords(p), caption, lines: p.dialogue.map(() => rest.shift()!) }];
    }));
    const choice = story.choice && { from: originalChoice(story.choice), words: { question: rest.shift()!, options: { a: rest.shift()!, b: rest.shift()! } } };
    return { ...story, readIn: language, translations: { ...story.translations, [language]: { title: translated[0], panels, ...(choice && { choice }) } } };
};

/** What the narrator says for a panel */
export const spokenWords = (story: Story, panel: Panel): string => {
    const { caption, dialogue } = wordsOf(story, panel);
    return [caption, ...dialogue.map(d => d.text)].map(l => l.trim()).filter(Boolean).join('\n');
};

// ── Saving and sharing ──────────────────────────────────────────────────────

/** Photos and set-aside drawings stay on the device that added them */
export const forAccount = (s: Story): Story => ({
    ...mapPanels(s, p => ({ ...withoutPhotos(s, p), previous: null })),
    photos: [],
    cast: s.cast.map(c => { const { seen: _, ...rest } = withoutPhotos(s, c); return { ...rest, photos: [], previous: null }; }),
    places: s.places.map(p => ({ ...withoutPhotos(s, p), photos: [], previous: null })),
});

/** Puts this device's photos and set-aside drawings back into a story that came from the account */
export const withDeviceParts = (saved: Story, local: Story | undefined): Story => {
    if (!local) return saved;
    const photos = local.minors === saved.minors ? local.photos : settlePhotos(local);
    // The account does not know which photos a drawing was made from
    const made = <T extends { madeFrom?: MadeFrom }>(old: T, now: T | undefined, same: boolean) => same && old.madeFrom ? { madeFrom: { ids: old.madeFrom.ids, child: old.madeFrom.child || !!now?.madeFrom?.child } } : {};
    const savedPanel = (id: string) => saved.panels.find(p => p.id === id), savedItem = (id: string) => [...saved.cast, ...saved.places].find(x => x.id === id);
    const sheet = (o: CastMember | Place) => made<CastMember | Place>(o, savedItem(o.id), savedItem(o.id)?.sheet === o.sheet);
    const cover = (kind: CoverKind) => made(local.covers![kind], saved.covers![kind], local.covers![kind].picture === saved.covers![kind].picture);
    const picture = (o: Panel) => made(o, savedPanel(o.id), savedPanel(o.id)?.picture === o.picture);
    const keep = <T extends { id: string; previous: SetAside | null }>(items: T[], old: T[], parts: (o: T) => Partial<T>) =>
        items.map(item => { const o = old.find(x => x.id === item.id); return o ? { ...item, ...parts(o) } : item; });
    return {
        ...saved, photos,
        minors: saved.minors === false && local.minors !== false && photos.some(p => p.adults === undefined) ? null : saved.minors,
        cast: keep(saved.cast, local.cast, o => ({ photos: o.photos, previous: o.previous, ...(o.seen && { seen: o.seen }), ...sheet(o) })),
        places: keep(saved.places, local.places, o => ({ photos: o.photos, previous: o.previous, ...sheet(o) })),
        panels: keep(saved.panels, local.panels, o => ({ previous: o.previous, ...picture(o) })),
        ...(saved.covers && local.covers && { covers: {
            front: { ...saved.covers.front, previous: local.covers.front.previous, ...cover('front') }, back: { ...saved.covers.back, previous: local.covers.back.previous, ...cover('back') },
        } }),
    };
};

/** An earlier version of the plan and the words, with every drawing, recording and translation made since */
export const withDrawings = (earlier: Story, now: Story): Story => {
    const keep = <T extends { id: string }>(items: T[], latest: T[], parts: (x: T) => Partial<T>) =>
        items.map(item => { const x = latest.find(l => l.id === item.id); return x ? { ...item, ...parts(x) } : item; });
    const sheet = ({ sheet, previous, fromPhoto, madeFrom, kept, photos }: CastMember | Place) => ({ sheet, previous, fromPhoto, madeFrom, kept, photos });
    const art = ({ picture, previous, drawnFrom, fromPhoto, madeFrom, kept, narration, heads }: Panel) => ({ picture, previous, drawnFrom, fromPhoto, madeFrom, kept, narration, heads });
    const covers = earlier.covers && now.covers ? { front: { ...earlier.covers.front, ...art(now.covers.front) }, back: { ...earlier.covers.back, ...art(now.covers.back) } }
        : now.covers?.front.picture || now.covers?.back.picture ? now.covers : earlier.covers;
    return {
        ...earlier, photos: now.photos, translations: now.translations, readIn: now.readIn, readAloud: now.readAloud,
        // A "yes" about children is never undone by accident
        minors: now.minors,
        cast: keep<CastMember>(earlier.cast, now.cast, c => ({ ...sheet(c), seen: c.seen })), places: keep<Place>(earlier.places, now.places, sheet), panels: keep(earlier.panels, now.panels, art), covers,
    };
};

/** Files the account keeps a copy of */
export const accountFiles = (s: Story): string[] => [...new Set([
    ...s.cast.flatMap(c => [c.sheet, c.reused?.file]), ...s.places.map(p => p.sheet), ...drawnParts(s).flatMap(p => [p.picture, p.narration?.file]),
].filter((f): f is string => !!f))];

/** Every file a story uses on this device */
export const deviceFiles = (s: Story): string[] => [...new Set([
    ...accountFiles(s), ...s.photos.map(p => p.id), ...[...s.cast, ...s.places, ...drawnParts(s)].map(x => x.previous?.file).filter((f): f is string => !!f),
])];

const clip = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];

const publicCover = (story: Story, kind: CoverKind): PublicCover | null => {
    const cover = story.covers?.[kind];
    if (!cover?.picture) return null;
    return { picture: clip(cover.picture, 64), description: clip(cover.action, 1000), line: clip(wordsOf(story, { ...cover, dialogue: list(cover.dialogue) }).caption, 600) };
};

const publicLettering = (panel: Panel, spoken: Panel['dialogue']): Pick<PublicPanel, 'dialogue' | 'heads' | 'captionAt' | 'held'> => {
    const { dialogue, heads, captionAt, held } = letteringOf({ ...panel, ...(panel.heads && { heads: { ...panel.heads, found: list(panel.heads.found).slice(0, 12) } }) }, { caption: '', dialogue: spoken });
    const share = (value: unknown) => Math.max(0, Math.min(1, Number(value) || 0));
    const size = (value: unknown, low: number, high: number) => Math.max(low, Math.min(high, Number(value) || low));
    const spot = (at: Spot): Spot => ({ x: share(at.x), y: share(at.y), wide: Math.max(0.2, share(at.wide)) });
    return { ...(captionAt && { captionAt: spot(captionAt) }), ...(held && { held: { width: size(held.width, 100, 5000), size: size(held.size, 5, 100), letters: size(held.letters, 0.7, 1) } }), dialogue: dialogue.map(d => d.at ? { ...d, at: spot(d.at) } : d), heads: { ...(heads.ratio && { ratio: Math.max(0.2, Math.min(5, Number(heads.ratio) || 1)) }), boxes: heads.boxes.map(b => ({ x: share(b.x), y: share(b.y), w: share(b.w), h: share(b.h) })) } };
};

/** The words of a short story, and the pictures in it that are drawn */
const publicProse = (story: Story): PublicProse => ({
    titleStyle: titleStyleOf(story), realPeople: saysFiction(story), ...(story.pictureBook === true && { pictureBook: true }),
    blocks: list(story.prose).slice(0, 1000).flatMap((b: Block): PublicBlock[] => {
        if (b?.kind === 'text' || b?.kind === 'line') return b.text?.trim() ? [{ id: clip(b.id, 64), kind: b.kind, text: clip(b.text, 6000) }] : [];
        if (b?.kind === 'gap') return [{ id: clip(b.id, 64), kind: 'gap', text: '' }];
        const panel = b?.kind === 'picture' && list(story.panels).find(p => p?.id === b.panel && p.picture);
        return panel ? [{ id: clip(b.id, 64), kind: 'picture', text: clip(panel.action, 1000), picture: clip(panel.picture, 64), ...(b.beside && { beside: true }) }] : [];
    }),
});

/** The only parts of a story a reading link may show. Photos, the premise, the cast and undrawn panels stay private. */
export const publicStory = (story: Story): PublicStory => {
    const { panels, choice } = readable(story), credit = publicCredit(story.credit);
    return {
        ...(credit && { credit }),
        ...(figuresIn(story.cast).some(isCartoonOnly) && { satire: true as const }),
        ...(isNews(story) ? { news: publicNews(story) } : isShortStory(story) ? { prose: publicProse(story) } : saysFiction(story) && { realPeople: true as const }),
        title: clip(titleOf(story), 200),
        language: clip(story.readIn, 20),
        front: publicCover(story, 'front'),
        back: publicCover(story, 'back'),
        choice: choice && { question: clip(choice.question, 400), options: { a: clip(choice.options?.a, 200), b: clip(choice.options?.b, 200) } },
        panels: panels.map((p: Panel) => {
            const safe: Panel = { ...p, characters: list(p.characters), dialogue: list(p.dialogue) };
            const words = wordsOf(story, safe);
            const current = story.readAloud && p.narration && p.narration.words === spokenWords(story, safe);
            return {
                id: clip(p.id, 64),
                ...(p.path && { path: p.path === 'a' ? 'a' as const : 'b' as const }),
                shot: clip(p.shot, 40),
                picture: clip(p.picture, 64),
                narration: current ? clip(p.narration!.file, 64) : null,
                description: clip(p.action, 1000),
                caption: clip(words.caption, 600),
                ...publicLettering(safe, words.dialogue.slice(0, 6).map(d => ({ ...d, text: clip(d.text, 400) }))),
            };
        }),
    };
};
