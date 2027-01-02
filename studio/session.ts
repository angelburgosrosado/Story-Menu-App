/**
 * One open story. It lives outside the screens, so a drawing that finishes after the person has moved on is still kept.
 * Every change is saved in this browser at once, and to the account shortly after when someone is signed in.
 */
import type { Story } from './types';
import { ApiError, cloud, drawingKept } from './api';
import * as local from './localStore';
import { accountFiles, deviceFiles, forAccount, isEmpty, newId, newStory, withDeviceParts, withDrawings } from './story';

export type SaveState = 'device' | 'saving' | 'saved' | 'waiting' | 'conflict' | 'failed';
export interface SessionView {
    story: Story;
    save: SaveState;
    saveNote: string;
    canUndo: boolean;
    canRedo: boolean;
    shareToken: string | null;
    /** What is being made right now, like "panel:<id>" */
    busy: ReadonlySet<string>;
    errors: Readonly<Record<string, ApiError>>;
}

/** Set by the account code. Null when nobody is signed in. */
let currentUser: string | null = null;
export const getUser = () => currentUser;

const open = new Map<string, Session>();

export class Session {
    private view: SessionView;
    private listeners = new Set<() => void>();
    private uploaded = new Set<string>();
    private timer: ReturnType<typeof setTimeout> | undefined;
    private syncing: Promise<void> | null = null;
    private changes = 0;
    private newerRevision = 0;
    private removed = false;
    private past: Story[] = [];
    private future: Story[] = [];
    private editedAt = 0;

    private constructor(private record: local.LocalStory, save: SaveState) {
        this.view = { story: record.story, save, saveNote: '', canUndo: false, canRedo: false, shareToken: null, busy: new Set(), errors: {} };
    }

    static create(format?: Story['format']): Session {
        const story = newStory(format);
        return Session.keep(new Session({ id: story.id, owner: currentUser, story, revision: 0, dirty: false, updatedAt: Date.now() }, 'device'));
    }

    static async load(id: string): Promise<Session> {
        const already = open.get(id);
        if (already) return already;
        const saved = await local.getStory(id);
        const mine = saved && (saved.owner === null || saved.owner === currentUser) ? saved : undefined;
        if (!mine) {
            const { story, revision, shareToken, files } = await cloud.get(id);
            const record = { id, owner: currentUser, story, revision, dirty: false, updatedAt: Date.now() };
            await local.putStory(record);
            const session = Session.keep(new Session(record, 'saved'));
            session.uploaded = new Set(files);
            session.set({ shareToken });
            return session;
        }
        const session = Session.keep(new Session(mine, 'device'));
        await session.catchUp();
        return session;
    }

    private static keep(session: Session): Session {
        const already = open.get(session.id);
        if (already) return already;
        open.set(session.id, session);
        return session;
    }

    get id() { return this.record.id; }
    get story() { return this.view.story; }
    getView = () => this.view;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    private set(change: Partial<SessionView>) { this.view = { ...this.view, ...change }; this.listeners.forEach(l => l()); }
    /** Work goes to the account only while its owner is the one signed in */
    private get canSync() { return !this.removed && !!currentUser && this.record.owner === currentUser; }

    /** A change made by the app or an AI service. A new plan, a new cast or new facts cannot be mixed with older edits, so those can no longer be undone. */
    update(change: (story: Story) => Story) {
        const parts = (s: Story) => [...s.cast, ...s.places, ...s.panels].map(x => x.id).join() + (s.news?.found?.checkedAt || '');
        const before = parts(this.story);
        this.replace(change(this.story));
        if (parts(this.story) !== before) this.forget();
    }

    /** A change the person made, which they can take back. Quick typing counts as one change. */
    edit(change: (story: Story) => Story) {
        const before = this.story;
        this.replace(change(before));
        if (this.story === before) return;
        if (Date.now() - this.editedAt > 800 || !this.past.length || this.future.length) this.past = [...this.past.slice(-49), before];
        this.editedAt = Date.now();
        this.future = [];
        this.set({ canUndo: true, canRedo: false });
    }
    undo = () => this.turnBack(this.past, this.future);
    redo = () => this.turnBack(this.future, this.past);
    /** Goes to an older or newer version of the plan and the words. Drawings made since then stay. */
    private turnBack(from: Story[], to: Story[]) {
        const story = from.pop();
        if (!story) return;
        to.push(this.story);
        this.editedAt = 0;
        this.replace(withDrawings(story, this.story));
        this.set({ canUndo: !!this.past.length, canRedo: !!this.future.length });
    }
    private forget() { this.past = []; this.future = []; this.set({ canUndo: false, canRedo: false }); }

    private replace(story: Story) {
        if (story === this.story) return;
        this.changes++;
        this.record = { ...this.record, story, dirty: true, updatedAt: Date.now() };
        this.set({ story });
        this.saveHere();
        this.syncSoon();
    }

