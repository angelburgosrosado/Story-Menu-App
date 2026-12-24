import { layOut } from './exportPdf';
import { sectionsOf } from './story';
import type { Panel, Story } from './types';

/** The title is printed above the first panel when there is no front cover */
export const titleOnPage = (s: Story): boolean => !!s.title.trim() && !s.covers?.front.picture;

/** The panels of each page, split where the PDF starts a new sheet. Every ending of an older comic starts on its own page. */
export const comicPages = (s: Story): Panel[][] => sectionsOf(s.panels).flatMap(({ path, panels }) => {
    const pages: Panel[][] = [];
    for (const { page, row } of layOut(panels, 0, !path && titleOnPage(s) ? 86 : 36).rows) (pages[page] ||= []).push(...row.panels.map(p => p.panel));
    return pages;
});
