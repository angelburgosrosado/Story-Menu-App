import React, { useRef, useState } from 'react';
import { AllPaths } from './Choice';
import { PanelSettings, Tools } from './PanelSettings';
import type { ScreenProps } from './parts';
import { Sketch } from './Sketch';
import { describePlan, newPanel, SHOTS, warningsFor } from './story';
import type { Panel, Path, ReaderChoice } from './types';

export const BoardStep: React.FC<ScreenProps> = ({ session, view, go }) => {
    const { story } = view;
    const [picked, setPicked] = useState('');
    const settings = useRef<HTMLElement>(null);
    const index = Math.max(0, story.panels.findIndex(p => p.id === picked));
    const panel = story.panels[index];

    if (!panel) return (
        <main>
            <div className="intro"><h1 className="display small">Read the story before it’s drawn</h1><p>There is no storyboard yet. Check the cast and places, then plan the story.</p></div>
            <div className="buttons">
                <button type="button" className="btn main" onClick={() => go('cast')}>Go to the cast</button>
                {story.places.length > 0 && <button type="button" className="btn" onClick={() => session.edit(s => ({ ...s, panels: [newPanel({ shot: 'wide', placeId: s.places[0].id })] }))}>Start with an empty panel</button>}
            </div>
        </main>
    );

    const pick = (id: string) => {
        setPicked(id);
        // On a phone the settings sit under the panels
        if (window.matchMedia('(max-width: 1000px)').matches) requestAnimationFrame(() => settings.current?.scrollIntoView({ block: 'start' }));
    };

    return (
        <main className="editor board-editor">
            <Tools session={session} story={story} panel={panel} pick={pick} />
            <div className="canvas">
                <div className="canvas-bar">
                    <div><h1>Read the story before it’s drawn</h1><p>Pencil panels cost nothing to change.</p></div>
                    <button type="button" className="btn main" onClick={() => go('draw')}>{story.panels.some(p => p.picture) ? 'Back to drawing' : 'Start drawing'}</button>
                </div>
                <div className="table">
                    <AllPaths panels={story.panels} choice={story.choice} page={(panels: Panel[]) => <ol className="board">
                        {panels.map(p => [p, story.panels.indexOf(p)] as const).map(([p, i]) => (
                            <li key={p.id}>
                                <button type="button" className="board-panel" aria-pressed={p.id === panel.id} onClick={() => pick(p.id)}>
                                    <span className="board-art"><Sketch story={story} panel={p} label={`Pencil sketch of panel ${i + 1}`} /></span>
                                    <span className="board-text"><strong>{i + 1}. {SHOTS[p.shot]}</strong><span>{describePlan(story, p)}</span>
                                        {warningsFor(story, i).length > 0 && <span className="flag">Check this one</span>}</span>
                                </button>
                            </li>
                        ))}
                    </ol>}>
                        {story.choice && <ChoiceFields choice={story.choice} change={choice => session.edit(s => ({ ...s, choice }))} />}
                    </AllPaths>
                </div>
            </div>
            <aside ref={settings} className="settings" aria-label={`Settings for panel ${index + 1}`}>
                <div className="settings-body">
                    <h2 className="display small">Panel {index + 1}</h2>
                    {warningsFor(story, index).map(w => (
                        <div key={w.text} className="notice"><p>{w.text}</p>{w.fix && <button type="button" className="btn" onClick={() => session.edit(w.fix!.apply)}>{w.fix.label}</button>}</div>
                    ))}
                    <PanelSettings session={session} story={story} panel={panel} />
                </div>
            </aside>
        </main>
    );
};

const ChoiceFields: React.FC<{ choice: ReaderChoice; change: (choice: ReaderChoice) => void }> = ({ choice, change }) => {
    const answer = (path: Path, label: string) => <label className="field">{label}<input maxLength={80} value={choice.options[path]} onChange={e => change({ ...choice, options: { ...choice.options, [path]: e.target.value } })} /></label>;
    return (
        <section className="card stack tight" aria-label="The reader’s choice">
            <h2>The reader chooses here</h2>
            <label className="field">Question<input maxLength={200} value={choice.question} onChange={e => change({ ...choice, question: e.target.value })} /></label>
            <div className="answers">{answer('a', 'First answer')}{answer('b', 'Second answer')}</div>
        </section>
    );
};
