/** The words of a short story as blocks that can be edited, with its pictures between them. No screen, storage or network in here. */
import { coversOf, newId, newPanel } from './story';
import type { Block, BlockKind, Covers, Panel, Story } from './types';

export const isWords = (b: Block | undefined): b is Block => b?.kind === 'text' || b?.kind === 'line';
export const newBlock = (kind: BlockKind, over: Partial<Block> = {}): Block => ({ id: newId(), kind, text: '', ...over });

/** The pictures in the order they are read. Each one is drawn after the ones before it, so they can match. */
const inOrder = (s: Story): Story => {
    const place = new Map((s.prose || []).flatMap((b, i) => b.panel ? [[b.panel, i] as const] : []));
    const panels = s.panels.filter(p => place.has(p.id)).sort((a, b) => place.get(a.id)! - place.get(b.id)!);
    return panels.length === s.panels.length && panels.every((p, i) => p === s.panels[i]) ? s : { ...s, panels };
};
const withProse = (s: Story, prose: Block[]): Story => inOrder({ ...s, prose });

/** Turns a written story into one that can be edited and drawn */
export const applyWriting = (s: Story, written: any): Story => {
    const plan = (p: any, over: Partial<Panel> = {}) => newPanel({ placeId: p.placeId, shot: p.shot, time: p.time, characters: p.characters, action: p.action, ...over });
    const panels = (written.pictures as any[]).map(p => plan(p));
    const covers: Covers = { front: plan(written.cover, { id: 'front', caption: written.line || '' }), back: coversOf({ ...s, covers: undefined }).back };
    return withProse({
        ...s, title: written.title || s.title, realPeople: !!written.realPeople, translations: {}, readIn: s.language, panels, covers,
    }, (written.blocks as any[]).map(b => newBlock(b.kind, b.kind === 'picture' ? { panel: panels[b.picture].id, beside: !!b.beside } : { text: b.text })));
};

const at = (s: Story, id: string) => (s.prose || []).findIndex(b => b.id === id);
const spliced = (s: Story, index: number, remove: number, ...add: Block[]): Story => withProse(s, [...s.prose!.slice(0, index), ...add, ...s.prose!.slice(index + remove)]);

/** What was typed or pasted. Every new line starts a paragraph. `focus` is the paragraph the cursor belongs in. */
export const typeWords = (s: Story, id: string, value: string): { story: Story; focus?: string } => {
    const index = at(s, id), block = s.prose?.[index];
    if (!isWords(block)) return { story: s };
    const [first, ...rest] = value.split(/[\r\n]+/);
    const added = rest.map(text => newBlock('text', { text }));
    return { story: spliced(s, index, 1, { ...block, text: first }, ...added), ...(added.length && { focus: added[added.length - 1].id }) };
};
/** Backspace at the start of a paragraph joins it to the one before. `caret` is where the cursor goes. */
export const joinBefore = (s: Story, id: string): { story: Story; focus: string; caret: number } | null => {
    const index = at(s, id), block = s.prose?.[index], before = s.prose?.[index - 1];
    if (!isWords(block)) return null;
    if (before?.kind === 'gap') return { story: spliced(s, index - 1, 1), focus: id, caret: 0 };
    if (isWords(before)) return { story: spliced(s, index - 1, 2, { ...before, text: before.text + block.text }), focus: before.id, caret: before.text.length };
    return null;
};
export const changeBlock = (s: Story, id: string, over: Partial<Block>): Story => ({ ...s, prose: s.prose?.map(b => b.id === id ? { ...b, ...over } : b) });
/** A picture goes with its plan and drawing. A story keeps at least one paragraph. */
export const removeBlock = (s: Story, id: string): Story =>
    isWords(s.prose?.[at(s, id)]) && s.prose!.filter(isWords).length < 2 ? changeBlock(s, id, { text: '' }) : at(s, id) < 0 ? s : spliced(s, at(s, id), 1);
export const addAfter = (s: Story, id: string, kind: BlockKind): { story: Story; added: string } => {
    const index = at(s, id), block = newBlock(kind);
    if (kind !== 'picture') return { story: spliced(s, index + 1, 0, block), added: block.id };
    // The same people and place as the picture before it
    const earlier = [...s.prose!.slice(0, index + 1)].reverse().find(b => b.panel), before = s.panels.find(p => p.id === earlier?.panel) || coversOf(s).front;
    const panel = newPanel({ placeId: before.placeId, time: before.time, characters: before.characters });
    return { story: spliced({ ...s, panels: [...s.panels, panel] }, index + 1, 0, { ...block, panel: panel.id }), added: block.id };
};
/** Moves a picture past one paragraph */
export const moveBlock = (s: Story, id: string, by: -1 | 1): Story => {
    const from = at(s, id), to = from + by;
    if (from < 0 || !s.prose![to]) return s;
    const prose = [...s.prose!];
    [prose[from], prose[to]] = [prose[to], prose[from]];
    return withProse(s, prose);
};

// ── Pages of a picture book ─────────────────────────────────────────────────

/** Where the page with this part starts, and where the next one does */
const pageAt = (s: Story, id: string): [from: number, to: number] => {
    const prose = s.prose || [];
    let from = at(s, id), to = from + 1;
    while (from > 0 && prose[from].kind !== 'picture') from--;
    while (to < prose.length && prose[to].kind !== 'picture') to++;
    return [from, to];
};
export const pageNumber = (s: Story, id: string): number => {
    const until = s.prose!.slice(0, at(s, id) + 1).filter(b => b.kind === 'picture').length;
    return until + (s.prose![0].kind === 'picture' ? 0 : 1);
};
export const pageCount = (s: Story): number => s.prose?.length ? pageNumber(s, s.prose[s.prose.length - 1].id) : 0;
/** A new page after the one with this part, with the same people and place */
export const addPage = (s: Story, id: string): { story: Story; added: string } => {
    const [, to] = pageAt(s, id);
    const { story, added } = addAfter(s, s.prose![to - 1].id, 'picture');
    return { story: spliced(story, to + 1, 0, newBlock('text')), added };
};
/** Swaps the page with the one before or after it */
export const movePage = (s: Story, id: string, by: -1 | 1): Story => {
    const [from, to] = pageAt(s, id), prose = s.prose!;
    const other = by < 0 ? prose[from - 1] : prose[to];
    if (from < 0 || !other) return s;
    const [start, end] = pageAt(s, other.id);
    return withProse(s, by < 0 ? [...prose.slice(0, start), ...prose.slice(from, to), ...prose.slice(start, from), ...prose.slice(to)]
        : [...prose.slice(0, from), ...prose.slice(to, end), ...prose.slice(from, to), ...prose.slice(end)]);
};
/** The last page can't be taken out */
export const removePage = (s: Story, id: string): Story => {
    const [from, to] = pageAt(s, id);
    return from < 0 || (from === 0 && to === s.prose!.length) ? s : spliced(s, from, to - from);
};

/** The words around a paragraph, for changing it so that it still fits */
export const around = (s: Story, id: string): { before: string; after: string } => {
    const index = at(s, id), text = (blocks: Block[]) => blocks.filter(isWords).map(b => b.text).join('\n');
    return { before: text(s.prose!.slice(Math.max(0, index - 6), index)), after: text(s.prose!.slice(index + 1, index + 4)) };
};

/** Every picture that is still a plan, the cover first */
export const undrawn = (s: Story): string[] => [...(coversOf(s).front.picture ? [] : ['front']), ...s.panels.filter(p => !p.picture).map(p => p.id)];
