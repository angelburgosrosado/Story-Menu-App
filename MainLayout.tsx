import React, { useState, useEffect, Suspense } from 'react';
import { Home } from './Home';
import { SignupPage } from './SignupPage';
import { signOut, viewAfterSignIn } from './signIn';
import { LoginPage } from './LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from './PasswordResetPages';
import { useTranslation } from 'react-i18next';
import { Helmet } from 'react-helmet-async';
import { PrivacyPolicy, TermsOfService, CookiePolicy, DMCA } from './LegalPages';
import { WritersJournalDashboard } from './WritersJournalDashboard';
import { KidStoryDashboard } from './KidStoryDashboard';
import { SiteShell } from './SiteShell';
import { PricingPage } from './PricingPage';
import { cameBack } from './studio/billing';

type View = 'home' | 'pricing' | 'studio' | 'classic' | 'privacy' | 'terms' | 'cookies' | 'dmca' | 'signup' | 'login' | 'forgot' | 'reset';

const Studio = React.lazy(() => import('./studio/Studio').then(m => ({ default: m.Studio })));

/** Pages with an address of their own, to send to someone or to give to a service that asks for it */
const ADDRESSED: View[] = ['pricing', 'privacy', 'terms', 'cookies', 'dmca'];
const viewAtAddress = () => ADDRESSED.find(view => window.location.pathname.replace(/\/+$/, '') === `/${view}`);

/** Read the active app skin from localStorage (mirrors Setup.tsx / Account.tsx logic). */
const getActiveSkin = (): 'comic' | 'kid-story' => {
    try {
        const saved = localStorage.getItem('story_menu_skin');
        if (saved === 'comic') return 'comic';
        // Force overriding 'kid-story' back to 'comic' for this session so the user isn't stuck
        if (saved === 'kid-story') {
            localStorage.setItem('story_menu_skin', 'comic');
            return 'comic';
        }
        return 'comic';
    } catch {
        return 'comic';
    }
};

// Chooses the screen. Pages outside the Studio share the bar and footer in SiteShell.
// The new Studio is the 'studio' view. The earlier one (StudioComponent) stays in 'classic' for older comics.
export const MainLayout = ({ StudioComponent }: { StudioComponent: React.ReactNode }) => {
    const { t, i18n } = useTranslation();
    const [currentView, setCurrentView] = useState<View>((viewAfterSignIn() || (cameBack ? 'studio' : viewAtAddress() || 'home')) as View);
    const [forgotEmail, setForgotEmail] = useState('');
    const [passwordChanged, setPasswordChanged] = useState(false);
    const [skin, setSkin] = useState<'comic' | 'writers-journal' | 'kid-story'>(getActiveSkin);

    // Sync skin from localStorage reactively
    useEffect(() => {
        const syncSkin = () => setSkin(getActiveSkin());
        window.addEventListener('storage', syncSkin);
        const interval = setInterval(syncSkin, 800);
        return () => {
            window.removeEventListener('storage', syncSkin);
            clearInterval(interval);
        };
    }, []);

    useEffect(() => {
        if (currentView === 'classic') {
            document.body.classList.add('comic-theme');
        } else {
            document.body.classList.remove('comic-theme');
        }
    }, [currentView]);

    useEffect(() => {
        const goHome = () => go('home');
        window.addEventListener('navigate-home', goHome);
        return () => window.removeEventListener('navigate-home', goHome);
    }, []);

    const go = (view: string) => {
        setCurrentView(view as View);
        window.scrollTo(0, 0);
        const addressed = ADDRESSED.includes(view as View);
        if (addressed || viewAtAddress()) window.history.replaceState(window.history.state, '', addressed ? `/${view}` : '/');
    };
    const signedIn = !!localStorage.getItem('infinite_heroes_creator');
    const [, redraw] = useState(0);
    const leave = () => { signOut().then(() => redraw(n => n + 1), err => alert(`You are still signed in: ${err.message}`)); };

    return (
        <>
            <Helmet>
                <html lang={i18n.language || 'en'} />
            </Helmet>
            {currentView === 'studio' ? (
                skin === 'writers-journal' ? <WritersJournalDashboard onNavigate={go} />
                    : skin === 'kid-story' ? <KidStoryDashboard onNavigate={go} />
                        : <Suspense fallback={null}><Studio onNavigate={go} /></Suspense>
            ) : currentView === 'classic' ? (
                <div className="min-h-screen bg-gray-950 text-white font-sans selection:bg-pink-500/30">
                    <Suspense fallback={null}>
                        {StudioComponent}
                        <button onClick={() => go('studio')} className="fixed bottom-4 left-4 z-[200] px-4 py-3 rounded-lg border-2 font-bold" style={{ background: '#FFD21F', color: '#161A2B', borderColor: '#161A2B' }}>Back to the new Studio</button>
                    </Suspense>
                </div>
            ) : (
                <SiteShell view={currentView} signedIn={signedIn} go={go} signOut={leave}>
                    {currentView === 'home' && <Home signedIn={signedIn} onNavigate={go} />}
                    {currentView === 'pricing' && <PricingPage signedIn={signedIn} onNavigate={go} />}
                    {currentView === 'signup' && <SignupPage onSuccess={() => go('studio')} onSwitchToLogin={() => go('login')} />}
                    {currentView === 'login' && <LoginPage onSuccess={() => go('studio')} onSwitchToSignup={() => go('signup')}
                        onForgotPassword={email => { setForgotEmail(email); setPasswordChanged(false); go('forgot'); }}
                        notice={passwordChanged ? t('reset.done', 'Your password was changed. Sign in with the new one.') : undefined} />}
                    {currentView === 'forgot' && <ForgotPasswordPage email={forgotEmail} onBack={() => go('login')} />}
                    {currentView === 'reset' && <ResetPasswordPage onDone={() => { setPasswordChanged(true); go('login'); }} onAskAgain={() => go('forgot')} />}
                    {currentView === 'privacy' && <PrivacyPolicy />}
                    {currentView === 'terms' && <TermsOfService />}
                    {currentView === 'cookies' && <CookiePolicy />}
                    {currentView === 'dmca' && <DMCA />}
                </SiteShell>
            )}
        </>
    );
};
