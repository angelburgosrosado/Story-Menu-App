/** The short story being made: words and pictures together on one page, and everything about the selected part beside it. */
import './titleFonts';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StoredPicture } from './ComicPage';
import { Icon } from './Icon';
import { Change, drawPanel, drawRest, minorsAllowed, rewriteBlock, stopDrawing } from './make';
import { PanelSettings } from './PanelSettings';
import { Confirm, Problem, ScreenProps } from './parts';
import { picturePrice } from './price';
import { addAfter, addPage, changeBlock, isWords, joinBefore, moveBlock, movePage, newBlock, pageCount, pageNumber, removeBlock, removePage, typeWords, undrawn } from './prose';
import { Sketch } from './Sketch';
import { isSatire, changePanel, coversOf, describePlan, fromChildPhoto, newPicture, planChanged, titleStyleOf, wordsIn } from './story';
import { titleFont } from './titleFonts';
import type { Block, BlockKind, Panel } from './types';

const CHANGES: [Change, string][] = [['shorter', 'Shorter'], ['funnier', 'Funnier'], ['detail', 'More detail']];

export const WriteStep: React.FC<ScreenProps> = ({ session, view, account, providers, go, signIn, bar }) => {
    const { story, busy, errors } = view;
    const [picked, setPicked] = useState('');
    const [stopping, setStopping] = useState(false);
    /** Where the cursor goes once the page shows the change */
    const cursor = useRef<{ id: string; at: number } | null>(null);
    useEffect(() => {
        if (!cursor.current) return;
        const { id, at } = cursor.current;
        cursor.current = null;
        const field = document.getElementById(`words-${id}`) as HTMLTextAreaElement | null;
        field?.focus();
        field?.setSelectionRange(at, at);
    });

    const prose = story.prose || [], book = !!story.pictureBook;
    if (!prose.length) return (
        <main>
            <div className="intro"><h1 className="display small">Nothing is written yet</h1><p>Choose who is in it and where it happens, and the writer turns your idea into a story. You can change every word.</p></div>
            <div className="buttons">
                <button type="button" className="btn main" onClick={() => go('cast')}>Choose who is in it</button>
                <button type="button" className="btn" onClick={() => session.update(s => ({ ...s, prose: [newBlock('text')] }))}>Write it myself</button>
            </div>
        </main>
    );

    const front = coversOf(story).front;
    const block = prose.find(b => b.id === picked);
    const panel = picked === 'front' ? front : block?.panel ? story.panels.find(p => p.id === block.panel) : undefined;
    const drawing = (p: Panel) => busy.has(`panel:${p.id}`);
    const anyDrawing = [...story.panels, front].some(drawing), rest = busy.has('rest');
    const left = undrawn(story).length, price = picturePrice(providers, story);
    const failed = [front, ...story.panels].find(p => errors[`panel:${p.id}`] && p.id !== panel?.id);
    const pickPanel = (id: string) => setPicked(id === 'front' ? id : prose.find(b => b.panel === id)?.id || '');
    const change = (over: Partial<Panel>) => session.update(s => changePanel(s, panel!.id, p => ({ ...p, ...over })));
    const add = (kind: BlockKind) => {
        const { story: next, added } = addAfter(session.story, block!.id, kind);
        session.edit(() => next);
        setPicked(added);
    };
    const newPage = () => { const { story: next, added } = addPage(session.story, block!.id); session.edit(() => next); setPicked(added); };
    const dropPage = () => { session.edit(s => removePage(s, block!.id)); setPicked(''); };
    const remove = () => { session.edit(s => removeBlock(s, block!.id)); setPicked(''); };

    const type = (b: Block, value: string) => {
        const { story: next, focus } = typeWords(session.story, b.id, value);
        session.edit(() => next);
        if (focus) { cursor.current = { id: focus, at: 0 }; setPicked(focus); }
    };
    const key = (e: React.KeyboardEvent<HTMLTextAreaElement>, b: Block) => {
        const { selectionStart: from, selectionEnd: to, value } = e.currentTarget;
        if (from !== to || e.nativeEvent.isComposing) return;
        if (e.key === 'Backspace' && from === 0) {
            const joined = joinBefore(session.story, b.id);
            if (!joined) return;
            e.preventDefault();
            cursor.current = { id: joined.focus, at: joined.caret };
            session.edit(() => joined.story);
            setPicked(joined.focus);
        }
        // The arrow keys go on into the next paragraph, as they do in any document
        const step = e.key === 'ArrowUp' && from === 0 ? -1 : e.key === 'ArrowDown' && from === value.length ? 1 : 0;
        if (!step) return;
        for (let i = prose.indexOf(b) + step; prose[i]; i += step) if (isWords(prose[i])) {
            const field = document.getElementById(`words-${prose[i].id}`) as HTMLTextAreaElement | null;
            e.preventDefault();
            field?.focus();
            const at = step < 0 ? prose[i].text.length : 0;
            return field?.setSelectionRange(at, at);
        }
    };

    const pictures = prose.filter(b => b.kind === 'picture' && story.panels.some(p => p.id === b.panel));
    const nameOfPicture = (b: Block) => book ? `Page ${pageNumber(story, b.id)}` : `Picture ${pictures.indexOf(b) + 1}`;
    const art = (p: Panel, name: string) => (
        <>
            {p.picture ? <StoredPicture load={session.file} id={p.picture} alt="" /> : <Sketch story={story} panel={p} label="" shape={p.id === 'front' ? undefined : book ? 1 : prose.some(b => b.panel === p.id && b.beside) ? 3 / 4 : undefined} />}
            <span className="paper-tag">{drawing(p) ? 'Drawing' : !p.picture ? `${name}, planned` : planChanged(story, p) ? 'Plan changed' : p.kept ? 'Kept' : name}</span>
        </>
    );
    const picture = (b: Block) => {
        const p = story.panels.find(x => x.id === b.panel);
        if (!p) return null;
        return <button key={b.id} id={`picture-${b.id}`} type="button" className={`paper-picture ${b.beside ? 'is-beside' : 'is-wide'}`} aria-pressed={picked === b.id} aria-label={`${nameOfPicture(b)}. ${describePlan(story, p)}`} onClick={() => setPicked(b.id)}>{art(p, nameOfPicture(b))}</button>;
    };
    const words = (b: Block, i: number) => (
        <span key={b.id} className={`paper-words is-${b.kind}`} data-picked={picked === b.id || undefined} data-text={`${b.text || ' '} `} aria-busy={busy.has(`words:${b.id}`)}>
            <textarea id={`words-${b.id}`} rows={1} dir="auto" lang={story.language} maxLength={6000} value={b.text} readOnly={busy.has(`words:${b.id}`)} aria-label={b.kind === 'line' ? 'Big line' : `Paragraph ${prose.slice(0, i + 1).filter(isWords).length}`}
                placeholder={b.kind === 'line' ? 'One short sentence, set large' : 'Write here'} onFocus={() => setPicked(b.id)} onChange={e => type(b, e.target.value)} onKeyDown={e => key(e, b)} />
        </span>
    );

    // Their drawing goes back to a photo of a child, so it is not sent along
    const unseen = panel && providers && (isSatire(story) || !minorsAllowed(providers, 'image')) ? story.cast.filter(m => m.sheet && panel.characters.some(c => c.id === m.id) && fromChildPhoto(story, m)) : [];
    const working = block && busy.has(`words:${block.id}`);
    const shorten = (text: string) => text.length > 80 ? `${text.slice(0, 80).trimEnd()}…` : text;

    const jump = (id: string) => { setPicked(id); document.getElementById(`picture-${id}`)?.scrollIntoView({ block: 'center' }); };
    const thumb = (id: string, p: Panel, name: string) => (
        <button key={id} type="button" aria-pressed={picked === id} onClick={() => jump(id)}>
            <span className={`mini ${p.picture ? '' : 'is-planned'}`}>{p.picture ? <StoredPicture load={session.file} id={p.picture} alt="" /> : drawing(p) ? 'Drawing' : 'Planned'}</span>{name}
        </button>
    );
    const onward = rest ? <button type="button" className="btn main" disabled={stopping} onClick={() => { stopDrawing(session); setStopping(true); }}>{stopping ? 'Stopping after this one' : 'Stop after this picture'}</button>
        : left > 0 ? <button type="button" className="btn main" disabled={anyDrawing || !front.action.trim()} onClick={() => { if (!account) return signIn(); setStopping(false); void drawRest(session, providers); }}>{left === 1 ? 'Draw the last picture' : `Draw all ${left} pictures`}, {left * price} tokens</button>
            : !anyDrawing && <button type="button" className="btn main" onClick={() => go('share')}>Read and share it</button>;

    return (
        <main className="editor write-editor">
            {bar && createPortal(onward, bar)}
            <nav className="pages" aria-label="Pictures">
                {thumb('front', front, 'Cover')}
                {pictures.map(b => thumb(b.id, story.panels.find(p => p.id === b.panel)!, nameOfPicture(b)))}
            </nav>
            <div className="canvas">
                <p className="how-far" role="status">{book ? `${pageCount(story)} pages` : `${wordsIn(story).toLocaleString('en-US')} words`}. {anyDrawing ? 'Drawing now. You can keep working on the words.' : left ? `${left} ${left === 1 ? 'picture is' : 'pictures are'} still in pencil.` : 'Every picture is drawn.'}</p>
                {failed && <div className="notice bar-notice" role="alert"><p>{failed.id === 'front' ? 'The cover' : 'A picture'} couldn’t be drawn.</p><button type="button" className="btn" onClick={() => pickPanel(failed.id)}>See why</button></div>}
                <div className="table">
                    <div className={`story-paper ${book ? 'is-book' : ''}`} style={titleFont(titleStyleOf(story)) as React.CSSProperties}>
                        <button id="picture-front" type="button" className="paper-picture is-cover" aria-pressed={picked === 'front'} aria-label={`Cover. ${describePlan(story, front)}`} onClick={() => setPicked('front')}>{art(front, 'Cover')}</button>
                        <span className="paper-words is-title" data-text={`${story.title || 'Title'} `}><textarea rows={1} dir="auto" lang={story.language} maxLength={120} aria-label="Title" placeholder="Title" value={story.title} onFocus={() => setPicked('')} onChange={e => session.edit(s => ({ ...s, title: e.target.value.replace(/\n/g, ' ') }))} /></span>
                        {prose.map((b, i) => b.kind === 'picture' ? picture(b) : b.kind === 'gap'
                            ? <button key={b.id} type="button" className="paper-gap" aria-pressed={picked === b.id} onClick={() => setPicked(b.id)}>Pause</button> : words(b, i))}
                    </div>
                </div>
            </div>
            <aside className="settings pin" aria-label="Settings for the selected part">
                {panel ? <>
                    <div className="settings-body" key={panel.id}>
                        <h2 className="display small">{picked === 'front' ? 'Cover' : nameOfPicture(block!)}</h2>
                        <p className="quiet">{panel.kept ? 'Kept pictures are never redrawn. Press Kept to unlock it.' : planChanged(story, panel) ? 'The plan changed after this was drawn. Redraw it to match.' : panel.picture ? 'Happy with it? Keep it, or redraw only this one.' : 'Still a pencil plan. Changing it costs nothing.'}</p>
                        {block && !book && <fieldset className="choice"><legend>Size</legend><div className="chips">
                            <button type="button" className="chip" aria-pressed={!block.beside} onClick={() => session.edit(s => changeBlock(s, block.id, { beside: false }))}>Full width</button>
                            <button type="button" className="chip" aria-pressed={!!block.beside} onClick={() => session.edit(s => changeBlock(s, block.id, { beside: true }))}>Beside the words</button>
                        </div></fieldset>}
                        <PanelSettings session={session} story={story} panel={panel} cover={picked === 'front' ? 'front' : null} inStory />
                        {block && book && <div className="buttons">
                            <button type="button" className="btn" disabled={movePage(story, block.id, -1) === story} onClick={() => session.edit(s => movePage(s, block.id, -1))}>Page earlier</button>
                            <button type="button" className="btn" disabled={movePage(story, block.id, 1) === story} onClick={() => session.edit(s => movePage(s, block.id, 1))}>Page later</button>
                            <button type="button" className="btn" onClick={newPage}>Add a page after it</button>
                            {removePage(story, block.id) !== story && <Confirm className="link" label="Remove this page" question="Take out the picture and its words?" confirm="Remove" onConfirm={dropPage} />}
                        </div>}
                        {block && !book && <div className="buttons">
                            <button type="button" className="btn" disabled={prose[0] === block} onClick={() => session.edit(s => moveBlock(s, block.id, -1))}>Move up</button>
                            <button type="button" className="btn" disabled={prose[prose.length - 1] === block} onClick={() => session.edit(s => moveBlock(s, block.id, 1))}>Move down</button>
                            <Confirm className="link" label="Remove this picture" question="Take this picture out of the story?" confirm="Remove" onConfirm={remove} />
                        </div>}
                    </div>
                    <div className="settings-foot">
                        {unseen.length > 0 && <div className="notice"><p>{unseen.map(m => m.name || 'Someone').join(' and ')} will be drawn from words only, because the reference drawing was made from a photo of a child. Redraw it under People first, so every picture matches.</p><button type="button" className="btn" onClick={() => go('cast')}>Open People</button></div>}
                        <Problem error={errors[`panel:${panel.id}`]} signIn={signIn} />
                        {panel.previous && !panel.kept && <button type="button" className="btn wide" disabled={drawing(panel)} onClick={() => { const { file, fromPhoto, drawnFrom, madeFrom } = panel.previous!; change(newPicture(panel, file, fromPhoto, drawnFrom, madeFrom)); }}>Use the other drawing</button>}
                        <button type="button" className={`btn ${panel.picture ? '' : 'wide'}`} disabled={panel.kept || anyDrawing} onClick={() => { if (!account) return signIn(); void drawPanel(session, panel.id, providers); }}><Icon name="redraw" />{drawing(panel) ? 'Drawing' : `${panel.picture ? 'Redraw' : 'Draw it'} for ${price} tokens`}</button>
                        {panel.picture && <button type="button" className="btn keep" aria-pressed={panel.kept} disabled={drawing(panel)} onClick={() => change({ kept: !panel.kept })}>{panel.kept ? 'Kept' : 'Keep it'}</button>}
                    </div>
                </> : (
                    <div className="settings-body">
                        {!block ? <>
                            <h2>Click any part of the page to change it</h2>
                            <p className="quiet">Type in the text like in any document. Choose a picture to change what it shows before it is drawn.</p>
                        </> : <>
                            <h2>{block.kind === 'gap' ? 'Pause between scenes' : block.kind === 'line' ? 'Big line' : 'Paragraph'}</h2>
                            {isWords(block) && <>
                                {block.text.trim() && <p className="quiet picked-words" dir="auto">{shorten(block.text)}</p>}
                                {block.text.trim() && block.kind === 'text' && <fieldset className="choice"><legend>{working ? 'Writing it again' : 'Write it again, 1 token'}</legend><div className="chips">
                                    {CHANGES.map(([id, name]) => <button key={id} type="button" className="chip" disabled={working} onClick={() => account ? void rewriteBlock(session, block.id, id) : signIn()}>{name}</button>)}
                                </div></fieldset>}
                                <Problem error={errors[`words:${block.id}`]} signIn={signIn} />
                            </>}
                            <fieldset className="choice"><legend>Put after it</legend><div className="chips">
                                {book ? <button type="button" className="chip" onClick={newPage}>Page</button> : <>
                                    <button type="button" className="chip" onClick={() => add('picture')}>Picture</button>
                                    <button type="button" className="chip" onClick={() => add('gap')}>Pause</button>
                                </>}
                                <button type="button" className="chip" onClick={() => { const { story: next, added } = addAfter(session.story, block.id, 'text'); cursor.current = { id: added, at: 0 }; session.edit(() => next); setPicked(added); }}>Paragraph</button>
                            </div></fieldset>
                            <div className="chips">
                                {isWords(block) && <button type="button" className="chip" aria-pressed={block.kind === 'line'} onClick={() => session.edit(s => changeBlock(s, block.id, { kind: block.kind === 'line' ? 'text' : 'line' }))}>Set large</button>}
                                <button type="button" className="chip" disabled={working} onClick={remove}>Remove</button>
                            </div>
                        </>}
                    </div>
                )}
            </aside>
        </main>
    );
};
