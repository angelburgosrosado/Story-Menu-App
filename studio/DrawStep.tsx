/** The page editor: the pages at the side, the open page in the middle, and everything about the selected panel beside it. */
import React, { useEffect, useRef, useState } from 'react';
import { ComicPage, Lettering, StoredPicture } from './ComicPage';
import { CoverWords } from './Covers';
import { Icon } from './Icon';
import { drawPanel, drawRest, findHeads, minorsAllowed, stopDrawing } from './make';
import { comicPages, titleOnPage } from './pages';
import { PanelSettings, Tools } from './PanelSettings';
import { Problem, ScreenProps } from './parts';
import { Sketch } from './Sketch';
import { isSatire, changePanel, COVERS, coversOf, describePlan, fromChildPhoto, isCover, letteringOf, newPicture, placeByHand, planChanged } from './story';
import type { CoverKind, Panel } from './types';

const ZOOMS = [50, 75, 100, 125, 150, 200];

export const DrawStep: React.FC<ScreenProps> = ({ session, view, account, providers, go, signIn }) => {
    const { story, busy, errors } = view;
    const next = story.panels.findIndex(p => !p.picture);
    const [picked, setPicked] = useState('');
    const [stopping, setStopping] = useState(false);
    const [zoom, setZoom] = useState(100);
    const [words, setWords] = useState(true);
    const film = useRef<HTMLDivElement>(null);
    useEffect(() => { if (account) void findHeads(session); }, [session, account]);
    const covers = coversOf(story);
    const cover = isCover(picked) ? picked : null;
    const index = Math.max(0, picked ? story.panels.findIndex(p => p.id === picked) : next < 0 ? 0 : next);
    const panel = cover ? covers[cover] : story.panels[index];
    const selected = panel?.id;
    useEffect(() => { film.current?.querySelector('[aria-pressed=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [selected]);
    if (!panel) return (
        <main>
            <div className="intro"><h1 className="display small">Draw the page</h1><p>Plan the storyboard first. Then each panel is drawn here.</p></div>
            <div><button type="button" className="btn main" onClick={() => go('board')}>Go to the storyboard</button></div>
        </main>
    );

    const pages = comicPages(story);
    const page = Math.max(0, pages.findIndex(p => p.includes(panel)));
    const asks = !!story.choice && !cover && pages[page].some(p => !p.path) && !pages[page + 1]?.some(p => !p.path);
    const drawing = (p: Panel) => busy.has(`panel:${p.id}`);
    const anyDrawing = [...story.panels, covers.front, covers.back].some(drawing), rest = busy.has('rest');
    const left = story.panels.filter(p => !p.picture).length;
    const change = (over: Partial<Panel>) => session.update(s => changePanel(s, panel.id, p => ({ ...p, ...over })));
    const draw = (id: string) => { if (!account) return signIn(); setPicked(id); void drawPanel(session, id, providers); };
    const failed = story.panels.findIndex(p => errors[`panel:${p.id}`]);
    const step = (by: -1 | 1) => setZoom(z => ZOOMS[ZOOMS.indexOf(z) + by] || z);
    const name = (p: Panel) => isCover(p.id) ? COVERS[p.id] : `Panel ${story.panels.indexOf(p) + 1}`;

    // Their drawing goes back to a photo of a child, so it is not sent along
    const unseen = providers && (isSatire(story) || !minorsAllowed(providers, 'image')) ? story.cast.filter(m => m.sheet && panel.characters.some(c => c.id === m.id) && fromChildPhoto(story, m)) : [];

    const art = (p: Panel) => p.picture ? <StoredPicture load={session.file} id={p.picture} alt="" /> : <Sketch story={story} panel={p} label="" />;
    const tag = (p: Panel) => drawing(p) ? 'Drawing' : planChanged(story, p) ? 'Plan changed' : p.kept ? 'Kept' : '';
    const coverThumb = (kind: CoverKind) => (
        <button type="button" aria-pressed={cover === kind} onClick={() => setPicked(kind)}><span className="mini mini-cover">{art(covers[kind])}</span>{COVERS[kind]}</button>
    );

    return (
        <main className="editor">
            <Tools session={session} story={story} panel={panel} cover={!!cover} pick={setPicked} />
            <nav className="pages" aria-label="Pages">
                {coverThumb('front')}
                {pages.map((panels, i) => (
                    <button key={panels[0].id} type="button" aria-pressed={!cover && i === page} onClick={() => setPicked(panels[0].id)}>
                        <span className="mini"><ComicPage panels={panels} render={(p: Panel) => <span className="mini-panel">{art(p)}</span>} /></span>Page {i + 1}
                    </button>
                ))}
                {coverThumb('back')}
            </nav>
            <div className="canvas">
                <div className="canvas-bar">
                    <div><h1>{cover ? COVERS[cover] : `Page ${page + 1} of ${pages.length}`}</h1>
                        <p role="status">{anyDrawing ? 'Drawing now. You can keep working on the words.' : left ? `${left} ${left === 1 ? 'panel is' : 'panels are'} still in pencil.` : 'Every panel is drawn.'}</p></div>
                    <div className="zoom" role="group" aria-label="Size of the page">
                        <button type="button" className="tool" aria-label="Smaller" disabled={zoom === ZOOMS[0]} onClick={() => step(-1)}><Icon name="minus" /></button>
                        <span>{zoom}%</span>
                        <button type="button" className="tool" aria-label="Larger" disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)}><Icon name="plus" /></button>
                    </div>
                    <button type="button" className="btn" aria-pressed={words} onClick={() => setWords(!words)}><Icon name="bubble" />Words</button>
                    {rest ? <button type="button" className="btn main" disabled={stopping} onClick={() => { stopDrawing(session); setStopping(true); }}>{stopping ? 'Stopping after this panel' : 'Stop after this panel'}</button>
                        : next >= 0 ? <>
                            {left > 1 && <button type="button" className="btn" disabled={anyDrawing} onClick={() => { if (!account) return signIn(); setStopping(false); void drawRest(session, providers); }}>Draw all {left}</button>}
                            <button type="button" className="btn main" disabled={anyDrawing} onClick={() => draw(story.panels[next].id)}>Draw panel {next + 1}</button>
                        </> : !anyDrawing && <button type="button" className="btn main" onClick={() => go('share')}>Finish the comic</button>}
                </div>
                {failed >= 0 && (cover || failed !== index) && <div className="notice bar-notice" role="alert"><p>Panel {failed + 1} couldn’t be drawn.</p><button type="button" className="btn" onClick={() => setPicked(story.panels[failed].id)}>See panel {failed + 1}</button></div>}
                <div className="table">
                    <div className="artboard" style={{ '--zoom': zoom / 100 } as React.CSSProperties}>
                        {cover ? (
                            <div className={`comic-panel book-cover ${panel.picture ? '' : 'pencil'}`} role="img" aria-label={`${COVERS[cover]}. ${describePlan(story, panel)}`}>
                                {art(panel)}
                                {words && <CoverWords kind={cover} title={story.title} line={panel.caption} />}
                                {tag(panel) && <span className="tag">{tag(panel)}</span>}
                            </div>
                        ) : <>
                            {page === 0 && titleOnPage(story) && <p className="page-title" dir="auto">{story.title}</p>}
                            <ComicPage panels={pages[page]} render={(p: Panel) => (
                                <div className="panel-slot">
                                    <button type="button" className={`comic-panel ${p.picture ? '' : 'pencil'}`} aria-pressed={p.id === panel.id} aria-label={`${name(p)}. ${describePlan(story, p)}`} onClick={() => setPicked(p.id)}>{art(p)}</button>
                                    {words && <Lettering words={letteringOf(p)} hands={{ active: p.id === panel.id, pick: () => setPicked(p.id), place: moved => { setPicked(p.id); session.edit(s => changePanel(s, p.id, now => placeByHand(now, moved))); } }} />}
                                    {tag(p) && <span className="tag">{tag(p)}</span>}
                                </div>
                            )} />
                            {asks && <div className="crossroads"><h2 dir="auto">{story.choice!.question}</h2><button type="button" className="link" onClick={() => go('board')}>Change the question or the answers</button></div>}
                        </>}
                    </div>
                </div>
                <div className="film" ref={film} role="group" aria-label="All panels">
                    {story.panels.map((p, i) => <button key={p.id} type="button" aria-label={`Panel ${i + 1}`} aria-pressed={p.id === panel.id} onClick={() => setPicked(p.id)}>{art(p)}<span>{i + 1}</span></button>)}
                </div>
            </div>
            <aside className="settings" aria-label={`Settings for ${name(panel).toLowerCase()}`}>
                <div className="settings-body" key={panel.id}>
                    <h2 className="display small">{name(panel)}</h2>
                    <p>{panel.kept ? `Kept ${cover ? 'covers' : 'panels'} are never redrawn. Press Kept to unlock it.` : drawing(panel) ? (cover ? 'Drawing from the cast and the place.' : 'Drawing from the cast, the place and the panel before it.')
                        : planChanged(story, panel) ? 'The plan, the cast or the place changed after this was drawn. Redraw it to match.' : panel.picture ? `Happy with it? Keep it, or redraw only this ${cover ? 'cover' : 'panel'}.` : cover ? 'Covers are optional. Each one is one more picture.' : 'Still a pencil plan.'}</p>
                    <PanelSettings session={session} story={story} panel={panel} cover={cover} onPage />
                </div>
                <div className="settings-foot">
                    {unseen.length > 0 && <div className="notice"><p>{unseen.map(m => m.name || 'Someone').join(' and ')} will be drawn from words only, because the reference drawing was made from a photo of a child. Redraw it in the cast first, so every panel matches.</p><button type="button" className="btn" onClick={() => go('cast')}>Open the cast</button></div>}
                    <Problem error={errors[`panel:${panel.id}`]} signIn={signIn} />
                    {panel.previous && !panel.kept && <button type="button" className="btn wide" disabled={drawing(panel)} onClick={() => { const { file, fromPhoto, drawnFrom, madeFrom } = panel.previous!; change(newPicture(panel, file, fromPhoto, drawnFrom, madeFrom)); }}>Use the other drawing</button>}
                    <button type="button" className={`btn ${panel.picture ? '' : 'wide'}`} disabled={panel.kept || anyDrawing} onClick={() => draw(panel.id)}><Icon name="redraw" />{drawing(panel) ? 'Drawing' : panel.picture ? 'Redraw' : cover ? 'Draw this cover' : 'Draw this panel'}</button>
                    {panel.picture && <button type="button" className="btn keep" aria-pressed={panel.kept} disabled={drawing(panel)} onClick={() => change({ kept: !panel.kept })}>{panel.kept ? 'Kept' : 'Keep it'}</button>}
                </div>
            </aside>
        </main>
    );
};