    private saveHere() {
        if (this.removed || (isEmpty(this.story) && this.record.revision === 0)) return;
        local.putStory(this.record).catch(() => this.set({ save: 'failed', saveNote: 'This browser is out of space, so your latest changes aren’t saved.' }));
    }

    // ── Account ─────────────────────────────────────────────────────────────

    /** Compares this copy with the account's when a story is opened */
    private async catchUp() {
        if (this.record.owner === null && currentUser) this.adopt();
        if (!this.canSync) return;
        if (!this.record.revision) return this.syncSoon();
        try {
            const saved = await cloud.get(this.id);
            this.uploaded = new Set(saved.files);
            this.set({ shareToken: saved.shareToken });
            if (saved.revision === this.record.revision) { this.set({ save: 'saved' }); if (this.record.dirty) this.syncSoon(); }
            else if (this.record.dirty) this.conflict(saved.revision);
            else this.accept(saved.story, saved.revision);
        } catch (e) {
            if (!(e instanceof ApiError) || e.status !== 404) return this.syncFailed(e);
            // Deleted from the account on another device. This copy stays, and is saved again only if it is edited.
            this.record = { ...this.record, revision: 0, dirty: false };
            this.uploaded.clear();
            this.set({ save: 'device', saveNote: 'This comic was deleted from your account on another device. This copy is still here.' });
        }
    }

    private accept(story: Story, revision: number) {
        this.record = { ...this.record, story: withDeviceParts(story, this.story), revision, dirty: false, updatedAt: Date.now() };
        this.set({ story: this.record.story, save: 'saved', saveNote: '' });
        this.forget();
        this.saveHere();
    }

    /** A story made before signing in becomes the signed-in person's */
    adopt() {
        if (this.record.owner !== null || !currentUser) return;
        this.record = { ...this.record, owner: currentUser, dirty: !isEmpty(this.story) };
        this.saveHere();
        this.syncSoon();
    }

