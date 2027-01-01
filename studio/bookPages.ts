/** The pages of a picture book. Each page is a picture and the words up to the next one. */
import type { BlockKind } from './types';

export interface BookPage<T> { picture?: T; words: T[] }
export const pagesOf = <T extends { kind: BlockKind }>(blocks: T[]): BookPage<T>[] => {
    const pages: BookPage<T>[] = [];
    for (const block of blocks) {
        if (block.kind === 'picture') pages.push({ picture: block, words: [] });
        else if (block.kind !== 'gap') { if (!pages.length) pages.push({ words: [] }); pages[pages.length - 1].words.push(block); }
    }
    return pages;
};
