/** What a photo comic is made of. The same shape is kept in the browser and in the account. */

import type { FoundFacts, NewsCards, Problem, PublicNews } from '../newsFacts';
import type { Box, Heads, Held, Spot, Words } from './lettering';

export type Shot = 'wide' | 'full' | 'medium' | 'close-up' | 'over-the-shoulder' | 'high-angle' | 'low-angle';
export type Side = 'left' | 'center' | 'right';
export type Time = 'day' | 'evening' | 'night';

/** A drawing set aside by a redraw, so it can be brought back */
export interface SetAside { file: string; fromPhoto: boolean; drawnFrom: string | null; madeFrom?: MadeFrom }

/** What a drawing goes back to: ids of photos, and of people whose drawing it was made from. `child` says a photo of someone under 18 was among them.
    Missing for drawings made before the app remembered this. */
export interface MadeFrom { ids: string[]; child: boolean }

/** `adults` is what is known about this photo: everyone in it is 18 or over, or someone is not. Missing means the answer for the whole story counts. */
export interface Photo { id: string; label: string; on: boolean; adults?: boolean }

/** An area of a picture, as shares of its width and height */
export interface Area { x: number; y: number; w: number; h: number }
/** Where someone is in one of the photos */
export interface Sighting { photo: string; head: Area; body: Area }

/** Anything drawn from references: a person, an animal or a place. `sheet` is a file id. */
interface Drawn {
    id: string;
    name: string;
    description: string;
    /** Ids of the photos it was found in */
    photos: string[];
    sheet: string | null;
    previous: SetAside | null;
    /** The sheet was drawn from a real photo, not from words alone */
    fromPhoto: boolean;
    madeFrom?: MadeFrom;
    kept: boolean;
}
/** Where someone from an earlier comic came from, and the drawing that shows how they look */
export interface Reused { id: string; title: string; file: string; artStyle: string; fromPhoto: boolean; madeFrom?: MadeFrom }
export interface CastMember extends Drawn {
    under18: boolean;
    /** Who this is in the library of public people (publicPeople.ts) */
    figure?: string;
    reused?: Reused;
    /** Missing for people who were not found in a photo, or were found before the app looked for this */
    seen?: Sighting[];
}
export interface Place extends Drawn { landmarks: string[] }

/** The two ways a story can go once the reader has chosen */
export type Path = 'a' | 'b';

/** Someone's head in a drawing, as shares of its width and height. `who` is a cast id. */
export interface Head extends Box { who?: string }

export interface Panel {
    id: string;
    /** Which way the story went. Missing before the choice, and in stories without one. */
    path?: Path;
    placeId: string;
    shot: Shot;
    time: Time;
    characters: { id: string; side: Side }[];
    action: string;
    caption: string;
    /** `at` is where the person put the bubble. Without it the app finds a place. */
    dialogue: { characterId: string; text: string; at?: Spot }[];
    captionAt?: Spot;
    held?: Held;
    picture: string | null;
    previous: SetAside | null;
    /** The plan the picture was drawn from, to notice later changes */
    drawnFrom: string | null;
    fromPhoto: boolean;
    madeFrom?: MadeFrom;
    kept: boolean;
    /** Where the heads are in one picture. Ignored once another picture takes its place. */
    heads?: { picture: string; ratio: number; found: Head[] };
    /** Narration, with the words it reads, so changed words are noticed */
    narration: { file: string; words: string } | null;
}

export type CoverKind = 'front' | 'back';
/** Covers are planned and drawn like panels. The caption holds the line under the title, or the words on the back. */
export type Covers = Record<CoverKind, Panel>;

/** The moment the story stops and the reader says what happens next */
export interface ReaderChoice { question: string; options: Record<Path, string> }

export interface Translation {
    title: string;
    choice?: { from: string; words: ReaderChoice };
    /** Panel id to its words. `from` holds the original words, so a later change is noticed. */
    panels: Record<string, { from: string; caption: string; lines: string[] }>;
}

