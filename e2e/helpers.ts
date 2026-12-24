import type { Page, Route } from '@playwright/test';

export const EMAIL = 'reader@example.com';
export const PASSWORD = 'tidepools-1';
const ACCOUNT = { id: 'e2e-user', email: EMAIL, displayName: 'Robin Reader', image: '', emailVerified: false, role: 'Creator', tier: 'Free', tokenBalance: 100 };

/** Answers for the sign-in server and the account, so these tests run without a database. */
export async function standInAccounts(page: Page) {
    let signedIn = false;
    const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/me', route => reply(route, signedIn ? 200 : 401, signedIn ? ACCOUNT : { error: 'Sign in first' }));
    await page.route('**/api/stories', route => reply(route, 200, []));
    await page.route('**/api/auth/**', async route => {
        const url = new URL(route.request().url());
        const body = route.request().postDataJSON?.() || {};
        switch (url.pathname.replace('/api/auth', '')) {
            case '/sign-in/email':
                if (body.password !== PASSWORD) return reply(route, 401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' });
                signedIn = true;
                return reply(route, 200, { user: { email: body.email } });
            case '/sign-in/social':
                return reply(route, 200, { url: 'https://accounts.google.test/choose?back=' + encodeURIComponent(body.callbackURL) });
            case '/get-session':
                signedIn = url.searchParams.get('neon_auth_session_verifier') === 'from-google';
                return reply(route, 200, signedIn ? { user: { email: EMAIL } } : null);
            case '/sign-out':
                signedIn = false;
                return reply(route, 200, { success: true });
        }
        return reply(route, 404, {});
    });
    await page.route('https://accounts.google.test/**', route => {
        const back = new URL(new URL(route.request().url()).searchParams.get('back')!);
        back.searchParams.set('neon_auth_session_verifier', 'from-google');
        return route.fulfill({ status: 302, headers: { Location: back.href } });
    });
}
