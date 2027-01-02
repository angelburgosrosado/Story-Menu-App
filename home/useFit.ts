import { useLayoutEffect, useRef } from 'react';

/** Makes the letters as large as the width allows, and never taller than the sky above the head */
export const useFit = (words: string) => {
    const box = useRef<HTMLDivElement>(null), letters = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const fit = () => {
            const room = box.current?.clientWidth, span = letters.current;
            if (!room || !span) return;
            span.style.fontSize = '100px';
            const size = 100 * room / (span.offsetWidth || room);
            span.style.fontSize = `min(${size.toFixed(1)}px, var(--tallest))`;
        };
        fit();
        // The letters change width once their typeface has arrived
        let gone = false;
        void document.fonts?.ready.then(() => { if (!gone) fit(); });
        const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
        if (box.current) watch?.observe(box.current);
        return () => { gone = true; watch?.disconnect(); };
    }, [words]);
    return { box, letters };
};
