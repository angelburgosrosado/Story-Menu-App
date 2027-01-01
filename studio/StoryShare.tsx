/** The last step of a short story: read it the way others will, then send it to them. */
import React, { useState } from 'react';
import { CreditFields } from './CreditFields';
import { CreditLine } from './CreditLine';
import { downloadEpub } from './download';
import { publicCredit } from './credit';
import { Confirm, Problem, ScreenProps } from './parts';
import { PdfDownload } from './PdfDownload';
import { ProsePage } from './ProsePage';
import { undrawn } from './prose';
import { SocialCards } from './SocialCards';
import { changePanel, coversOf, publicStory, TITLE_STYLES, titleStyleOf } from './story';
import type { TitleStyle } from './types';

export const StoryShare: React.FC<ScreenProps> = ({ session, view, account, go, signIn }) => {
    const { story, busy, errors, shareToken } = view;
    const [copied, setCopied] = useState('');
    const left = undrawn(story).length;
    if (!story.prose?.length) return (
        <main>
            <div className="intro"><h1 className="display small">Share your story</h1><p>The finished story shows up here. Write it first.</p></div>
            <div><button type="button" className="btn main" onClick={() => go('write')}>Go to the story</button></div>
        </main>
    );
    const copyLink = () => session.run('share', async () => {
        await navigator.clipboard.writeText(await session.readingLink()).then(() => setCopied('yes'), () => setCopied('no'));
    });
    return (
        <main>
            <div className="split">
                <div className="stack share-made">
                    <SocialCards session={session} view={view} />
                    <div className="reading"><ProsePage story={publicStory(story)} load={session.file} inside><CreditLine credit={publicCredit(story.credit)} /></ProsePage></div>
                </div>
                <aside className="stack">
                    <h1 className="display small" dir="auto">{story.title || 'Your story'}</h1>
                    {left > 0 && <div className="notice"><p>{left === 1 ? '1 picture isn’t' : `${left} pictures aren’t`} drawn yet, so readers don’t see {left === 1 ? 'it' : 'them'}.</p><button type="button" className="btn" onClick={() => go('write')}>Go on drawing</button></div>}
                    <label className="field">Title<input value={story.title} maxLength={120} placeholder="Give it a title" onChange={e => session.edit(s => ({ ...s, title: e.target.value }))} /></label>
                    <label className="field">Line under the title<input value={coversOf(story).front.caption} maxLength={160} onChange={e => session.edit(s => changePanel(s, 'front', p => ({ ...p, caption: e.target.value })))} /></label>
                    <label className="field">Title lettering<select value={titleStyleOf(story)} onChange={e => session.edit(s => ({ ...s, titleStyle: e.target.value as TitleStyle }))}>
                        {Object.entries(TITLE_STYLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                    <label className="check"><input type="checkbox" checked={!!story.realPeople} onChange={e => { const realPeople = e.target.checked; session.edit(s => ({ ...s, realPeople })); }} />
                        <span><strong>Someone in it is a real person.</strong> A note at the end tells readers that the story is made up.</span></label>
                    <CreditFields session={session} view={view} account={account} />
                    <div className="stack tight wide-buttons">
                        <button type="button" className="btn main" disabled={busy.has('share')} onClick={() => account ? void copyLink() : signIn()}>{busy.has('share') ? 'Saving the story' : copied === 'yes' ? 'Link copied' : 'Copy reading link'}</button>
                        <button type="button" className="btn" disabled={busy.has('epub')} onClick={() => { void downloadEpub(session); }}>{busy.has('epub') ? 'Making the e-book' : 'Download e-book'}</button>
                        <PdfDownload session={session} view={view} account={account} signIn={signIn} />
                    </div>
                    <Problem error={errors.share} signIn={signIn} />
                    <Problem error={errors.pdf} />
                    <Problem error={errors.epub} />
                    {shareToken && copied !== '' && <label className="field">Reading link<input readOnly value={`${window.location.origin}/read/${shareToken}`} onFocus={e => e.target.select()} /></label>}
                    <p className="quiet">{shareToken ? 'The link is on, and shows the latest version you save. ' : ''}Only people with the link can read it. Your original photos are never part of the story. The e-book opens in Apple Books, Kindle and Kobo.</p>
                    {shareToken && <Confirm label="Turn the link off" question="The link stops working for everyone who has it." confirm="Turn it off" onConfirm={() => { setCopied(''); session.update(s => ({ ...s, pdfLink: false })); void session.run('share', async () => { await session.share(false); }); }} />}
                </aside>
            </div>
        </main>
    );
};
