/** Prompt sandbox: tries out what today's Studio asks the writer and the artist, and compares the services. Nothing is saved, and the live site stays as it is. */
import React, { useEffect, useState } from 'react';
import { send } from '../../studio/api';
import { readPhoto, shrink, toDataUrl } from '../../studio/pictures';
import { applyWriting } from '../../studio/prose';
import { castBody, peopleIn, pictureBody, storyboardBody, storyBody } from '../../studio/requests';
import {
    applyStoryboard, applySuggestion, ART_STYLES, changePanel, COLORS, findPanel, Format, formatOf, GENRES, inFormat, lengthId, lengthsOf, missingForPlan, MOODS, newMember, newPlace, newStory, OWN_COLORS, PANEL_COUNTS, READERS, replaceIn,
} from '../../studio/story';
import type { CastMember, Panel, Place, Story, StoryLength } from '../../studio/types';
import { LANGUAGES } from '../../types';
import { Card, dollars, FIELD, LABEL, LINK, MAIN, PLAIN, Said, tokenCount, useAnswer, Waiting } from './parts';

interface Service { id: string; name: string; model: string; default: boolean; childPhotos: boolean; cost?: number }
interface Services { text: Service[]; image: Service[] }
/** `child` is missing until somebody says whether anyone in it is under 18 */
interface Photo { image: string; child?: boolean }
type Photos = Record<string, Photo | undefined>;
interface Made { model: string; seconds: number; cost: number; tokens: number }
type Try = { service: Service; note?: string } & ({ at: 'busy' } | { at: 'failed'; error: string } | ({ at: 'done'; imageUrl: string } & Made));
interface Run { id: number; about: string; changed: boolean; tries: Try[] }

const FORMATS: Partial<Record<Format, string>> = { story: 'Short story', 'picture-book': 'Picture book', comic: 'Comic' };
const messageOf = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';

/** Something to test with straight away */
const example = (): Story => {
    const cast = [
        newMember({ name: 'Nora', description: 'A woman of 34 with short black curls, brown skin and round glasses, in a mustard raincoat and dark jeans.' }),
        newMember({ name: 'Theo', description: 'A tall man of 60 with a gray beard and pale skin, in a navy sweater and a red knitted cap.' }),
    ];
    return {
        ...newStory('story'), length: 'quick', panelCount: 4, cast, places: [newPlace({ name: 'The old lighthouse', description: 'A white stone lighthouse on a rocky point, in gray morning light.', landmarks: ['a blue wooden door', 'an iron lamp', 'a stack of lobster pots'] })],
        premise: 'Nora comes to close down a lighthouse. Theo, its last keeper, has one night to show her why it should stay.',
    };
};

