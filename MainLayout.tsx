import React, { useState, useEffect, Suspense } from 'react';
import { Home } from './Home';
import { SignupPage } from './SignupPage';
import { signOut, viewAfterSignIn } from './signIn';
import { LoginPage } from './LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from './PasswordResetPages';
import { useTranslation } from 'react-i18next';
import { Helmet } from 'react-helmet-async';
import { SiteShell } from './SiteShell';
import { keepIdea, MAKE_NEWS } from './homeIdea';
import { lazyPage } from './lazyPage';
import { cameBack } from './studio/billing';
import { countPage } from './visits';

type View = 'home' | 'pricing' | 'studio' | 'privacy' | 'terms' | 'cookies' | 'dmca' | 'signup' | 'login' | 'forgot' | 'reset';

// Downloaded when they are opened, so the homepage does not wait for them
const Studio = lazyPage(() => import('./studio/Studio').then(m => m.Studio));
const PricingPage = lazyPage(() => import('./PricingPage').then(m => m.PricingPage));
const PrivacyPolicy = lazyPage(() => import('./LegalPages').then(m => m.PrivacyPolicy));
const TermsOfService = lazyPage(() => import('./LegalPages').then(m => m.TermsOfService));
const CookiePolicy = lazyPage(() => import('./LegalPages').then(m => m.CookiePolicy));
const DMCA = lazyPage(() => import('./LegalPages').then(m => m.DMCA));

/** Pages with an address of their own, to send to someone or to give to a service that asks for it */
const ADDRESSED: View[] = ['pricing', 'privacy', 'terms', 'cookies', 'dmca'];
const viewAtAddress = () => ADDRESSED.find(view => window.location.pathname.replace(/\/+$/, '') === `/${view}`);

const wantsNews = window.location.pathname.replace(/\/+$/, '') === MAKE_NEWS;
if (wantsNews) {
    keepIdea({ format: 'news' });
    window.history.replaceState(window.history.state, '', '/');
}
const firstView = () => viewAfterSignIn() || (cameBack ? 'studio' : wantsNews ? (localStorage.getItem('infinite_heroes_creator') ? 'studio' : 'signup') : viewAtAddress() || 'home');

// Chooses the screen. Pages outside the Studio share the bar and footer in SiteShell.
export const MainLayout = () => {
    const { t, i18n } = useTranslation();
    const [currentView, setCurrentView] = useState(() => firstView() as View);
    const [forgotEmail, setForgotEmail] = useState('');
    const [passwordChanged, setPasswordChanged] = useState(false);

    useEffect(() => {
        const goHome = () => go('home');
        window.addEventListener('navigate-home', goHome);
        return () => window.removeEventListener('navigate-home', goHome);
    }, []);

    useEffect(() => countPage(currentView, !!viewAfterSignIn() || cameBack), [currentView]);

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
                <Suspense fallback={null}><Studio onNavigate={go} /></Suspense>
            ) : (
                <SiteShell view={currentView} signedIn={signedIn} go={go} signOut={leave}>
                    {/* As tall as the screen, so the footer does not jump when the page arrives */}
                    <Suspense fallback={<main style={{ minHeight: '100vh' }} />}>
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
                    </Suspense>
                </SiteShell>
            )}
        </>
    );
};
