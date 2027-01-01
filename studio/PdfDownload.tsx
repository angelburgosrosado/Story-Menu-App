/** The PDF button, and the choice to put the reading link on its last page */
import React from 'react';
import { downloadPdf } from './download';
import type { ScreenProps } from './parts';

export const PdfDownload: React.FC<Pick<ScreenProps, 'session' | 'view' | 'account' | 'signIn'>> = ({ session, view: { story, busy }, account, signIn }) => (
    <>
        <button type="button" className="btn" disabled={busy.has('pdf')} onClick={() => { void downloadPdf(session, account, true); }}>{busy.has('pdf') ? 'Making the PDF' : 'Download PDF'}</button>
        <label className="check"><input type="checkbox" checked={story.pdfLink !== false && !!account} disabled={busy.has('pdf')} onChange={e => {
            const pdfLink = e.target.checked;
            if (pdfLink && !account) return signIn();
            session.update(s => ({ ...s, pdfLink }));
        }} /><span><strong>Let people share from the PDF.</strong> The last page gets a button and a code to scan. Anyone with the PDF can then read it online.</span></label>
    </>
);
