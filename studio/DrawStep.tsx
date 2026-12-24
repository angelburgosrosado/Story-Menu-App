import React, { useState } from 'react';
import { WordFields } from './BoardStep';
import { AllPaths } from './Choice';
import { ComicPage, Lettering, StoredPicture } from './ComicPage';
import { CoverWords } from './Covers';
import { drawPanel, drawRest, stopDrawing } from './make';
import { Problem, ScreenProps } from './parts';
import { Sketch } from './Sketch';
import { changePanel, COVERS, coversOf, describePlan, isCover, newPicture, placeCharacter, planChanged, SIDES } from './story';
import type { CoverKind, Panel } from './types';

const KINDS = Object.keys(COVERS) as CoverKind[];

export const DrawStep: React.FC<ScreenProps> = ({ session, view, account, go, signIn }) => {
    const { story, busy, errors } = view;
    const next = story.panels.findIndex(p => !p.picture);
    const [picked, setPicked] = useState('');
    const [stopping, setStopping] = useState(false);
    const covers = coversOf(story);
    const cover = isCover(picked) ? picked : null;
    const index = Math.max(0, picked ? story.panels.findIndex(p => p.id === picked) : next < 0 ? 0 : next);
    const panel = cover ? covers[cover] : story.panels[index];
    if (!panel) return (
        <main>
            <div className="intro"><h1 className="display small">Draw the page</h1><p>Plan the storyboard first. Then each panel is drawn here.</p></div>
            <div><button type="button" className="btn main" onClick={() => go('board')}>Go to the storyboard</button></div>
        </main>
    );

    const drawing = (p: Panel) => busy.has(`panel:${p.id}`);
    const anyDrawing = [...story.panels, covers.front, covers.back].some(drawing), rest = busy.has('rest');
    const left = story.panels.filter(p => !p.picture).length;
    const change = (over: Partial<Panel>) => session.update(s => changePanel(s, panel.id, p => ({ ...p, ...over })));
    const draw = (id: string) => { if (!account) return signIn(); setPicked(id); void drawPanel(session, id); };
    const failed = story.panels.findIndex(p => errors[`panel:${p.id}`]);
    const changed = planChanged(story, panel);

    return (
        <main>
            <div className="split">
                <div className="page-column">
                    <AllPaths panels={story.panels} choice={story.choice} page={(panels: Panel[]) => <ComicPage panels={panels} render={(p: Panel) => { const i = story.panels.indexOf(p); return (
                        <button type="button" className={`comic-panel ${p.picture ? '' : 'pencil'}`} aria-pressed={p.id === panel.id} aria-label={`Panel ${i + 1}. ${describePlan(story, p)}`} onClick={() => setPicked(p.id)}>
                            {p.picture ? <StoredPicture load={session.file} id={p.picture} alt="" /> : <Sketch story={story} panel={p} label="" />}
                            <Lettering words={{ caption: p.caption, dialogue: p.dialogue.map(d => ({ text: d.text, side: p.characters.find(c => c.id === d.characterId)?.side || 'center' })) }} />
                            {(drawing(p) || p.kept || planChanged(story, p)) && <span className="tag">{drawing(p) ? 'Drawing' : planChanged(story, p) ? 'Plan changed' : 'Kept'}</span>}
                        </button>
                    ); }} />}>
                        {story.choice && <div className="crossroads"><h2 dir="auto">{story.choice.question}</h2><button type="button" className="link" onClick={() => go('board')}>Change the question or the answers</button></div>}
                    </AllPaths>
                    <section className="covers" aria-label="Covers">
                        {KINDS.map(kind => {
                            const c = covers[kind];
                            return (
                                <button key={kind} type="button" className={`comic-panel book-cover ${c.picture ? '' : 'pencil'}`} aria-pressed={cover === kind} aria-label={`${COVERS[kind]}. ${describePlan(story, c)}`} onClick={() => setPicked(kind)}>
                                    {c.picture ? <StoredPicture load={session.file} id={c.picture} alt="" /> : <Sketch story={story} panel={c} label="" />}
                                    <CoverWords kind={kind} title={story.title} line={c.caption} />
                                    <span className="tag">{drawing(c) ? 'Drawing' : planChanged(story, c) ? 'Plan changed' : c.kept ? 'Kept' : c.picture ? '' : COVERS[kind]}</span>
                                </button>
                            );
                        })}
                    </section>
                </div>
                <aside className="stack">
                    <div className="intro"><h1 className="display small">Draw the page</h1>
                        <p role="status">{anyDrawing ? 'Drawing now. You can keep working on the words.' : left ? `${left} ${left === 1 ? 'panel is' : 'panels are'} still in pencil.` : 'Every panel is drawn.'}</p></div>
                    {failed >= 0 && (cover || failed !== index) && <div className="notice" role="alert"><p>Panel {failed + 1} couldn’t be drawn.</p><button type="button" className="btn" onClick={() => setPicked(story.panels[failed].id)}>See panel {failed + 1}</button></div>}
                    {next >= 0 ? (
                        <div className="buttons">
                            {rest ? <button type="button" className="btn main" disabled={stopping} onClick={() => { stopDrawing(session); setStopping(true); }}>{stopping ? 'Stopping after this panel' : 'Stop after this panel'}</button> : <>
                                <button type="button" className="btn main" disabled={anyDrawing} onClick={() => draw(story.panels[next].id)}>Draw panel {next + 1}</button>
                                {left > 1 && <button type="button" className="btn" disabled={anyDrawing} onClick={() => { if (!account) return signIn(); setStopping(false); void drawRest(session); }}>Draw all {left}</button>}
                            </>}
                        </div>
                    ) : !anyDrawing && <div className="buttons"><button type="button" className="btn main" onClick={() => go('share')}>Finish the comic</button>
                        {KINDS.filter(kind => !covers[kind].picture && cover !== kind).slice(0, 1).map(kind => <button key={kind} type="button" className="btn" onClick={() => setPicked(kind)}>Add a {COVERS[kind].toLowerCase()}</button>)}</div>}
                    <section className="card stack" aria-label={cover ? COVERS[cover] : `Panel ${index + 1}`}>
                        <h2>{cover ? COVERS[cover] : `Panel ${index + 1}`}</h2>
                        <Problem error={errors[`panel:${panel.id}`]} signIn={signIn} />
                        <div className="buttons">
                            {panel.picture && <button type="button" className="btn keep" aria-pressed={panel.kept} disabled={drawing(panel)} onClick={() => change({ kept: !panel.kept })}>{panel.kept ? 'Kept' : 'Keep'}</button>}
                            <button type="button" className="btn" disabled={panel.kept || anyDrawing} onClick={() => draw(panel.id)}>{drawing(panel) ? 'Drawing' : panel.picture ? 'Redraw' : cover ? 'Draw this cover' : 'Draw this panel'}</button>
                            {panel.previous && !panel.kept && <button type="button" className="btn" disabled={drawing(panel)} onClick={() => { const { file, fromPhoto, drawnFrom } = panel.previous!; change(newPicture(panel, file, fromPhoto, drawnFrom)); }}>Use the other drawing</button>}
                            {!cover && <button type="button" className="btn" onClick={() => go('board')}>Change the plan</button>}
                        </div>
                        <p>{panel.kept ? `Kept ${cover ? 'covers' : 'panels'} are never redrawn. Press Kept to unlock it.` : drawing(panel) ? (cover ? 'Drawing from the cast and the place.' : 'Drawing from the cast, the place and the panel before it.')
                            : changed ? 'The plan, the cast or the place changed after this was drawn. Redraw it to match.' : panel.picture ? `Happy with it? Keep it, or redraw only this ${cover ? 'cover' : 'panel'}.` : cover ? 'Covers are optional. Each one is one more picture.' : 'Still a pencil plan.'}</p>
                        {cover ? <>
                            {cover === 'front' && <label className="field">Title<input value={story.title} maxLength={120} placeholder="Give it a title" onChange={e => session.update(s => ({ ...s, title: e.target.value }))} /></label>}
                            {cover === 'front' ? <label className="field">Line at the bottom<input value={panel.caption} maxLength={120} placeholder="Written by Ana" onChange={e => change({ caption: e.target.value })} /></label>
                                : <label className="field">Words on the back<textarea rows={3} maxLength={400} value={panel.caption} placeholder="A line or two that makes people want to read it." onChange={e => change({ caption: e.target.value })} /></label>}
                            <label className="field">What the picture shows<textarea rows={3} maxLength={1000} value={panel.action} onChange={e => change({ action: e.target.value })} /></label>
                            <fieldset className="choice"><legend>Who is on it</legend>
                                {story.cast.map(c => (
                                    <label key={c.id} className="check"><input type="checkbox" checked={panel.characters.some(p => p.id === c.id)} onChange={e => {
                                        const free = [SIDES[0], SIDES[2], SIDES[1]].find(side => !panel.characters.some(p => p.side === side)) || 'center';
                                        change(placeCharacter(panel, c.id, e.target.checked ? free : null));
                                    }} /><span>{c.name || 'Someone'}</span></label>
                                ))}
                            </fieldset>
                            {story.places.length > 1 && <label className="field">Where<select value={panel.placeId} onChange={e => change({ placeId: e.target.value })}>{story.places.map(p => <option key={p.id} value={p.id}>{p.name || 'A place'}</option>)}</select></label>}
                        </> : <WordFields panel={panel} change={change} speakers={story.cast.filter(c => panel.characters.some(p => p.id === c.id))} />}
                        <p className="quiet">Words sit on top of the art, so changing them never costs a redraw.</p>
                    </section>
                </aside>
            </div>
        </main>
    );
};
