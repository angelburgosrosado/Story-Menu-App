/** A photo and the drawing made from it, with a line to drag between them */
import React, { useState } from 'react';

export const Compare: React.FC = () => {
    const [at, setAt] = useState(52);
    return (
        <figure className="compare" style={{ '--at': `${at}%` } as React.CSSProperties}>
            <img src="/site/elena-drawn.webp" width="1000" height="1000" loading="lazy" alt="The drawing: the same woman, with the same curls, freckles and coat" />
            <img className="photo" src="/site/elena-photo.webp" width="1000" height="1000" loading="lazy" alt="The photo: a woman with long dark curls, freckles and a mustard coat" />
            <span className="handle" aria-hidden="true"><svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="3"><path d="M9 3 2 10l7 7M19 3l7 7-7 7" /></svg></span>
            <input type="range" min="0" max="100" value={at} aria-label="How much of the photo to show" aria-valuetext={`${at}% photo`} onChange={e => setAt(Number(e.target.value))} />
        </figure>
    );
};
