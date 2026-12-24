/** What a photo comic is made of. The same shape is kept in the browser and in the account. */

export type Shot = 'wide' | 'full' | 'medium' | 'close-up' | 'over-the-shoulder' | 'high-angle' | 'low-angle';
export type Side = 'left' | 'center' | 'right';
export type Time = 'day' | 'evening' | 'night';

/** A drawing set aside by a redraw, so it can be brought back */
export interface SetAside { file: string; fromPhoto: boolean; drawnFrom: string | null }

export interface Photo { id: string; label: string; on: boolean }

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
    kept: boolean;
}
/** Where someone from an earlier comic came from, and the drawing that shows how they look */
export interface Reused { id: string; title: string; file: string; artStyle: string; fromPhoto: boolean }
export interface CastMember extends Drawn { under18: boolean; reused?: Reused }
export interface Place extends Drawn { landmarks: string[] }

export interface Panel {
    id: string;
    placeId: string;
    shot: Shot;
    time: Time;
    characters: { id: string; side: Side }[];
    action: string;
    caption: string;
    dialogue: { characterId: string; text: string }[];
    picture: string | null;
    previous: SetAside | null;
    /** The plan the picture was drawn from, to notice later changes */
    drawnFrom: string | null;
    fromPhoto: boolean;
    kept: boolean;
    /** Narration, with the words it reads, so changed words are noticed */
    narration: { file: string; words: string } | null;
}

export type CoverKind = 'front' | 'back';
/** Covers are planned and drawn like panels. The caption holds the line under the title, or the words on the back. */
export type Covers = Record<CoverKind, Panel>;

export interface Translation {
    title: string;
    /** Panel id to its words. `from` holds the original words, so a later change is noticed. */
    panels: Record<string, { from: string; caption: string; lines: string[] }>;
}

export interface Story {
    id: string;
    title: string;
    premise: string;
    /** Is anyone in the photos under 18? null until the person answers. */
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
    panels: Panel[];
    /** Missing until the story is planned or a cover is changed */
    covers?: Covers;
    translations: Record<string, Translation>;
}

export type Step = 'photos' | 'cast' | 'board' | 'draw' | 'share';

/** What a reading link shows */
export interface PublicPanel {
    id: string;
    shot: string;
    picture: string;
    narration: string | null;
    description: string;
    caption: string;
    dialogue: { side: Side; text: string }[];
}
export interface PublicCover { picture: string; description: string; line: string }
export interface PublicStory { title: string; language: string; panels: PublicPanel[]; front: PublicCover | null; back: PublicCover | null }
