/** The button at the end of a story or comic, for readers who want to pass it on. Phones open their share menu, and other devices copy the link. */
import React, { useState } from 'react';

export const ShareLink: React.FC<{ title: string; className?: string }> = ({ title, className }) => {
    const [said, setSaid] = useState('');
    const share = async () => {
        const url = window.location.origin + window.location.pathname;
        if (navigator.share) {
            try { await navigator.share({ title, url }); return; } catch (e) {
                // Closing the menu is not a problem
                if (e instanceof Error && e.name === 'AbortError') return;
            }
        }
        await navigator.clipboard.writeText(url).then(() => setSaid('Link copied'), () => setSaid('Copy the link from the address bar'));
    };
    return <button type="button" className={className} lang="en" aria-live="polite" onClick={() => { void share(); }}>{said || 'Share this story'}</button>;
};
