/**
 * Screen Name: Client Application Entry
 * Purpose: Mount React root, configure global routing, register PWA service worker, and intercept API routes for decoupled deployments
 * Version: 2.1.0
 * Date: 2026-09-04
 * Phase: Phase 6 - Decoupled Production Deployment (Vercel Frontend + Render Backend)
 * What changed in this revision:
 *   - Injected global fetch routing for VITE_API_URL to automatically target external Render backend when deployed on Vercel
 */

import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminApp } from './AdminApp';
import { MainLayout } from './MainLayout';
import './index.css';
import './i18n';

import { HelmetProvider } from 'react-helmet-async';
import { auth } from './firebase';

// Global API interceptor:
//  1. Routes /api/* to VITE_API_URL when the backend is deployed separately.
//  2. Attaches the signed-in user's Firebase ID token so the server can verify
//     identity (the server ignores any client-supplied email).
const apiBase = (((import.meta as any).env?.VITE_API_URL as string) || '').replace(/\/+$/, '');
if (typeof window !== 'undefined' && window.fetch) {
    const originalFetch = window.fetch.bind(window);

    const getApiPath = (input: RequestInfo | URL): string | null => {
        if (typeof input === 'string') return input.startsWith('/api/') ? input : null;
        const url = input instanceof URL ? input : input instanceof Request ? new URL(input.url) : null;
        if (url && url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
            return `${url.pathname}${url.search}`;
        }
        return null;
    };

    const getAuthHeader = async (): Promise<string | null> => {
        const user = auth.currentUser;
        if (!user) return null;
        try {
            return `Bearer ${await user.getIdToken()}`;
        } catch {
            return null;
        }
    };

    window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
        const apiPath = getApiPath(input);
        if (!apiPath) return originalFetch(input, init);
        const target = `${apiBase}${apiPath}`;

        if (input instanceof Request) {
            const req = new Request(target, input);
            if (!req.headers.has('Authorization')) {
                const authHeader = await getAuthHeader();
                if (authHeader) req.headers.set('Authorization', authHeader);
            }
            return originalFetch(req, init);
        }

        const headers = new Headers(init?.headers);
        if (!headers.has('Authorization')) {
            const authHeader = await getAuthHeader();
            if (authHeader) headers.set('Authorization', authHeader);
        }
        return originalFetch(target, { ...init, headers });
    };
}

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
    state = { hasError: false, error: null as Error | null };
    constructor(props: {children: React.ReactNode}) {
        super(props);
    }
    static getDerivedStateFromError(error: Error) {
        return { hasError: true, error };
    }
    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }
    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: '20px', background: '#fee', color: '#900', fontFamily: 'monospace', position: 'fixed', inset: 0, zIndex: 9999, overflow: 'auto' }}>
                    <h2>App Crashed</h2>
                    <pre>{this.state.error?.stack || this.state.error?.message}</pre>
                </div>
            );
        }
        return (this as any).props.children;
    }
}

// Each part loads when it is opened, so a reading link does not download the whole Studio
const App = React.lazy(() => import('./App'));
const SharedReader = React.lazy(() => import('./studio/SharedReader').then(m => ({ default: m.SharedReader })));
const readingToken = window.location.pathname.match(/^\/read\/([\w-]+)\/?$/)?.[1];

const container = document.getElementById('root');
if (container) {
    const root = createRoot(container);
    
    // Simple routing based on pathname
    if (window.location.pathname.startsWith('/admin')) {
        root.render(
            <HelmetProvider>
                <ErrorBoundary>
                    <AdminApp />
                </ErrorBoundary>
            </HelmetProvider>
        );
    } else if (readingToken) {
        root.render(
            <HelmetProvider>
                <ErrorBoundary>
                    <Suspense fallback={null}><SharedReader token={readingToken} /></Suspense>
                </ErrorBoundary>
            </HelmetProvider>
        );
    } else {
        root.render(
            <HelmetProvider>
                <ErrorBoundary>
                    <MainLayout StudioComponent={<App />} />
                </ErrorBoundary>
            </HelmetProvider>
        );
    }
}

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => {
                console.log('[PWA] Service Worker registered scope:', reg.scope);
            })
            .catch(err => {
                console.warn('[PWA] Service Worker registration failed:', err);
            });
    });
}