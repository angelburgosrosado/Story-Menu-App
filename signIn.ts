/**
 * Who is signed in, for every page. The sign-in itself lives in a cookie that scripts cannot read,
 * so this module asks our server: /api/auth/* signs people in and out, /api/me says who they are.
 */
export interface SignedInAccount {
    id: string;
    email: string;
    displayName: string;
    image: string;
    emailVerified: boolean;
    /** True for a new account until its email address is confirmed */
    freeTokensWaiting?: boolean;
    /** Whether they have shown that they are 18 or over */
    ageCheck?: 'ok' | 'needed' | 'under18';
    role: 'Creator' | 'Teacher' | 'Parent' | 'Student' | 'Admin';
    tier: string;
    tokenBalance: number;
    subscriptionId?: string;
    paymentMethod?: string;
    /** False for someone who only signs in with Google */
    hasPassword?: boolean;
}

export class SignInError extends Error {
    constructor(public code: string, message: string) { super(message); }
}

const MESSAGES: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match an account. If you signed up with Google, choose “Continue with Google”.',
    USER_ALREADY_EXISTS: 'An account with this email already exists. Sign in instead.',
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account with this email already exists. Sign in instead.',
    INVALID_PASSWORD: 'The current password is not right.',
    INVALID_EMAIL: 'Check the email address and try again.',
    PASSWORD_TOO_SHORT: 'Use a password with at least 8 characters.',
    PASSWORD_TOO_LONG: 'Use a shorter password.',
    INVALID_OTP: 'That code is not right. Check it, or send a new one.',
    OTP_EXPIRED: 'That code has expired. Send a new one.',
    TOO_MANY_ATTEMPTS: 'That code was tried too often. Send a new one.',
    BANNED_USER: 'This account is blocked. Write to admin@story.menu if you think that is a mistake.',
    INVALID_TOKEN: 'That reset link has expired or was already used. Ask for a new one.',
};

const VERIFIER = 'neon_auth_session_verifier';
const RETURN_TO = 'sign_in_return';
/** Holds the date of birth from the sign-up page while someone is at Google */
const BORN = 'sign_up_born';
const RESET_PATH = '/reset-password';
type Listener = (account: SignedInAccount | null) => void;

/** undefined until the server has answered */
let current: SignedInAccount | null | undefined;
let loading: Promise<void> | null = null;
let failure = '';
const listeners = new Set<Listener>();

// The link in a reset email ends here with a token, or with an error once it has expired. The token is
// taken off the address straight away, so it is not kept in the history or shared with a copied link.
const resetLink = (() => {
    if (typeof window === 'undefined' || window.location.pathname.replace(/\/+$/, '') !== RESET_PATH) return null;
    const params = new URLSearchParams(window.location.search);
    window.history.replaceState(window.history.state, '', '/');
    return { token: params.get('token') || '', failed: params.has('error') };
})();