/** A short story is written in blocks, in reading order. `line` is a sentence set large, `gap` a pause between scenes. */
export type BlockKind = 'text' | 'line' | 'gap' | 'picture';
export interface Block {
    id: string;
    kind: BlockKind;
    text: string;
    /** For a picture: the id of its plan and drawing in `panels` */
    panel?: string;
    /** For a picture: the words run beside it where there is room */
    beside?: boolean;
}
export type StoryLength = 'quick' | 'short' | 'long';
/** The lettering of the title */
export type TitleStyle = 'modern' | 'elegant' | 'round' | 'bold' | 'old';

export type Profile = 'instagram' | 'tiktok' | 'youtube' | 'x' | 'website';
/** What the maker typed about themselves. credit.ts turns it into links. */
export interface Credit { name: string; profiles: Partial<Record<Profile, string>> }
export interface PublicCredit { name: string; profiles: { site: string; label: string; url: string }[] }

/** A news short: the facts that were found, what the maker ticked, and the four cards. Its picture is the only one in `panels`, and the host the only one in `cast`. */
export interface NewsShort {
    /** Library id of who presents it */
    host: string;
    found?: FoundFacts;
    ticked: string[];
    /** The maker says they checked the ticked facts */
    confirmed?: boolean;
    cards?: NewsCards;
    caption: string;
    /** What the cards and the facts were when they last passed the check (stampOf in news.ts) */
    passed?: string;
    problems?: Problem[];
}

export interface Story {
    id: string;
    /** Missing for comics. A short story keeps its pictures in `panels` and its words in `prose`. The topic of a news short is its `premise`. */
    format?: 'comic' | 'story' | 'news';
    news?: NewsShort;
    prose?: Block[];
    /** A short story laid out as a picture book: every page is a picture with a few words under it */
    pictureBook?: boolean;
    length?: StoryLength;
    /** Someone in the story tells it, instead of a narrator */
    toldByCharacter?: boolean;
    titleStyle?: TitleStyle;
    /** The last page of the PDF has the reading link. Not set means yes. */
    pdfLink?: boolean;
    credit?: Credit;
    /** Someone in it is, or was, a real person. Readers are told that it is fiction. */
    realPeople?: boolean;
    /** Words to post with the cards, once the person has changed them */
    caption?: string;
    title: string;
    premise: string;
    /** Is anyone in the photos under 18? null until the person answers, and again when photos are added after a no. */
    minors: boolean | null;
    /** Language the story is written in, and the one it is read in */
    language: string;
    readIn: string;
    readAloud: boolean;
    artStyle: string;
    /** Names from the lists in story.ts. Stories made before these choices existed have none. */
    colors?: string;
    genre?: string;
    mood?: string;
    readers?: string;
    panelCount: number;
    photos: Photo[];
    cast: CastMember[];
    places: Place[];
    /** In reading order: before the choice, then path a, then path b */
    panels: Panel[];
    /** Only in comics planned while readers could choose the ending. New ones have one ending. */
    choice?: ReaderChoice;
    /** Missing until the story is planned or a cover is changed */
    covers?: Covers;
    translations: Record<string, Translation>;
}

export type Step = 'photos' | 'cast' | 'board' | 'draw' | 'write' | 'topic' | 'facts' | 'cards' | 'share';

/** What a reading link shows */
export interface PublicPanel {
    id: string;
    path?: Path;
    shot: string;
    picture: string;
    narration: string | null;
    description: string;
    caption: string;
    captionAt?: Spot;
    held?: Held;
    dialogue: Words['dialogue'];
    heads: Heads;
}
export interface PublicCover { picture: string; description: string; line: string }
export interface PublicBlock { id: string; kind: BlockKind; text: string; picture?: string; beside?: boolean }
export interface PublicProse { blocks: PublicBlock[]; titleStyle: TitleStyle; realPeople: boolean; pictureBook?: boolean }
/** `prose` is only there for short stories */
export interface PublicStory { /** Its pictures carry the satire label */ satire?: true; prose?: PublicProse; /** Only in news shorts */ news?: PublicNews; /** Only in comics. Short stories say so beside their words. */ realPeople?: true; credit?: PublicCredit; title: string; language: string; panels: PublicPanel[]; choice: ReaderChoice | null; front: PublicCover | null; back: PublicCover | null }
