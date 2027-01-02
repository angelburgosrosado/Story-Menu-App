/** The end of a story or comic, for readers who want to pass it on. Phones open their share menu, and other devices copy the link. The links under it are plain addresses, so no social network's code runs on the page. */
import React, { useState } from 'react';

export const socialLinks = (title: string, url: string): [string, string][] => {
    const t = encodeURIComponent(title), u = encodeURIComponent(url), both = encodeURIComponent(title ? `${title} ${url}` : url);
    return [
        ['WhatsApp', `https://wa.me/?text=${both}`],
        ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
        ['X', `https://x.com/intent/post?text=${t}&url=${u}`],
        ['Email', `mailto:?subject=${t}&body=${both}`],
    ];
};

export const SocialLinks: React.FC<{ title: string; url: string; className?: string }> = ({ title, url, className }) => (
    <>{socialLinks(title, url).map(([name, to]) => <a key={name} className={className} href={to} target="_blank" rel="noopener noreferrer">{name}</a>)}</>
);

export const ShareLink: React.FC<{ title: string; className?: string }> = ({ title, className }) => {
    const [said, setSaid] = useState('');
    const url = window.location.origin + window.location.pathname;
    const share = async () => {
        if (navigator.share) {
            try { await navigator.share({ title, url }); return; } catch (e) {
                // Closing the menu is not a problem
                if (e instanceof Error && e.name === 'AbortError') return;
            }
        }
        await navigator.clipboard.writeText(url).then(() => setSaid('Link copied'), () => setSaid('Copy the link from the address bar'));
    };
    return (
        <div className="share-story" lang="en" dir="ltr">
            <button type="button" className={className} aria-live="polite" onClick={() => { void share(); }}>{said || 'Share this story'}</button>
            <nav aria-label="Share on"><SocialLinks title={title} url={url} /></nav>
        </div>
    );
};
