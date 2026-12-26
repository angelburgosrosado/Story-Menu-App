/** Stories, photos and drawings kept in this browser (IndexedDB), so nothing is lost without an account or a connection. */
import type { MadeFrom, Story } from './types';

/** A drawing the server was asked for that is not here yet. `id` is its name on the server, and its file id here. */
export interface Awaited {
    id: string;
    kind: 'panel' | 'cast' | 'places';
    /** The panel, cover, person or place it is for */
    of: string;
    /** What the drawing will say about itself */
    fromPhoto: boolean;
    plan: string | null;
    madeFrom?: MadeFrom;
}

export interface LocalStory {
    id: string;
    /** Account id, or null for a story made before signing in */
    owner: string | null;
    story: Story;
    /** The account's revision this copy is based on, 0 when it was never saved there */
    revision: number;
    /** There are changes the account does not have yet */
    dirty: boolean;
    awaited?: Awaited[];
    updatedAt: number;
}

const done = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

let opening: Promise<IDBDatabase> | null = null;
const open = (): Promise<IDBDatabase> => opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('story-menu-studio', 1);
    request.onupgradeneeded = () => {
        request.result.createObjectStore('stories', { keyPath: 'id' });
        request.result.createObjectStore('files');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
}).catch(e => { opening = null; throw e; });

const store = async (name: 'stories' | 'files', mode: IDBTransactionMode = 'readonly') => (await open()).transaction(name, mode).objectStore(name);
const fileKey = (storyId: string, fileId: string) => `${storyId}/${fileId}`;
const filesOf = (storyId: string) => IDBKeyRange.bound(`${storyId}/`, `${storyId}/\uffff`);

export const putStory = async (record: LocalStory) => { await done((await store('stories', 'readwrite')).put(record)); };
export const getStory = async (id: string): Promise<LocalStory | undefined> => done((await store('stories')).get(id));

/** This person's stories, and those made on this device before anyone signed in */
export const listStories = async (owner: string | null): Promise<LocalStory[]> => {
    const all: LocalStory[] = await done((await store('stories')).getAll());
    return all.filter(s => s.owner === owner || s.owner === null).sort((a, b) => b.updatedAt - a.updatedAt);
};

export const deleteStory = async (id: string) => {
    await done((await store('stories', 'readwrite')).delete(id));
    await done((await store('files', 'readwrite')).delete(filesOf(id)));
};

export const putFile = async (storyId: string, fileId: string, blob: Blob) => { await done((await store('files', 'readwrite')).put(blob, fileKey(storyId, fileId))); };
export const getFile = async (storyId: string, fileId: string): Promise<Blob | undefined> => done((await store('files')).get(fileKey(storyId, fileId)));

/** Removes photos and drawings the story no longer uses */
export const tidyFiles = async (storyId: string, keep: string[]) => {
    const files = await store('files', 'readwrite');
    const wanted = new Set(keep.map(f => fileKey(storyId, f)));
    for (const key of await done(files.getAllKeys(filesOf(storyId)))) if (!wanted.has(String(key))) files.delete(key);
};
