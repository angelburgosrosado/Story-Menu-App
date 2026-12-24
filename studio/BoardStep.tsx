import React, { useRef, useState } from 'react';
import { AllPaths } from './Choice';
import { Choice, Confirm, ScreenProps } from './parts';
import { Sketch } from './Sketch';
import { addPanelAfter, canDelete, describePlan, movePanel, newPanel, placeCharacter, replaceIn, SHOTS, SIDE_NAMES, SIDES, TIMES, warningsFor } from './story';
import type { Panel, Path, ReaderChoice, Shot, Side, Time } from './types';

const MAIN_SHOTS: Shot[] = ['wide', 'medium', 'close-up'];

export const BoardStep: React.FC<ScreenProps> = ({ session, view, go }) => {
    const { story } = view;
    const [picked, setPicked] = useState('');
    const editor = useRef<HTMLElement>(null);
    const index = Math.max(0, story.panels.findIndex(p => p.id === picked));
    const panel = story.panels[index];

    if (!panel) return (
        <main>
            <div className="intro"><h1 className="display small">Read the story before it’s drawn</h1><p>There is no storyboard yet. Check the cast and places, then plan the story.</p></div>
            <div className="buttons">
                <button type="button" className="btn main" onClick={() => go('cast')}>Go to the cast</button>
                {story.places.length > 0 && <button type="button" className="btn" onClick={() => session.update(s => ({ ...s, panels: [newPanel({ shot: 'wide', placeId: s.places[0].id })] }))}>Start with an empty panel</button>}
            </div>
        </main>
    );

    const change = (over: Partial<Panel>) => session.update(s => ({ ...s, panels: replaceIn(s.panels, panel.id, over) }));
    const pick = (id: string) => {
        setPicked(id);
        // On a phone the editor sits under the panels
        if (window.matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start' }));
    };
    const at = (side: Side) => panel.characters.filter(c => c.side === side).map(c => story.cast.find(m => m.id === c.id)?.name).filter(Boolean).join(', ');
    const canMove = (by: -1 | 1) => movePanel(story.panels, panel.id, by) !== story.panels;
    const warnings = warningsFor(story, index);
    const speakers = story.cast.filter(c => panel.characters.some(p => p.id === c.id));

    return (
        <main>
            <div className="intro">
                <h1 className="display small">Read the story before it’s drawn</h1>
                <p>Pencil panels cost nothing to change. Change the words and the view now, before any drawing starts.</p>
            </div>
            <div className="split">
                <div className="stack">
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
                    {story.choice && <ChoiceFields choice={story.choice} change={choice => session.update(s => ({ ...s, choice }))} />}
                </AllPaths>
                <div className="buttons"><button type="button" className="btn main" onClick={() => go('draw')}>{story.panels.some(p => p.picture) ? 'Back to drawing' : 'Start drawing'}</button><span>You approve each panel, and can stop at any time.</span></div>
                </div>
                <aside ref={editor} className="card stack" aria-label={`Panel ${index + 1}`}>
                    <h2>Panel {index + 1}</h2>
                    {warnings.map(w => (
                        <div key={w.text} className="notice"><p>{w.text}</p>{w.fix && <button type="button" className="btn" onClick={() => session.update(w.fix!.apply)}>{w.fix.label}</button>}</div>
                    ))}
                    <label className="field">What the picture shows<textarea rows={3} maxLength={1000} value={panel.action} onChange={e => change({ action: e.target.value })} /></label>
                    <div className="stack tight">
                        <Choice label="How close is the view?" value={panel.shot} options={MAIN_SHOTS.map(s => [s, SHOTS[s]])} onPick={s => change({ shot: s as Shot })} />
                        <label className="field quiet-label">Or another view
                            <select value={MAIN_SHOTS.includes(panel.shot) ? '' : panel.shot} onChange={e => e.target.value && change({ shot: e.target.value as Shot })}>
                                <option value="">None</option>
                                {(Object.keys(SHOTS) as Shot[]).filter(s => !MAIN_SHOTS.includes(s)).map(s => <option key={s} value={s}>{SHOTS[s]}</option>)}
                            </select>
                        </label>
                    </div>
                    <fieldset className="choice">
                        <legend>Who stands where</legend>
                        <div className="stage" aria-hidden="true">{SIDES.map(s => <span key={s}>{at(s)}</span>)}{SIDES.map(s => <small key={s}>{SIDE_NAMES[s]}</small>)}</div>
                        {story.cast.map(c => (
                            <label key={c.id} className="where"><span>{c.name || 'Unnamed'}</span>
                                <select value={panel.characters.find(p => p.id === c.id)?.side || ''} onChange={e => session.update(s => ({ ...s, panels: s.panels.map(p => p.id === panel.id ? placeCharacter(p, c.id, (e.target.value || null) as Side | null) : p) }))}>
                                    <option value="">Not in this panel</option>
                                    {SIDES.map(s => <option key={s} value={s}>{SIDE_NAMES[s]}</option>)}
                                </select>
                            </label>
                        ))}
                    </fieldset>
                    <div className="two">
                        <label className="field">Place<select value={panel.placeId} onChange={e => change({ placeId: e.target.value })}>
                            {!story.places.some(p => p.id === panel.placeId) && <option value={panel.placeId}>Choose a place</option>}
                            {story.places.map(p => <option key={p.id} value={p.id}>{p.name || 'Unnamed place'}</option>)}</select></label>
                        <label className="field">Time<select value={panel.time} onChange={e => change({ time: e.target.value as Time })}>{Object.entries(TIMES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
                    </div>
                    <WordFields panel={panel} speakers={speakers} change={change} />
                    <div className="buttons">
                        <button type="button" className="btn" disabled={!canMove(-1)} onClick={() => session.update(s => ({ ...s, panels: movePanel(s.panels, panel.id, -1) }))}>Move earlier</button>
                        <button type="button" className="btn" disabled={!canMove(1)} onClick={() => session.update(s => ({ ...s, panels: movePanel(s.panels, panel.id, 1) }))}>Move later</button>
                        <button type="button" className="btn" onClick={() => { const { panels, added } = addPanelAfter(story.panels, panel.id); session.update(s => ({ ...s, panels })); setPicked(added); }}>Add a panel after this</button>
                        {canDelete(story, panel) && <Confirm key={panel.id} className="link" label="Delete panel" question={`Delete panel ${index + 1}${panel.picture ? ' and its drawing' : ''}?`} confirm="Delete" onConfirm={() => session.update(s => ({ ...s, panels: s.panels.filter(p => p.id !== panel.id) }))} />}
                    </div>
                </aside>
            </div>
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

/** Caption and speech, the same in the storyboard and on the page */
export const WordFields: React.FC<{ panel: Panel; speakers: { id: string; name: string }[]; change: (over: Partial<Panel>) => void }> = ({ panel, speakers, change }) => {
    const setLine = (i: number, over: Partial<Panel['dialogue'][number]>) => change({ dialogue: panel.dialogue.map((d, n) => n === i ? { ...d, ...over } : d) });
    return (
        <>
            <label className="field">Caption<textarea rows={2} maxLength={400} value={panel.caption} onChange={e => change({ caption: e.target.value })} /></label>
            <fieldset className="choice speech">
                <legend>Speech</legend>
                {panel.dialogue.map((d, i) => (
                    <div key={i} className="line">
                        {speakers.length > 1 && <select aria-label={`Who says line ${i + 1}`} value={d.characterId} onChange={e => setLine(i, { characterId: e.target.value })}>{speakers.map(s => <option key={s.id} value={s.id}>{s.name || 'Unnamed'}</option>)}</select>}
                        <input aria-label={`Line ${i + 1}${speakers.length === 1 ? `, said by ${speakers[0].name}` : ''}`} maxLength={300} value={d.text} onChange={e => setLine(i, { text: e.target.value })} />
                        <button type="button" className="link" aria-label={`Remove line ${i + 1}`} onClick={() => change({ dialogue: panel.dialogue.filter((_, n) => n !== i) })}>Remove</button>
                    </div>
                ))}
                {speakers.length ? panel.dialogue.length < 4 && <button type="button" className="btn" onClick={() => change({ dialogue: [...panel.dialogue, { characterId: speakers[0].id, text: '' }] })}>Add speech</button>
                    : <p className="quiet">Put someone in the panel to give them a line.</p>}
            </fieldset>
        </>
    );
};