const Choose: React.FC<{ label: string; value: string; options: Record<string, string> | string[]; any?: string; disabled?: boolean; onPick: (value: string) => void }> = ({ label, value, options, any, disabled, onPick }) => (
    <label className={LABEL}>{label}
        <select className={FIELD} value={value} disabled={disabled} onChange={e => onPick(e.target.value)}>
            {any && <option value="">{any}</option>}
            {(Array.isArray(options) ? options.map(o => [o, o]) : Object.entries(options)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
    </label>
);

interface Asked { instructions: string; added: string; form?: unknown; pictures: string[] }
/** The words that go to the service. `mine` is what was typed instead of the Studio's. */
const Instructions: React.FC<{ name: string; body: object; mine?: string; setMine: (words?: string) => void }> = ({ name, body, mine, setMine }) => {
    const [open, setOpen] = useState(false);
    const [asked, setAsked] = useState<Asked>();
    const [error, setError] = useState('');
    const key = JSON.stringify(body);
    useEffect(() => {
        if (!open) return;
        let current = true;
        const wait = setTimeout(() => send('POST', '/api/ai/sandbox-words', JSON.parse(key)).then(
            answer => { if (current) { setAsked(answer); setError(''); } }, e => { if (current) { setAsked(undefined); setError(messageOf(e)); } }), 400);
        return () => { current = false; clearTimeout(wait); };
    }, [open, key]);
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-700">{mine === undefined ? 'Uses the same instructions as the Studio.' : <strong>Uses your instructions. The Studio keeps its own.</strong>}</p>
                <button type="button" className={`text-sm ${LINK}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show and change'} the {name} instructions</button>
            </div>
            {open && (error ? <p role="alert" className="mt-3 text-sm text-red-900">{error}</p> : !asked ? <p className="mt-3 text-sm text-slate-600">Loading…</p> : (
                <div className="mt-3 space-y-3">
                    <label className={LABEL}>Instructions for this test
                        <textarea className={`${FIELD} h-80 font-mono text-xs leading-relaxed`} value={mine ?? asked.instructions} onChange={e => setMine(e.target.value)} />
                    </label>
                    {mine !== undefined && <p className="text-sm text-slate-700">Changes you make to the setup no longer reach these words. <button type="button" className={LINK} onClick={() => setMine(undefined)}>Go back to the Studio’s instructions</button></p>}
                    {asked.added && <div><p className="text-sm font-semibold text-slate-800">Always added at the end</p><pre className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{asked.added}</pre></div>}
                    {asked.pictures.length > 0 && <div><p className="text-sm font-semibold text-slate-800">Photos sent along, and what the AI is told about them</p><ol className="mt-1 list-decimal pl-5 text-xs text-slate-700">{asked.pictures.map((p, i) => <li key={i}>{p}</li>)}</ol></div>}
                    {!!asked.form && <details><summary className="cursor-pointer text-sm font-semibold text-slate-800">The answer form the writer fills in</summary><pre className="mt-1 max-h-80 overflow-auto text-xs text-slate-700" tabIndex={0}>{JSON.stringify(asked.form, null, 2)}</pre></details>}
                </div>
            ))}
        </div>
    );
};

const Person: React.FC<{ person: CastMember; photo?: Photo; change: (over: Partial<CastMember>) => void; setPhoto: (photo?: Photo) => void; remove: () => void }> = ({ person, photo, change, setPhoto, remove }) => {
    const [error, setError] = useState('');
    const who = person.name || 'this character';
    const pick = async (file?: File) => {
        if (!file) return;
        setError('');
        try { setPhoto({ image: await toDataUrl(await shrink(await readPhoto(file), 1024, 0.85)) }); } catch { setError(`Couldn’t open ${file.name}. Try a JPEG or PNG.`); }
    };
    return (
        <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">{person.name || 'New character'}</legend>
            <label className={LABEL}>Name<input className={FIELD} value={person.name} onChange={e => change({ name: e.target.value })} /></label>
            <label className={LABEL}>What they look like<textarea className={`${FIELD} h-20`} value={person.description} onChange={e => change({ description: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" checked={person.under18} onChange={e => change({ under18: e.target.checked })} /> This character is under 18</label>
            {photo ? (
                <div className="flex gap-3">
                    <img src={photo.image} alt={`Photo of ${who}`} className="h-20 w-20 rounded object-cover" />
                    <div className="space-y-2 text-sm text-slate-800">
                        <fieldset>
                            <legend className="font-semibold">Is anyone in this photo under 18?</legend>
                            {[['Yes', true], ['No', false]].map(([label, child]) => (
                                <label key={String(label)} className="mr-4 inline-flex items-center gap-2"><input type="radio" name={`child-${person.id}`} checked={photo.child === child} onChange={() => setPhoto({ ...photo, child: child as boolean })} /> {label as string}</label>
                            ))}
                        </fieldset>
                        <button type="button" className={LINK} onClick={() => setPhoto(undefined)}>Remove the photo</button>
                    </div>
                </div>
            ) : <label className={LABEL}>Close-up photo, if you like<input type="file" accept="image/*,.heic,.heif" className="mt-1 block w-full text-sm font-normal text-slate-700" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>}
            {error && <p role="alert" className="text-sm text-red-900">{error}</p>}
            <button type="button" className={`text-sm ${LINK}`} onClick={remove}>Remove {who}</button>
        </fieldset>
    );
};

const Written: React.FC<{ story: Story }> = ({ story }) => (
    <div className="max-h-[32rem] space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-4 text-sm leading-relaxed text-slate-900" tabIndex={0} aria-label="What was written">
        <h3 className="text-lg font-bold">{story.title}</h3>
        {story.prose ? story.prose.map(b => b.kind === 'picture' ? <p key={b.id} className="rounded bg-slate-100 p-2 text-xs text-slate-700">Picture {story.panels.findIndex(p => p.id === b.panel) + 1}: {findPanel(story, b.panel!)?.action}</p>
            : b.kind === 'gap' ? <hr key={b.id} /> : <p key={b.id} className={b.kind === 'line' ? 'text-base font-bold' : ''}>{b.text}</p>)
            : <ol className="space-y-3">{story.panels.map((p, i) => (
                <li key={p.id}>
                    <p className="rounded bg-slate-100 p-2 text-xs text-slate-700">Panel {i + 1}: {p.action}</p>
                    {p.caption && <p className="mt-1 italic">{p.caption}</p>}
                    {p.dialogue.map((d, n) => <p key={n} className="mt-1"><strong>{story.cast.find(c => c.id === d.characterId)?.name}:</strong> {d.text}</p>)}
                </li>
            ))}</ol>}
    </div>
);

const madeLine = ({ model, seconds, cost, tokens }: Made) => `${model}, ${Math.round(seconds)} seconds. Cost us about ${dollars(cost)}, or ${tokenCount(tokens)}.`;

const RunCard: React.FC<{ run: Run }> = ({ run }) => (
    <section className="border-t border-slate-200 pt-4">
        <h3 className="text-sm font-bold text-slate-800">{run.about}</h3>
        <p className="text-xs text-slate-600">{run.changed ? 'With your instructions' : 'With the Studio’s instructions'}</p>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
            {run.tries.map(t => (
                <figure key={t.service.id} className="min-w-0">
                    <figcaption className="text-sm font-semibold text-slate-900">{t.service.name}</figcaption>
                    {t.at === 'busy' ? <p role="status" className="mt-2 rounded-lg bg-slate-100 p-6 text-sm text-slate-700">Drawing…</p>
                        : t.at === 'failed' ? <p role="alert" className="mt-2 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">{t.error}</p>
                            : <><a href={t.imageUrl} download={`${t.service.id}-${run.id}.jpg`} title="Download"><img src={t.imageUrl} alt={`Drawn by ${t.service.name}`} className="mt-2 w-full rounded-lg" /></a><p className="mt-1 text-xs text-slate-600">{madeLine(t)}</p></>}
                    {t.note && <p className="mt-1 text-xs text-slate-700">{t.note}</p>}
                </figure>
            ))}
        </div>
    </section>
);

export const SandboxView: React.FC = () => {
    const { data, failed, again } = useAnswer<Services>('/api/ai/sandbox-services');
    return data ? <Sandbox services={data} /> : <Waiting failed={failed} again={again} />;
};

const Sandbox: React.FC<{ services: Services }> = ({ services }) => {
    const [story, setStory] = useState(example);
    const [photos, setPhotos] = useState<Photos>({});
    const [writer, setWriter] = useState((services.text.find(s => s.default) || services.text[0])?.id || '');
    const [artists, setArtists] = useState(services.image.map(s => s.id));
    const [pictureId, setPictureId] = useState('front');
    const [writeWords, setWriteWords] = useState<string>();
    const [drawWords, setDrawWords] = useState<string>();
    const [busy, setBusy] = useState<'cast' | 'write' | 'draw'>();
    const [said, setSaid] = useState<{ at: 'cast' | 'write' | 'draw'; ok: boolean; text: string }>();
    const [runs, setRuns] = useState<Run[]>([]);

    const set = (over: Partial<Story>) => setStory(s => ({ ...s, ...over }));
    const format = formatOf(story), comic = format === 'comic';
    const setFormat = (to: Format) => {
        setStory(s => ({ ...inFormat(s, to), panels: [], prose: undefined, covers: undefined, title: '' }));
        setPictureId('front'); setWriteWords(undefined); setDrawWords(undefined);
    };
    const pictures: Record<string, string> = { front: 'Front cover', ...Object.fromEntries(story.panels.map((p, i) => [p.id, `${comic ? 'Panel' : 'Picture'} ${i + 1}`])), ...(comic && { back: 'Back cover' }) };
    const panel = findPanel(story, pictureId) || findPanel(story, 'front')!;
    const pickPicture = (id: string) => { setPictureId(id); setDrawWords(undefined); };
    const changePicture = (over: Partial<Panel>) => setStory(s => changePanel(s, panel.id, p => ({ ...p, ...over })));

    const writeBody = { format, ...(comic ? storyboardBody(story) : storyBody(story)) };
    const chosen = services.image.filter(s => artists.includes(s.id));
    const given = peopleIn(story, panel).flatMap(({ id, name }) => { const photo = photos[id]; return photo ? [{ id, name, ...photo }] : []; });
    /** A photo with a child in it only goes to a service that is approved for it, as in the Studio */
    const drawBody = (service?: Service) => {
        const sent = given.filter(p => p.child === false || (p.child && service?.childPhotos));
        return { ...pictureBody(story, panel), references: sent.map(({ id, name, image }) => ({ role: 'face', id, name, image })), containsMinors: sent.some(p => p.child) };
    };
    const unanswered = given.find(p => p.child === undefined);

    const attempt = async (at: 'cast' | 'write' | 'draw', run: () => Promise<string | void>) => {
        setBusy(at); setSaid(undefined);
        try { const text = await run(); if (text) setSaid({ at, ok: true, text }); } catch (e) { setSaid({ at, ok: false, text: messageOf(e) }); } finally { setBusy(undefined); }
    };
    const fillIn = () => attempt('cast', async () => {
        const empty = { ...story, cast: [], places: [] };
        const suggestion = await send('POST', '/api/ai/suggest-cast', castBody(empty));
        setStory(s => ({ ...applySuggestion({ ...s, cast: [], places: [] }, suggestion), panels: [], prose: undefined, covers: undefined, title: '' }));
        setPhotos({}); pickPicture('front');
    });
    const write = () => attempt('write', async () => {
        const missing = missingForPlan(story);
        if (missing) throw new Error(missing);
        const { result, ...made } = await send('POST', '/api/ai/sandbox-write', { ...writeBody, provider: writer, instructions: writeWords });
        setStory(s => comic ? applyStoryboard(s, result) : applyWriting(s, result));
        pickPicture('front');
        return madeLine(made);
    });
    const draw = () => attempt('draw', async () => {
        if (!panel.action.trim()) throw new Error('Say what the picture shows first.');
        if (unanswered) throw new Error(`Say whether anyone in the photo of ${unanswered.name || 'this character'} is under 18.`);
        const id = Date.now(), update = (service: string, over: Try) => setRuns(all => all.map(r => r.id === id ? { ...r, tries: r.tries.map(t => t.service.id === service ? over : t) } : r));
        const tries = chosen.map((service): Try => ({ service, at: 'busy', ...(given.some(p => p.child) && !service.childPhotos && { note: 'The photo with someone under 18 was left out, and the description used instead.' }) }));
        setRuns(all => [{ id, about: `${pictures[panel.id]}, ${story.artStyle}`, changed: drawWords !== undefined, tries }, ...all].slice(0, 6));
        await Promise.all(tries.map(async ({ service, note }) => {
            try { update(service.id, { service, note, at: 'done', ...await send('POST', '/api/ai/sandbox-draw', { ...drawBody(service), provider: service.id, instructions: drawWords }) }); }
            catch (e) { update(service.id, { service, note, at: 'failed', error: messageOf(e) }); }
        }));
    });
    const saidAt = (at: 'cast' | 'write' | 'draw') => said?.at === at ? <Said said={said} /> : null;
    const cost = chosen.reduce((sum, s) => sum + (s.cost || 0), 0);

    return (
        <div className="space-y-4 bg-slate-50 p-3 md:p-6">
            <p className="max-w-3xl text-sm text-slate-700">Try what the Studio asks the AI services, change the words for one test, and compare the pictures. Nothing here is saved or changes the live site. Every test uses real AI, so it costs money and takes tokens from your account.</p>

            <Card title="1. Set up the test">
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Choose label="Format" value={format} options={FORMATS} disabled={!!busy} onPick={v => setFormat(v as Format)} />
                    {comic ? <Choose label="Length" value={String(story.panelCount)} options={Object.fromEntries(PANEL_COUNTS.map(n => [n, `${n} panels`]))} onPick={v => set({ panelCount: Number(v) })} />
                        : <Choose label="Length" value={lengthId(story)} options={Object.fromEntries(Object.entries(lengthsOf(story)).map(([id, l]) => [id, `${l.name}, about ${l.words} words`]))} onPick={v => set({ length: v as StoryLength })} />}
                    <Choose label="Picture style" value={story.artStyle} options={Object.keys(ART_STYLES)} onPick={artStyle => set({ artStyle })} />
                    <Choose label="Colors" value={OWN_COLORS.includes(story.artStyle) ? '' : story.colors || ''} any={OWN_COLORS.includes(story.artStyle) ? 'This style has its own' : 'Any colors'} options={Object.keys(COLORS)} disabled={OWN_COLORS.includes(story.artStyle)} onPick={colors => set({ colors })} />
                    <Choose label="Kind of story" value={story.genre || ''} any="Any kind" options={GENRES} onPick={genre => set({ genre })} />
                    <Choose label="Mood" value={story.mood || ''} any="Any mood" options={MOODS} onPick={mood => set({ mood })} />
                    <Choose label="Made for" value={story.readers || ''} any="Anyone" options={Object.keys(READERS)} onPick={readers => set({ readers })} />
                    <Choose label="Written in" value={story.language} options={Object.fromEntries(LANGUAGES.map(l => [l.code, l.name]))} onPick={language => set({ language, readIn: language })} />
                </div>
                <label className={`${LABEL} mt-4`}>What happens<textarea className={`${FIELD} h-24`} value={story.premise} onChange={e => set({ premise: e.target.value })} /></label>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button type="button" className={PLAIN} disabled={!!busy || !story.premise.trim()} onClick={() => void fillIn()}>{busy === 'cast' ? 'Suggesting…' : 'Replace the characters and place to fit this idea'}</button>
                    {saidAt('cast')}
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {story.cast.map(person => (
                        <Person key={person.id} person={person} photo={photos[person.id]} setPhoto={photo => setPhotos(all => ({ ...all, [person.id]: photo }))}
                            change={over => setStory(s => ({ ...s, cast: replaceIn(s.cast, person.id, over) }))} remove={() => set({ cast: story.cast.filter(c => c.id !== person.id) })} />
                    ))}
                    {story.places.map(place => <PlaceFields key={place.id} place={place} change={over => setStory(s => ({ ...s, places: replaceIn(s.places, place.id, over) }))} />)}
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                    <button type="button" className={PLAIN} disabled={story.cast.length >= 4} onClick={() => set({ cast: [...story.cast, newMember()] })}>Add a character</button>
                    {!story.places.length && <button type="button" className={PLAIN} onClick={() => set({ places: [newPlace()] })}>Add a place</button>}
                </div>
            </Card>

            <Card title="2. Write">
                <p className="mt-1 text-sm text-slate-700">You can skip this and draw the front cover from your idea.</p>
                <div className="mt-3 space-y-4">
                    <div className="max-w-sm"><Choose label="Writer" value={writer} options={Object.fromEntries(services.text.map(s => [s.id, `${s.name}${s.default ? ' (used on the live site)' : ''}`]))} onPick={setWriter} /></div>
                    <Instructions name="writing" body={{ job: 'write', ...writeBody }} mine={writeWords} setMine={setWriteWords} />
                    <button type="button" className={MAIN} disabled={!!busy || !writer} onClick={() => void write()}>{busy === 'write' ? 'Writing, this can take a minute…' : `Write the ${FORMATS[format].toLowerCase()}`}</button>
                    {saidAt('write')}
                    {story.panels.length > 0 && <Written story={story} />}
                </div>
            </Card>

            <Card title="3. Draw and compare">
                <div className="mt-3 space-y-4">
                    <div className="max-w-sm"><Choose label="Picture" value={panel.id} options={pictures} onPick={pickPicture} /></div>
                    <label className={LABEL}>What it shows<textarea className={`${FIELD} h-24`} value={panel.action} onChange={e => changePicture({ action: e.target.value })} /></label>
                    <fieldset>
                        <legend className={LABEL}>Who draws it</legend>
                        <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
                            {services.image.map(s => (
                                <label key={s.id} className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" checked={artists.includes(s.id)} onChange={e => setArtists(all => e.target.checked ? [...all, s.id] : all.filter(a => a !== s.id))} /> {s.name}, about {dollars(s.cost || 0)}{s.default && ' (used on the live site)'}</label>
                            ))}
                        </div>
                    </fieldset>
                    <Instructions name="drawing" body={{ job: 'draw', ...drawBody(chosen[0]) }} mine={drawWords} setMine={setDrawWords} />
                    <p className="text-sm text-slate-700">The Studio also shows the artist its earlier drawings of the characters and, in comics, the place. This test sends only the words and your photos, so faces can differ more here.</p>
                    <button type="button" className={MAIN} disabled={!!busy || !chosen.length} onClick={() => void draw()}>{busy === 'draw' ? 'Drawing…' : chosen.length ? `Draw with ${chosen.length} ${chosen.length === 1 ? 'service' : 'services'}, about ${dollars(cost)}` : 'Choose who draws it'}</button>
                    {saidAt('draw')}
                    {runs.map(run => <RunCard key={run.id} run={run} />)}
                </div>
            </Card>
        </div>
    );
};

const PlaceFields: React.FC<{ place: Place; change: (over: Partial<Place>) => void }> = ({ place, change }) => (
    <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Place</legend>
        <label className={LABEL}>Name of the place<input className={FIELD} value={place.name} onChange={e => change({ name: e.target.value })} /></label>
        <label className={LABEL}>What it looks like<textarea className={`${FIELD} h-20`} value={place.description} onChange={e => change({ description: e.target.value })} /></label>
        <label className={LABEL}>Things that don’t move, from left to right, one on each line<textarea className={`${FIELD} h-20`} value={place.landmarks.join('\n')} onChange={e => change({ landmarks: e.target.value.split('\n') })} /></label>
    </fieldset>
);
