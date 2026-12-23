import React, { useState } from 'react';
import { WordFields } from './BoardStep';
import { ComicPage, Lettering, StoredPicture } from './ComicPage';
import { drawPanel, drawRest, stopDrawing } from './make';
import { Problem, ScreenProps } from './parts';
import { Sketch } from './Sketch';
import { describePlan, newPicture, planChanged, replaceIn } from './story';
import type { Panel } from './types';

export const DrawStep: React.FC<ScreenProps> = ({ session, view, account, go, signIn }) => {
    const { story, busy, errors } = view;
    const next = story.panels.findIndex(p => !p.picture);
    const [picked, setPicked] = useState('');
    const [stopping, setStopping] = useState(false);
    const index = Math.max(0, picked ? story.panels.findIndex(p => p.id === picked) : next < 0 ? 0 : next);
    const panel = story.panels[index];
    if (!panel) return (
        <main>
            <div className="intro"><h1 className="display small">Draw the page</h1><p>Plan the storyboard first. Then each panel is drawn here.</p></div>
            <div><button type="button" className="btn main" onClick={() => go('board')}>Go to the storyboard</button></div>
        </main>
    );

    const drawing = (p: Panel) => busy.has(`panel:${p.id}`);
    const anyDrawing = story.panels.some(drawing), rest = busy.has('rest');
    const left = story.panels.filter(p => !p.picture).length;
    const change = (over: Partial<Panel>) => session.update(s => ({ ...s, panels: replaceIn(s.panels, panel.id, over) }));
    const draw = (id: string) => { if (!account) return signIn(); setPicked(id); void drawPanel(session, id); };
    const failed = story.panels.findIndex(p => errors[`panel:${p.id}`]);
    const changed = planChanged(story, panel);

    return (
        <main>
            <div className="split">
                <div className="page-column">
                    <ComicPage panels={story.panels} render={(p: Panel, i: number) => (
                        <button type="button" className={`comic-panel ${p.picture ? '' : 'pencil'}`} aria-pressed={p.id === panel.id} aria-label={`Panel ${i + 1}. ${describePlan(story, p)}`} onClick={() => setPicked(p.id)}>
                            {p.picture ? <StoredPicture load={session.file} id={p.picture} alt="" /> : <Sketch story={story} panel={p} label="" />}
                            <Lettering words={{ caption: p.caption, dialogue: p.dialogue.map(d => ({ text: d.text, side: p.characters.find(c => c.id === d.characterId)?.side || 'center' })) }} />
                            {(drawing(p) || p.kept || planChanged(story, p)) && <span className="tag">{drawing(p) ? 'Drawing' : planChanged(story, p) ? 'Plan changed' : 'Kept'}</span>}
                        </button>
                    )} />
                </div>
                <aside className="stack">
                    <div className="intro"><h1 className="display small">Draw the page</h1>
                        <p role="status">{anyDrawing ? 'Drawing now. You can keep working on the words.' : left ? `${left} ${left === 1 ? 'panel is' : 'panels are'} still in pencil.` : 'Every panel is drawn.'}</p></div>
                    {failed >= 0 && failed !== index && <div className="notice" role="alert"><p>Panel {failed + 1} couldn’t be drawn.</p><button type="button" className="btn" onClick={() => setPicked(story.panels[failed].id)}>See panel {failed + 1}</button></div>}
                    {next >= 0 ? (
                        <div className="buttons">
                            {rest ? <button type="button" className="btn main" disabled={stopping} onClick={() => { stopDrawing(session); setStopping(true); }}>{stopping ? 'Stopping after this panel' : 'Stop after this panel'}</button> : <>
                                <button type="button" className="btn main" disabled={anyDrawing} onClick={() => draw(story.panels[next].id)}>Draw panel {next + 1}</button>
                                {left > 1 && <button type="button" className="btn" disabled={anyDrawing} onClick={() => { if (!account) return signIn(); setStopping(false); void drawRest(session); }}>Draw all {left}</button>}
                            </>}
                        </div>
                    ) : !anyDrawing && <div><button type="button" className="btn main" onClick={() => go('share')}>Finish the comic</button></div>}
                    <section className="card stack" aria-label={`Panel ${index + 1}`}>
                        <h2>Panel {index + 1}</h2>
                        <Problem error={errors[`panel:${panel.id}`]} signIn={signIn} />
                        <div className="buttons">
                            {panel.picture && <button type="button" className="btn keep" aria-pressed={panel.kept} disabled={drawing(panel)} onClick={() => change({ kept: !panel.kept })}>{panel.kept ? 'Kept' : 'Keep'}</button>}
                            <button type="button" className="btn" disabled={panel.kept || anyDrawing} onClick={() => draw(panel.id)}>{drawing(panel) ? 'Drawing' : panel.picture ? 'Redraw' : 'Draw this panel'}</button>
                            {panel.previous && !panel.kept && <button type="button" className="btn" disabled={drawing(panel)} onClick={() => { const { file, fromPhoto, drawnFrom } = panel.previous!; change(newPicture(panel, file, fromPhoto, drawnFrom)); }}>Use the other drawing</button>}
                            <button type="button" className="btn" onClick={() => go('board')}>Change the plan</button>
                        </div>
                        <p>{panel.kept ? 'Kept panels are never redrawn. Press Kept to unlock it.' : drawing(panel) ? 'Drawing from the cast, the place and the panel before it.'
                            : changed ? 'The plan, the cast or the place changed after this was drawn. Redraw it to match.' : panel.picture ? 'Happy with it? Keep it, or redraw only this panel.' : 'Still a pencil plan.'}</p>
                        <WordFields panel={panel} change={change} speakers={story.cast.filter(c => panel.characters.some(p => p.id === c.id))} />
                        <p className="quiet">Words sit on top of the art, so changing them never costs a redraw.</p>
                    </section>
                </aside>
            </div>
        </main>
    );
};
