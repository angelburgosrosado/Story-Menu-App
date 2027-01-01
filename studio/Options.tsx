/** How the comic looks and reads. The dashboard and the cast page show the same choices. */
import React from 'react';
import { Languages } from './parts';
import { isCartoonOnly, SATIRE_STYLE } from '../publicPeople';
import type { Session, SessionView } from './session';
import { ART_STYLES, COLORS, GENRES, isSatire, isShortStory, lengthId, lengthsOf, MOODS, OLD_READERS, OWN_COLORS, PANEL_COUNTS, READERS } from './story';
import type { Story, StoryLength } from './types';

const ART: Record<string, string> = {
    'Modern editorial': 'editorial', 'Painted 3D': 'painted3d', 'Cinematic light': 'cinematic', 'Clay and knit': 'clay', 'Bold ink print': 'inkprint',
    'Bold ink and flat color': 'ink', 'Soft watercolor': 'watercolor', 'Color anime': 'anime', 'Black and white manga': 'manga', '3D cartoon film': 'film3d',
    'Classic newspaper strip': 'newspaper', 'Painted graphic novel': 'painted', 'Vintage superhero': 'vintage', 'Realistic comic': 'realistic', 'Noir ink': 'noir',
    'Cut paper': 'papercut', 'Block world': 'blocks', 'Pixel art': 'pixel', 'Retro science fiction': 'retroscifi', 'Simple lines': 'minimal',
};
export const styleArt = (style: string) => `/studio/styles/${ART[style] || 'ink'}.webp`;

/** The same scene drawn in every style, so the difference is easy to see */
export const StyleGallery: React.FC<{ value: string; onPick: (style: string) => void }> = ({ value, onPick }) => (
    <div className="gallery" role="group" aria-label="Picture style">
        {Object.keys(ART_STYLES).map(name => (
            <button key={name} type="button" className="tile" aria-pressed={value === name} onClick={() => onPick(name)}>
                <img src={styleArt(name)} alt="" width="640" height="480" loading="lazy" />
                <span>{name}</span>
            </button>
        ))}
    </div>
);

const STRIP = 8;
/** The same choice as a strip of small pictures. A style picked on the full page comes first. */
export const StyleStrip: React.FC<{ value: string; onPick: (style: string) => void }> = ({ value, onPick }) => {
    const first = Object.keys(ART_STYLES).slice(0, STRIP);
    return (
        <div className="style-strip" role="group" aria-label="Picture style">
            {(first.includes(value) || !(value in ART_STYLES) ? first : [value, ...first.slice(0, STRIP - 1)]).map(name => <button key={name} type="button" title={name} aria-label={name} aria-pressed={value === name} onClick={() => onPick(name)}><img src={styleArt(name)} alt="" width="640" height="480" /></button>)}
        </div>
    );
};

const Pick: React.FC<{ label: string; any: string; options: string[]; value: string | undefined; onPick: (value: string) => void; disabled?: boolean }> = ({ label, any, options, value, onPick, disabled }) => (
    <label className="field">{label}
        <select value={value || ''} disabled={disabled} onChange={e => onPick(e.target.value)}>
            <option value="">{any}</option>
            {options.map(o => <option key={o}>{o}</option>)}
        </select>
    </label>
);

/** Why the style can't be changed */
export const SatireNote: React.FC<{ story: Story }> = ({ story }) => {
    const names = story.cast.filter(c => isCartoonOnly(c.figure)).map(c => c.name).join(', ');
    return <p className="notice">With {names} in it, every picture is a satire cartoon drawn by Google. Pictures of them are marked “AI satire, not a real event”.</p>;
};

export const StoryOptions: React.FC<{ session: Session; view: SessionView; withStyle?: boolean; /** The dashboard has its own buttons for mood and length */ dashboard?: boolean; children?: React.ReactNode }> = ({ session, view: { story }, withStyle, dashboard, children }) => {
    const set = (change: Partial<Story>) => session.edit(s => ({ ...s, ...change }));
    const satire = isSatire(story), ownColors = satire || OWN_COLORS.includes(story.artStyle);
    return (
        <div className="options">
            {withStyle && <label className="field">Picture style<select value={satire ? SATIRE_STYLE : story.artStyle} disabled={satire} onChange={e => set({ artStyle: e.target.value })}>{(satire ? [SATIRE_STYLE] : Object.keys(ART_STYLES)).map(n => <option key={n}>{n}</option>)}</select></label>}
            <Pick label="Colors" any={ownColors ? 'Set by the style' : 'Up to the artist'} options={Object.keys(COLORS)} value={ownColors ? '' : story.colors} disabled={ownColors} onPick={colors => set({ colors })} />
            <Pick label="Kind of story" any="Any kind" options={GENRES} value={story.genre} onPick={genre => set({ genre })} />
            {!dashboard && <Pick label="Mood" any="Fits the story" options={MOODS} value={story.mood} onPick={mood => set({ mood })} />}
            <Pick label="Made for" any="Everyone" options={[...Object.keys(OLD_READERS).filter(r => r === story.readers), ...Object.keys(READERS)]} value={story.readers} onPick={readers => set({ readers })} />
            {isShortStory(story) && <label className="field">Told by<select value={story.toldByCharacter ? 'character' : ''} onChange={e => set({ toldByCharacter: e.target.value === 'character' })}><option value="">A narrator</option><option value="character">Someone in it</option></select></label>}
            {!dashboard && isShortStory(story) && <label className="field">Length<select value={lengthId(story)} onChange={e => set({ length: e.target.value as StoryLength })}>{Object.entries(lengthsOf(story)).map(([id, l]) => <option key={id} value={id}>{l.name}, {l.words.toLocaleString('en-US')} words</option>)}</select></label>}
            {!dashboard && !isShortStory(story) && <label className="field">Length<select value={story.panelCount} onChange={e => set({ panelCount: Number(e.target.value) })}>{PANEL_COUNTS.map(n => <option key={n} value={n}>{n} panels</option>)}</select></label>}
            <Languages label="Written in" value={story.language} disabled={story.panels.length > 0} onPick={language => set({ language, readIn: language })} />
            {children}
        </div>
    );
};