    private syncSoon(wait = 1500) {
        if (!this.canSync || !this.record.dirty || this.view.save === 'conflict') return;
        this.set({ save: 'saving' });
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { void this.sync(); }, wait);
    }

    /** Sends the latest copy to the account. Rounds never overlap. */
    sync(): Promise<void> {
        clearTimeout(this.timer);
        return this.syncing ??= this.syncOnce().finally(() => { this.syncing = null; });
    }

    private async syncOnce() {
        if (!this.canSync || !this.record.dirty || this.view.save === 'conflict') return;
        try {
            let sent: number;
            do {
                sent = this.changes;
                const story = this.story;
                // A new story has to exist before its drawings can be stored with it
                if (!this.record.revision) await this.push(story, 0);
                const missing = accountFiles(story).filter(f => !this.uploaded.has(f));
                for (const file of missing) {
                    const blob = await local.getFile(this.id, file);
                    if (blob) await cloud.putFile(this.id, file, blob);
                    this.uploaded.add(file);
                }
                await this.push(story, this.record.revision);
            } while (sent !== this.changes && this.canSync);
            this.record = { ...this.record, dirty: false };
            this.saveHere();
            this.set({ save: 'saved', saveNote: '' });
        } catch (e) { this.syncFailed(e); }
    }

    private async push(story: Story, revision: number) {
        const saved = await cloud.save(this.id, forAccount(story), revision);
        this.record = { ...this.record, revision: saved.revision };
    }

    private syncFailed(e: unknown) {
        const error = e instanceof ApiError ? e : new ApiError('Your latest changes aren’t saved yet.', 0, 'failed');
        if (error.code === 'changed_elsewhere') return this.conflict(error.body.revision);
        if (error.code === 'no_storage' || error.status === 401) return this.set({ save: 'device', saveNote: '' });
        const willRetry = error.status === 0 || error.status === 429 || error.status >= 500;
        this.set({ save: willRetry ? 'waiting' : 'failed', saveNote: willRetry ? '' : error.message });
        if (willRetry) { clearTimeout(this.timer); this.timer = setTimeout(() => { void this.sync(); }, 20000); }
    }

    private conflict(revision: number) { this.newerRevision = revision; this.set({ save: 'conflict', saveNote: '' }); }

    /** The person picks which copy to keep after changes on two devices */
    async resolveConflict(keep: 'this' | 'other') {
        try {
            if (keep === 'other') {
                const saved = await cloud.get(this.id);
                this.uploaded = new Set(saved.files);
                this.accept(saved.story, saved.revision);
            } else {
                this.record = { ...this.record, revision: this.newerRevision, dirty: true };
                this.set({ save: 'saving' });
                await this.sync();
            }
        } catch (e) {
            this.set({ saveNote: e instanceof Error ? e.message : '' });
        }
    }

    async share(on: boolean): Promise<string | null> {
        await this.sync();
        if (this.record.dirty || !this.record.revision) throw new ApiError('Save it to your account first, then share it.', 0, 'not_saved');
        const shareToken = await cloud.share(this.id, on);
        this.set({ shareToken });
        return shareToken;
    }

    /** Turns the link on when it is off, and sends the latest version, because that is what the link shows */
    async readingLink(): Promise<string> {
        const token = this.view.shareToken || await this.share(true);
        await this.sync();
        return `${window.location.origin}/read/${token}`;
    }

    /** Tidies up when a story is opened: files left over from redraws */
    async tidy() {
        // What can still be undone or redone keeps its drawings here, and goes back to the account when it returns
        await local.tidyFiles(this.id, [...[this.story, ...this.past, ...this.future].flatMap(deviceFiles), ...this.awaited.map(a => a.id)]).catch(() => {});
        if (this.canSync && this.view.save === 'saved') {
            const keep = accountFiles(this.story);
            await cloud.tidy(this.id, this.record.revision, keep).then(() => { this.uploaded = new Set(keep.filter(f => this.uploaded.has(f))); }).catch(() => {});
        }
    }

    async remove() {
        clearTimeout(this.timer);
        await this.syncing;
        if (this.record.revision && this.canSync) await cloud.remove(this.id);
        this.awaited.forEach(a => drawingKept(a.id));
        this.removed = true;
        open.delete(this.id);
        await local.deleteStory(this.id);
    }

    /** Stops saving anywhere, because the account it belongs to is gone */
    discard() { clearTimeout(this.timer); this.removed = true; open.delete(this.id); }
    belongsTo(owner: string) { return this.record.owner === owner; }

    // ── Files ───────────────────────────────────────────────────────────────

    async addFile(blob: Blob, id = newId()): Promise<string> {
        try { await local.putFile(this.id, id, blob); } catch { throw new ApiError('This browser is out of space. Delete an older comic and try again.', 0, 'full'); }
        return id;
    }

    /** Photos never leave this device, so they are only looked for here */
    photo = async (id: string): Promise<Blob | null> => (await local.getFile(this.id, id)) || null;

    /** From this browser, or from the account when it was made on another device */
    file = async (id: string): Promise<Blob | null> => {
        const here = await local.getFile(this.id, id).catch(() => undefined);
        if (here) return here;
        if (!this.canSync) return null;
        try {
            const blob = await cloud.getFile(this.id, id);
            local.putFile(this.id, id, blob).catch(() => {});
            return blob;
        } catch { return null; }
    }

    // ── Drawings that are on their way ──────────────────────────────────────

    get awaited(): local.Awaited[] { return this.record.awaited || []; }
    /** Remembers a drawing before it is asked for, so it can still be collected after the page was closed */
    async expect(drawing: local.Awaited) {
        this.record = { ...this.record, awaited: [...this.awaited, drawing] };
        if (!this.removed) await local.putStory(this.record).catch(() => {});
    }
    /** The drawing is here, or will never come. The change to the story is saved together with it. */
    async settle(id: string, change: (story: Story) => Story = s => s) {
        this.record = { ...this.record, awaited: this.awaited.filter(a => a.id !== id) };
        this.update(change);
        if (!this.removed) await local.putStory(this.record).then(() => drawingKept(id), () => {});
    }

    // ── Work in progress ────────────────────────────────────────────────────

    /** Runs one job at a time per key, and remembers what went wrong. True when it finished. */
    async run(key: string, job: () => Promise<void>): Promise<boolean> {
        if (this.view.busy.has(key)) return false;
        const { [key]: _, ...errors } = this.view.errors;
        this.set({ busy: new Set([...this.view.busy, key]), errors });
        try {
            await job();
            return true;
        } catch (e) {
            const error = e instanceof ApiError ? e : new ApiError(e instanceof Error && e.message ? e.message : 'That did not work. Please try again.', 0, 'failed');
            this.set({ errors: { ...this.view.errors, [key]: error } });
            return false;
        } finally {
            this.set({ busy: new Set([...this.view.busy].filter(k => k !== key)) });
        }
    }
    clearError(key: string) { const { [key]: _, ...errors } = this.view.errors; this.set({ errors }); }
}

/** Called whenever someone signs in or out. Another person's stories stop being open. */
export const setUser = (user: string | null) => {
    currentUser = user;
    for (const session of [...open.values()]) session.adopt();
};
/** Sends what is not in the account yet, before signing out. What can't be sent stays in this browser. */
export const syncAll = () => Promise.all([...open.values()].map(session => session.sync()));
/** Removes everything this account has in this browser: comics, drawings and photos */
export const eraseHere = async (owner: string) => {
    for (const session of [...open.values()]) if (session.belongsTo(owner)) session.discard();
    for (const { id, owner: whose } of await local.listStories(owner)) if (whose === owner) await local.deleteStory(id);
};
/** Forgets open stories, so the next person on this browser cannot see them */
export const closeAll = () => open.clear();
