import React from 'react';
import { SAMPLE } from './ideas';

/** A finished comic to read before making one */
export const Sample: React.FC<{ use: () => void }> = ({ use }) => (
    <main>
        <div className="split">
            <div className="page-column">
                <div className="page">
                    {[SAMPLE.pages.slice(0, 1), SAMPLE.pages.slice(1, 3), SAMPLE.pages.slice(3)].map(row => (
                        <div className="row" key={row[0].src}>
                            {row.map(p => <div key={p.src} className={`cell ${p.wide ? 'is-wide' : ''}`}><div className="comic-panel"><img src={p.src} alt={p.alt} /></div></div>)}
                        </div>
                    ))}
                </div>
            </div>
            <div className="stack">
                <h1 className="display small">{SAMPLE.title}</h1>
                <p>This comic was made here from two pictures and one line: “{SAMPLE.premise}”</p>
                <p>The girl, the dog and the lighthouse were drawn once as references. Every panel was then drawn from those, so they stay the same from the first panel to the last.</p>
                <div><button type="button" className="btn main" onClick={use}>Make your own version</button></div>
            </div>
        </div>
    </main>
);
