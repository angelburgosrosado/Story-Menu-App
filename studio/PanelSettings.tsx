/** What can be changed about one panel. The storyboard and the page editor show the same settings beside the page. */
import React from 'react';
import { StoredPicture } from './ComicPage';
import { Icon, IconName } from './Icon';
import { Confirm } from './parts';
import type { Session } from './session';
import { Sketch } from './Sketch';
import { addPanelAfter, canDelete, changePanel, isPlacedByHand, movePanel, placeByApp, placeCharacter, SHOTS, SIDE_NAMES, SIDES, TIMES } from './story';
import type { Panel, Shot, Side, Story, Time } from './types';

const focus = (id: string) => requestAnimationFrame(() => {
    const field = document.getElementById(id);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
});
const MAX_LINES = 4;

/** The buttons beside the page. Each one works on the selected panel. */
export const Tools: React.FC<{ session: Session; story: Story; panel: Panel; cover?: boolean; pick: (id: string) => void }> = ({ session, story, panel, cover, pick }) => {
    const speaker = panel.characters.find(c => story.cast.some(m => m.id === c.id));
    const canMove = (by: -1 | 1) => !cover && movePanel(story.panels, panel.id, by) !== story.panels;
    const move = (by: -1 | 1) => session.edit(s => ({ ...s, panels: movePanel(s.panels, panel.id, by) }));
    const say = () => {
        session.edit(s => changePanel(s, panel.id, p => ({ ...p, dialogue: [...p.dialogue, { characterId: speaker!.id, text: '' }] })));
        focus(`line-${panel.dialogue.length}`);
    };
    const add = () => { const { panels, added } = addPanelAfter(story.panels, panel.id); session.edit(s => ({ ...s, panels })); pick(added); };
    const tool = (icon: IconName, label: string, onClick: () => void, off = false) => <button type="button" className="tool" title={label} aria-label={label} disabled={off} onClick={onClick}><Icon name={icon} size={22} /></button>;
    return (
        <div className="tools" role="group" aria-label="Tools for the selected panel">
            {tool('bubble', 'Add a speech bubble', say, cover || !speaker || panel.dialogue.length >= MAX_LINES)}
            {tool('caption', cover ? 'Write the words on the cover' : 'Write a caption', () => focus('panel-caption'))}
            {tool('person', 'Choose who is in it', () => focus('panel-who'))}
            {tool('place', 'Change the place', () => focus('panel-place'))}
            <span className="gap" />
            {tool('addPanel', 'Add a panel after this one', add, cover)}
            {tool('earlier', 'Move the panel earlier', () => move(-1), !canMove(-1))}
            {tool('later', 'Move the panel later', () => move(1), !canMove(1))}
        </div>
    );
};

