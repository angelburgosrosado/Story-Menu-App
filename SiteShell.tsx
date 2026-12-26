/** The bar and footer around every page outside the Studio. */
import '@fontsource/bowlby-one';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import '@fontsource/comic-neue/700.css';
import './studio/studio.css';
import './site.css';
import React from 'react';

const SECTIONS: [string, string][] = [['how', 'How it works'], ['examples', 'Read a comic'], ['styles', 'Styles']];
const LEGAL: [string, string][] = [['privacy', 'Privacy'], ['terms', 'Terms'], ['cookies', 'Cookies'], ['dmca', 'Copyright']];

/** The part of the homepage to show, once it is on the page */
export const showSection = (id: string) => requestAnimationFrame(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
});

export const SiteShell: React.FC<{ view: string; signedIn: boolean; go: (view: string) => void; signOut: () => void; children: React.ReactNode }> = ({ view, signedIn, go, signOut, children }) => (
    <div className="studio pop site">
        <header className="masthead-bar">
            <button type="button" className="brand display" onClick={() => go('home')}>Story.Menu</button>
            <nav className="sections" aria-label="About Story.Menu">
                {SECTIONS.map(([id, name]) => <button key={id} type="button" className="link" onClick={() => { go('home'); showSection(id); }}>{name}</button>)}
                <button type="button" className="link" aria-current={view === 'pricing' ? 'page' : undefined} onClick={() => go('pricing')}>Price</button>
            </nav>
            <nav aria-label="Your account">
                {signedIn ? <>
                    <button type="button" className="link sign-out" onClick={signOut}>Sign out</button>
                    <button type="button" className="btn main" onClick={() => go('studio')}>Open the Studio</button>
                </> : <>
                    <button type="button" className="link" aria-current={view === 'login' ? 'page' : undefined} onClick={() => go('login')}>Sign in</button>
                    {view !== 'signup' && <button type="button" className="btn main" onClick={() => go('signup')}>Start free</button>}
                </>}
            </nav>
        </header>
        {children}
        <footer className="foot">
            <div>
                <p>&copy; {new Date().getFullYear()} Story.Menu</p>
                <nav aria-label="More pages">
                    <button type="button" className="link" aria-current={view === 'pricing' ? 'page' : undefined} onClick={() => go('pricing')}>Price</button>
                    {LEGAL.map(([id, name]) => <button key={id} type="button" className="link" aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>{name}</button>)}
                </nav>
            </div>
        </footer>
    </div>
);
