import type { Page, Route } from '@playwright/test';

export const EMAIL = 'reader@example.com';
export const PASSWORD = 'tidepools-1';
/** What the link in the reset email carries */
export const RESET_TOKEN = 'from-the-email';
const ACCOUNT = { id: 'e2e-user', email: EMAIL, displayName: 'Robin Reader', image: '', emailVerified: false, role: 'Creator', tier: 'Free', tokenBalance: 100, hasPassword: true, ageCheck: 'ok' };

/** Answers for the sign-in server and the account, so these tests run without a database. */
export async function standInAccounts(page: Page) {
    let signedIn = false;
    let password = PASSWORD, name = ACCOUNT.displayName;
    const reply = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/me', route => reply(route, signedIn ? 200 : 401, signedIn ? { ...ACCOUNT, displayName: name } : { error: 'Sign in first' }));
    await page.route('**/api/user/delete', route => {
        if (route.request().postDataJSON().email.toLowerCase() !== EMAIL) return reply(route, 400, { error: 'That is not the email address of this account.' });
        signedIn = false;
        return reply(route, 200, { success: true });
    });
    await page.route('**/api/stories', route => reply(route, 200, []));
    await page.route('**/api/auth/**', async route => {
        const url = new URL(route.request().url());
        const body = route.request().postDataJSON?.() || {};
        switch (url.pathname.replace('/api/auth', '')) {
            case '/sign-in/email':
                if (body.password !== password) return reply(route, 401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' });
                signedIn = true;
                return reply(route, 200, { user: { email: body.email } });
            case '/sign-in/social':
                return reply(route, 200, { url: 'https://accounts.google.test/choose?back=' + encodeURIComponent(body.callbackURL) });
            case '/get-session':
                signedIn = url.searchParams.get('neon_auth_session_verifier') === 'from-google';
                return reply(route, 200, signedIn ? { user: { email: EMAIL } } : null);
            case '/request-password-reset':
                return reply(route, 200, { status: true });
            case '/reset-password':
                if (body.token !== RESET_TOKEN) return reply(route, 400, { code: 'INVALID_TOKEN', message: 'Invalid token' });
                password = body.newPassword;
                return reply(route, 200, { status: true });
            case '/update-user':
                name = body.name;
                return reply(route, 200, { status: true });
            case '/change-password':
                if (body.currentPassword !== password) return reply(route, 400, { code: 'INVALID_PASSWORD', message: 'Invalid password' });
                password = body.newPassword;
                return reply(route, 200, { user: { email: EMAIL } });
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