export const PanelSettings: React.FC<{ session: Session; story: Story; panel: Panel; cover?: 'front' | 'back' | null; onPage?: boolean; /** A picture in a short story: nothing is written on it */ inStory?: boolean }> = ({ session, story, panel, cover, onPage, inStory }) => {
    const change = (over: Partial<Panel>) => session.edit(s => changePanel(s, panel.id, p => ({ ...p, ...over })));
    const setLine = (i: number, over: Partial<Panel['dialogue'][number]>) => change({ dialogue: panel.dialogue.map((d, n) => n === i ? { ...d, ...over } : d) });
    const speakers = story.cast.filter(c => panel.characters.some(p => p.id === c.id));
    const caption = { id: 'panel-caption', value: panel.caption, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ caption: e.target.value }) };
    return (
        <>
            {cover === 'front' && <label className="field">Title<input value={story.title} maxLength={120} placeholder="Give it a title" onChange={e => session.edit(s => ({ ...s, title: e.target.value }))} /></label>}
            {cover === 'front' && <label className="field">{inStory ? 'Line under the title' : 'Line at the bottom'}<input {...caption} maxLength={160} placeholder="Written by Ana" /></label>}
            {cover === 'back' && <label className="field">Words on the back<textarea {...caption} rows={3} maxLength={400} placeholder="A line or two that makes people want to read it." /></label>}
            <label className="field">What the picture shows<textarea rows={4} maxLength={1000} value={panel.action} onChange={e => change({ action: e.target.value })} /></label>
            {!cover && (
                <fieldset className="choice">
                    <legend>Shot</legend>
                    <div className="shots">
                        {(Object.keys(SHOTS) as Shot[]).map(shot => (
                            <button key={shot} type="button" aria-pressed={panel.shot === shot} onClick={() => change({ shot })}>
                                <span aria-hidden="true"><Sketch story={story} panel={{ ...panel, shot }} label="" /></span>{SHOTS[shot]}
                            </button>
                        ))}
                    </div>
                </fieldset>
            )}
            <fieldset className="choice">
                <legend>{cover ? 'On this cover' : inStory ? 'In this picture' : 'In this panel'}</legend>
                {story.cast.map((c, i) => {
                    const side = panel.characters.find(p => p.id === c.id)?.side || '';
                    return (
                        <label key={c.id} className={`where ${side ? '' : 'out'}`}>
                            <span className="face">{c.sheet ? <StoredPicture load={session.file} id={c.sheet} alt="" /> : <Icon name="person" />}</span>
                            <span dir="auto">{c.name || 'Unnamed'}</span>
                            <select id={i ? undefined : 'panel-who'} value={side} onChange={e => session.edit(s => changePanel(s, panel.id, p => placeCharacter(p, c.id, (e.target.value || null) as Side | null)))}>
                                <option value="">Not here</option>
                                {SIDES.map(s => <option key={s} value={s}>{SIDE_NAMES[s]}</option>)}
                            </select>
                        </label>
                    );
                })}
            </fieldset>
            <div className={cover ? '' : 'two'}>
                <label className="field">Place<select id="panel-place" value={panel.placeId} onChange={e => change({ placeId: e.target.value })}>
                    {!story.places.some(p => p.id === panel.placeId) && <option value={panel.placeId}>Choose a place</option>}
                    {story.places.map(p => <option key={p.id} value={p.id}>{p.name || 'Unnamed place'}</option>)}</select></label>
                {!cover && <label className="field">Time<select value={panel.time} onChange={e => change({ time: e.target.value as Time })}>{Object.entries(TIMES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>}
            </div>
            {!cover && !inStory && <>
                <label className="field">Caption<textarea {...caption} rows={2} maxLength={400} /></label>
                <fieldset className="choice speech">
                    <legend>Speech</legend>
                    {panel.dialogue.map((d, i) => (
                        <div key={i} className="line">
                            {speakers.length > 1 ? <select aria-label={`Who says line ${i + 1}`} value={d.characterId} onChange={e => setLine(i, { characterId: e.target.value })}>{speakers.map(s => <option key={s.id} value={s.id}>{s.name || 'Unnamed'}</option>)}</select>
                                : <strong>{speakers[0]?.name}</strong>}
                            <button type="button" className="tool small" title="Remove this line" aria-label={`Remove line ${i + 1}`} onClick={() => change({ dialogue: panel.dialogue.filter((_, n) => n !== i) })}><Icon name="close" size={16} /></button>
                            <textarea id={`line-${i}`} rows={2} aria-label={`Line ${i + 1}${speakers.length === 1 ? `, said by ${speakers[0].name}` : ''}`} maxLength={300} value={d.text} onChange={e => setLine(i, { text: e.target.value.replace(/\n/g, ' ') })} />
                        </div>
                    ))}
                    {!speakers.length ? <p className="quiet">Put someone in the panel to give them a line.</p>
                        : panel.dialogue.length < MAX_LINES && <button type="button" className="btn" onClick={() => { change({ dialogue: [...panel.dialogue, { characterId: speakers[0].id, text: '' }] }); focus(`line-${panel.dialogue.length}`); }}>Add speech</button>}
                </fieldset>
                {onPage && (isPlacedByHand(panel) ? <div className="by-hand"><p className="quiet">You placed the words in this panel by hand.</p><button type="button" className="btn" onClick={() => session.edit(s => changePanel(s, panel.id, placeByApp))}>Place them for me</button></div>
                    : (panel.caption.trim() || panel.dialogue.some(d => d.text.trim())) && <p className="quiet">Drag a bubble or a caption on the page to move it.</p>)}
            </>}
            {!inStory && <p className="quiet">Words sit on top of the art, so changing them never costs a redraw.</p>}
            {!cover && !inStory && canDelete(story, panel) && <Confirm key={panel.id} className="link" label="Delete this panel" question={`Delete this panel${panel.picture ? ' and its drawing' : ''}?`} confirm="Delete" onConfirm={() => session.edit(s => ({ ...s, panels: s.panels.filter(p => p.id !== panel.id) }))} />}
        </>
    );
};