// Google sends people back to the page they left, with what is needed to finish signing in on the address
const comingBack = (() => {
    if (typeof window === 'undefined') return { verifier: '', view: '' };
    let view = '';
    try { view = sessionStorage.getItem(RETURN_TO) || ''; sessionStorage.removeItem(RETURN_TO); } catch { /* storage is off, so they land on the homepage */ }
    const url = new URL(window.location.href);
    const verifier = url.searchParams.get(VERIFIER) || '';
    const refused = !!view && url.searchParams.has('error');
    if (verifier || refused) {
        for (const name of [VERIFIER, 'error', 'error_description']) url.searchParams.delete(name);
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    if (refused) failure = 'Google sign-in did not finish. Try again, or use your email.';
    return { verifier, view: refused ? 'login' : verifier ? view : '' };
})();

/** The screen to open after coming back from Google or from a reset email, or empty on an ordinary visit */
export const viewAfterSignIn = () => (resetLink ? (resetLink.token ? 'reset' : 'forgot') : comingBack.view);
/** Why the link in a reset email did not work, if it did not */
export const resetLinkFailure = () => (resetLink?.failed ? MESSAGES.INVALID_TOKEN : '');
/** Why Google sign-in failed on the way back, if it did */
export const signInFailure = () => failure;

function announce(account: SignedInAccount | null) {
    current = account;
    listeners.forEach(listener => listener(account));
}

async function call(path: string, body?: object): Promise<any> {
    let res: Response;
    try {
        res = await fetch(`/api/auth${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    } catch { throw new SignInError('OFFLINE', 'Could not reach Story.Menu. Check your connection and try again.'); }
    const answer = await res.json().catch(() => null);
    if (!res.ok) {
        const code = answer?.code || String(res.status);
        throw new SignInError(code, MESSAGES[code] || answer?.message || answer?.error || 'Sign-in did not work. Try again in a minute.');
    }
    return answer;
}

/** The account, or null when signed out. Throws when the server cannot tell. */
async function fetchAccount(): Promise<SignedInAccount | null> {
    const res = await fetch('/api/me');
    if (res.status === 401) return null;
    if (!res.ok) throw new SignInError(String(res.status), 'Your account could not be loaded. Try again in a minute.');
    return res.json();
}

async function load() {
    if (comingBack.verifier) {
        try { await call(`/get-session?${VERIFIER}=${encodeURIComponent(comingBack.verifier)}`); }
        catch (error: any) { failure = error.message; }
    }
    let born = '';
    try { born = sessionStorage.getItem(BORN) || ''; sessionStorage.removeItem(BORN); } catch { /* the Studio asks instead */ }
    if (born && comingBack.verifier) await sendAge(born).catch(() => undefined); // the Studio asks again
    for (const wait of [0, 1500]) {
        if (wait) await new Promise(resolve => setTimeout(resolve, wait));
        try { return announce(await fetchAccount()); }
        catch (error) { console.warn('[sign-in] account not loaded:', error); }
    }
    // Nothing has been signed out: the cookie is still there and the next visit asks again
    if (current === undefined) announce(null);
}

/** Calls back with the account now (once known) and on every change. Returns a function that stops it. */
export function onAccountChange(listener: Listener): () => void {
    listeners.add(listener);
    if (current !== undefined) listener(current);
    else loading ??= load();
    return () => { listeners.delete(listener); };
}

/** Asks the server again, for a new token balance or plan. Keeps what is known when it does not answer. */
export async function refreshAccount(): Promise<SignedInAccount | null> {
    try { announce(await fetchAccount()); } catch (error) { console.warn('[sign-in] account not refreshed:', error); }
    return current ?? null;
}

async function finish(): Promise<SignedInAccount> {
    const account = await fetchAccount();
    if (!account) throw new SignInError('NO_SESSION', 'You are signed in, but this browser did not keep it. Allow cookies for this site and try again.');
    failure = '';
    announce(account);
    return account;
}

export async function signInWithEmail(email: string, password: string): Promise<SignedInAccount> {
    await call('/sign-in/email', { email: email.trim(), password });
    return finish();
}

/** Tells the server when whoever is signed in was born. It keeps only whether they are an adult. */
async function sendAge(birthDate: string): Promise<void> {
    let res: Response;
    try {
        res = await fetch('/api/user/age', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ birthDate }) });
    } catch { throw new SignInError('OFFLINE', 'Could not reach Story.Menu. Check your connection and try again.'); }
    const answer = await res.json().catch(() => null);
    // Someone under 18 is told so by the page their account now opens on
    if (!res.ok && answer?.code !== 'under_18') throw new SignInError(answer?.code || String(res.status), answer?.error || 'That did not work. Try again in a minute.');
}
export async function confirmAge(birthDate: string): Promise<void> {
    await sendAge(birthDate);
    await finish();
}

/** The server makes no account for someone under 18 */
export async function signUpWithEmail(name: string, email: string, password: string, birthDate: string): Promise<SignedInAccount> {
    await call('/sign-up/email', { name: name.trim(), email: email.trim(), password, birthDate });
    await sendAge(birthDate).catch(() => undefined); // the Studio asks again
    return finish();
}

/** Emails a code to the address of whoever is signed in */
export async function sendEmailCode(): Promise<void> {
    await call('/email-otp/send-verification-otp', {});
}

/** Confirms the address with the code, which brings the free tokens */
export async function confirmEmail(code: string): Promise<SignedInAccount> {
    try { await call('/email-otp/verify-email', { otp: code }); }
    catch (error: any) { if (error.code !== 'ALREADY_CONFIRMED') throw error; } // done in another tab
    return finish();
}

/** Leaves for Google. The page opens again on `returnTo` once they are back. */
export async function signInWithGoogle(returnTo: string, birthDate = ''): Promise<void> {
    const here = window.location.origin + window.location.pathname;
    const { url } = await call('/sign-in/social', { provider: 'google', callbackURL: here, errorCallbackURL: here }) || {};
    if (!/^https:\/\//.test(url || '')) throw new SignInError('NO_ADDRESS', 'Google sign-in is not available right now. Use your email instead.');
    try { sessionStorage.setItem(RETURN_TO, returnTo); if (birthDate) sessionStorage.setItem(BORN, birthDate); } catch { /* they come back to the homepage instead */ }
    window.location.assign(url);
}

/** Has a reset link emailed. Succeeds for unknown addresses too, so it does not tell who has an account. */
export async function requestPasswordReset(email: string): Promise<void> {
    await call('/request-password-reset', { email: email.trim(), redirectTo: window.location.origin + RESET_PATH });
}

/** Sets the new password, using the link this page was opened with */
export async function resetPassword(newPassword: string): Promise<void> {
    await call('/reset-password', { token: resetLink?.token || '', newPassword });
}

export async function changeName(name: string): Promise<void> {
    await call('/update-user', { name });
}

/** Changes the password. The server signs out every other device. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await call('/change-password', { currentPassword, newPassword });
}

/** What the pages remember about the person here. Their comics stay in the account, and unsent changes wait in this browser for them. */
const REMEMBERED = ['infinite_heroes_creator', 'story_menu_tabs', 'story_menu_current_comic', 'story_menu_draft'];

function forget() {
    REMEMBERED.forEach(key => localStorage.removeItem(key));
    sessionStorage.removeItem('story_menu_page');
    announce(null);
}

export async function signOut(): Promise<void> {
    await call('/sign-out', {});
    forget();
}

/** Deletes the account and everything saved under it, for good. `email` is what the person typed to confirm. */
export async function deleteAccount(email: string, clean: () => Promise<unknown>): Promise<void> {
    let res: Response;
    try {
        res = await fetch('/api/user/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    } catch { throw new SignInError('OFFLINE', 'Could not reach Story.Menu. Check your connection and try again.'); }
    if (!res.ok) throw new SignInError(String(res.status), (await res.json().catch(() => null))?.error || 'Your account was not deleted. Try again in a minute.');
    await clean();
    forget();
}

/** The key given to someone who signed in with the admin password. Kept in memory only, so closing the tab ends it. */
let adminKey = '';
export const setAdminKey = (key: string) => { adminKey = key; };
export const getAdminKey = () => adminKey;
