import React, { useState } from 'react';
import { getChoices, Job, Providers, setChoice } from './api';

const JOBS: { job: Job; name: string; what: string }[] = [
    { job: 'text', name: 'Story', what: 'Reads your photos, plans the panels and writes the words.' },
    { job: 'image', name: 'Pictures', what: 'Draws the cast, the places and every panel.' },
    { job: 'speech', name: 'Voice', what: 'Reads the comic aloud.' },
];

export const AiServices: React.FC<{ providers: Providers | null; failed: boolean; retry: () => void }> = ({ providers, failed, retry }) => {
    const [choices, setChoices] = useState(getChoices);
    const pick = (job: Job, id?: string) => { setChoice(job, id); setChoices(getChoices()); };
    return (
        <main className="narrow">
            <div className="intro">
                <h1 className="display small">Choose who does the work</h1>
                <p>Story.Menu isn’t tied to one company. Leave each job on Automatic, or pick a service. You can switch in the middle of a story, and your cast and place drawings come with you.</p>
            </div>
            {failed && <div className="notice" role="alert"><p>The list of services couldn’t be loaded.</p><button type="button" className="btn" onClick={retry}>Try again</button></div>}
            {JOBS.map(({ job, name, what }) => {
                const list = providers?.[job] || [];
                const ready = list.some(p => p.configured);
                const chosen = list.find(p => p.id === choices[job]);
                return (
                    <section key={job} className="card job">
                        <div><h2 id={`job-${job}`}>{name}</h2><p>{what}</p></div>
                        <div role="radiogroup" aria-labelledby={`job-${job}`}>
                            <label className="service"><input type="radio" name={`job-${job}`} checked={!chosen} onChange={() => pick(job)} /><strong>Automatic</strong><span>{!providers || ready ? 'Picks for you' : 'No service is ready yet'}</span></label>
                            {list.map(p => (
                                <label key={p.id} className={`service ${p.configured ? '' : 'off'}`}>
                                    <input type="radio" name={`job-${job}`} checked={chosen === p} disabled={!p.configured && chosen !== p} onChange={() => pick(job, p.id)} />
                                    <strong>{p.name}</strong>
                                    <span>{!p.configured ? 'Needs a key' : p.minorsPhotos && !p.minorsPhotos.allowed ? 'Ready, no photos of children' : 'Ready'}</span>
                                </label>
                            ))}
                        </div>
                    </section>
                );
            })}
            <p className="quiet">Keys are added by whoever runs this Story.Menu, in its hosting settings.</p>
        </main>
    );
};
