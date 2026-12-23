/** The stories, characters and drafts kept in someone's account. The server knows whose they are from the sign-in. */
export interface SavedCharacter {
    id: string;
    name: string;
    roleType: string;
    description: string;
    imageUrl: string;
}
export interface SavedProject {
    id: string;
    title: string;
    genre: string;
    language: string;
    /** The pages, as JSON. Lists leave this out: use getProject. */
    comicFaces?: string;
    artStyle?: string;
    storyHtml?: string;
    heroId?: string;
    friendId?: string;
    villainId?: string;
    createdAt?: string;
    updatedAt?: string;
}
/** Drafts also carry whatever else the page put in them */
export interface SavedDraft { id: string; title: string; [extra: string]: any }

async function request(method: string, path: string, body?: object): Promise<any> {
    const res = await fetch(`/api/${path}`, body ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method });
    const answer = await res.json().catch(() => null);
    if (!res.ok) throw new Error(answer?.error || `Saving is not available right now (${res.status})`);
    return answer;
}
const at = (list: string, id: string) => `${list}/${encodeURIComponent(id)}`;

export const listProjects = (): Promise<SavedProject[]> => request('GET', 'projects');
export const getProject = (id: string): Promise<SavedProject> => request('GET', at('projects', id));
export const createProject = (project: Omit<SavedProject, 'id'>): Promise<SavedProject> => request('POST', 'projects', project);
/** Anything left out stays as it was */
export const updateProject = (id: string, changes: Partial<SavedProject>): Promise<SavedProject> => request('PUT', at('projects', id), changes);
export const deleteProject = (id: string): Promise<void> => request('DELETE', at('projects', id));

export const saveCharacter = (character: Omit<SavedCharacter, 'id'> & { id?: string }): Promise<SavedCharacter> => request('POST', 'characters', character);
export const listDrafts = (): Promise<SavedDraft[]> => request('GET', 'drafts');
