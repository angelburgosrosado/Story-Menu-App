import React, { useEffect, useState } from 'react';
import { ReaderPages } from './Choice';
import { Lettering, StoredPicture } from './ComicPage';
import { Cover } from './Covers';
import { makePdf } from './exportPdf';
import { findHeads, narrate, readIn } from './make';
import { Confirm, Languages, Problem, ScreenProps } from './parts';
import { coversOf, describePlan, isTranslated, letteringOf, readable, SHOTS, spokenWords, titleOf, wordsOf } from './story';
import type { CoverKind, Panel } from './types';

export const ShareStep: React.FC<ScreenProps> = ({ session, view, account, go, signIn }) => {
    const { story, busy, errors, shareToken } = view;
    const [copied, setCopied] = useState('');
    const drawn = story.panels.filter(p => p.picture);
    const { panels: shown, choice } = readable(story);
    const left = story.panels.length - drawn.length;
    const translated = story.readIn !== story.language;
    const lettering = (p: Panel) => letteringOf(p, wordsOf(story, p));
    useEffect(() => { if (account) void findHeads(session); }, [session, account]);
    const covers = coversOf(story);
    const coverOnPage = (kind: CoverKind) => covers[kind].picture && (
        <Cover kind={kind} load={session.file} picture={covers[kind].picture} alt={describePlan(story, covers[kind])} title={titleOf(story)} line={wordsOf(story, covers[kind]).caption} />
    );
    const silent = drawn.filter(p => { const w = spokenWords(story, p); return w && p.narration?.words !== w; }).length;

    if (!shown.length) return (
        <main>
            <div className="intro"><h1 className="display small">Share your comic</h1><p>Finished panels show up here. Draw the first one to get started.</p></div>
            <div><button type="button" className="btn main" onClick={() => go('draw')}>Go to drawing</button></div>
        </main>
    );

    const copyLink = () => session.run('share', async () => {
        await findHeads(session);
        const token = shareToken || await session.share(true);
        // A changed comic has to reach the account before the link shows it
        await session.sync();
        const link = `${window.location.origin}/read/${token}`;
        await navigator.clipboard.writeText(link).then(() => setCopied('yes'), () => setCopied('no'));
    });
    const download = () => session.run('pdf', async () => {
        if (account) await findHeads(session);
        const panels = [];
        for (const { id } of shown) {
            const p = session.story.panels.find(x => x.id === id)!;
            const picture = await session.file(p.picture!);
            if (!picture) throw new Error('One of the drawings is still on another device. Open the comic there and try again.');
            panels.push({ path: p.path, shot: p.shot, picture, words: lettering(p) });
        }
        const coverFor = async (kind: CoverKind) => {
            if (!covers[kind].picture) return undefined;
            const picture = await session.file(covers[kind].picture);
            if (!picture) throw new Error('One of the covers is still on another device. Open the comic there and try again.');
            return { picture, line: wordsOf(story, covers[kind]).caption };
        };
        const url = URL.createObjectURL(await makePdf(titleOf(story), panels, await coverFor('front'), await coverFor('back'), choice && { ...choice, language: story.readIn }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(titleOf(story) || 'comic').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.pdf`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    const pickLanguage = (code: string) => {
        if (code === story.language || isTranslated(story, code)) return session.update(s => ({ ...s, readIn: code }));
        if (!account) return signIn();
        void readIn(session, code);
    };

    return (
        <main>
            <div className="split">
                <div className="page-column stack">
                    {coverOnPage('front')}
                    <ReaderPages panels={shown} choice={choice} after={coverOnPage('back')} render={(p: Panel) => (
                        <div className="comic-panel"><StoredPicture load={session.file} id={p.picture!} alt={`${SHOTS[p.shot]} view. ${describePlan(story, p)}`} /><Lettering words={lettering(p)} /></div>
                    )} />
                </div>
                <aside className="stack">
                    <h1 className="display small" dir="auto">{titleOf(story) || 'Your comic'}</h1>
                    {left > 0 && <div className="notice"><p>{left === 1 ? '1 panel is' : `${left} panels are`} still in pencil, so {left === 1 ? 'it isn’t' : 'they aren’t'} in the comic yet.{story.choice && !choice && ' The question shows up once both endings have a drawing.'}</p><button type="button" className="btn" onClick={() => go('draw')}>Keep drawing</button></div>}
                    {!covers.front.picture && <div className="buttons"><button type="button" className="btn" onClick={() => go('draw')}>Add covers</button><span className="quiet">Under the page, when you draw.</span></div>}
                    {translated
                        ? <label className="field">Title in this language<input value={titleOf(story)} maxLength={120} onChange={e => session.update(s => {
                            const t = s.translations[s.readIn];
                            return t ? { ...s, translations: { ...s.translations, [s.readIn]: { ...t, title: e.target.value } } } : s;
                        })} /></label>
                        : <label className="field">Title<input value={story.title} maxLength={120} placeholder="Give it a title" onChange={e => session.update(s => ({ ...s, title: e.target.value }))} /></label>}
                    <Languages label="Read it in" value={story.readIn} disabled={busy.has('translate')} onPick={pickLanguage} />
                    {busy.has('translate') && <p role="status">Translating the words. The art stays the same.</p>}
                    {translated && !isTranslated(story, story.readIn) && !busy.has('translate') && (
                        <div className="notice"><p>Some words changed after the translation, so those panels show the original.</p><button type="button" className="btn" onClick={() => account ? void readIn(session, story.readIn) : signIn()}>Translate again</button></div>
                    )}
                    <Problem error={errors.translate} signIn={signIn} />
                    <div className="stack tight">
                        <label className="check"><input type="checkbox" checked={story.readAloud} disabled={busy.has('narrate')} onChange={e => {
                            const readAloud = e.target.checked;
                            if (readAloud && !account) return signIn();
                            session.update(s => ({ ...s, readAloud }));
                            if (readAloud) void narrate(session);
                        }} /><span><strong>Read aloud.</strong> An AI voice reads each panel as it comes into view.</span></label>
                        {busy.has('narrate') ? <p role="status">Recording the narrator. {silent} to go.</p>
                            : story.readAloud && silent > 0 && <div className="notice"><p>{silent === 1 ? '1 panel has' : `${silent} panels have`} no recording for these words yet.</p><button type="button" className="btn" onClick={() => account ? void narrate(session) : signIn()}>Record {silent === 1 ? 'it' : 'them'}</button></div>}
                        <Problem error={errors.narrate} signIn={signIn} />
                    </div>
                    <div className="stack tight wide-buttons">
                        <button type="button" className="btn main" disabled={busy.has('share')} onClick={() => account ? void copyLink() : signIn()}>{busy.has('share') ? 'Saving the comic' : copied === 'yes' ? 'Link copied' : 'Copy reading link'}</button>
                        <button type="button" className="btn" disabled={busy.has('pdf')} onClick={download}>{busy.has('pdf') ? 'Making the PDF' : 'Download PDF'}</button>
                    </div>
                    <Problem error={errors.share} signIn={signIn} />
                    <Problem error={errors.pdf} />
                    {shareToken && copied !== '' && <label className="field">Reading link<input readOnly value={`${window.location.origin}/read/${shareToken}`} onFocus={e => e.target.select()} /></label>}
                    <p className="quiet">{shareToken ? 'The link is on, and shows the latest version you save. ' : ''}Only people with the link can read it. Your original photos are never part of the comic.</p>
                    {shareToken && <Confirm label="Turn the link off" question="The link stops working for everyone who has it." confirm="Turn it off" onConfirm={() => { setCopied(''); void session.run('share', async () => { await session.share(false); }); }} />}
                </aside>
            </div>
        </main>
    );
};
