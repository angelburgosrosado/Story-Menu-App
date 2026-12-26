/** Line icons for the Studio. Always next to a word, or on a button that has a label. */
import React from 'react';

const PATHS = {
    bubble: 'M4 5h16v11H11l-5 4v-4H4z', caption: 'M4 6h16v7H4zM4 17h10', person: 'M12 4a4 4 0 110 8 4 4 0 010-8zM4 21c0-5 4-7 8-7s8 2 8 7',
    undo: 'M8 5L4 9l4 4M4 9h9a6 6 0 010 12H9', redo: 'M16 5l4 4-4 4M20 9h-9a6 6 0 000 12h4', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    account: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 7a3 3 0 110 6 3 3 0 010-6zM6 18.5c1-2.5 3.5-3.5 6-3.5s5 1 6 3.5', signOut: 'M10 4H4v16h6M9 12h12M17 8l4 4-4 4',
    photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M16 9h.01', earlier: 'M15 5l-7 7 7 7', later: 'M9 5l7 7-7 7', book: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14',
    place: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', ai: 'M6 6h12v12H6zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
    style: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', redraw: 'M20 11a8 8 0 10-2 6M20 5v6h-6', close: 'M6 6l12 12M18 6L6 18', tokens: 'M12 3a9 4 0 110 8 9 4 0 010-8zM3 7v10c0 2.2 4 4 9 4s9-1.8 9-4V7M3 12c0 2.2 4 4 9 4s9-1.8 9-4', addPanel: 'M3 5h11v14H3zM18 9v6M15 12h6',
};
export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 20 }) => (
    <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);
