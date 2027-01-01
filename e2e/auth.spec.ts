import { test, expect } from '@playwright/test';
import { EMAIL, PASSWORD, RESET_TOKEN, standInAccounts } from './helpers';

test.beforeEach(async ({ page }) => {
    await standInAccounts(page);
    await page.goto('/');
});

const openLogin = async (page: any) => {
    await page.getByRole('button', { name: /^(sign|log) in$/i }).first().click();
    await expect(page.locator('input[type="password"]')).toBeVisible();
};

test('a wrong password is explained, the right one opens the Studio, and a reload keeps the sign-in', async ({ page }) => {
    await openLogin(page);
    await page.locator('input[type="email"]').fill(EMAIL);
    await page.locator('input[type="password"]').fill('not-the-password');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText('That email and password do not match an account.')).toBeVisible();

    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('infinite_heroes_creator') || '{}').id)).toBe('e2e-user');

    await page.reload();
    await expect(page.getByRole('button', { name: /^(sign|log) in$/i })).toHaveCount(0);
});

test('Google sign-in comes back to the Studio with a clean address', async ({ page }) => {
    await openLogin(page);
    await page.getByRole('button', { name: /with google/i }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('infinite_heroes_creator') || '{}').id).catch(() => '')).toBe('e2e-user');
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('');
});

test('a forgotten password is reset with the emailed link, and the new one signs in', async ({ page }) => {
    await openLogin(page);
    await page.locator('input[type="email"]').fill(EMAIL);
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    // The address already typed comes along
    await expect(page.locator('input[type="email"]')).toHaveValue(EMAIL);
    const asked = page.waitForRequest('**/api/auth/request-password-reset');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    expect((await asked).postDataJSON()).toEqual({ email: EMAIL, redirectTo: 'http://localhost:3001/reset-password' });
    await expect(page.getByText(`If ${EMAIL} has an account`)).toBeVisible();

    await page.goto(`/reset-password?token=${RESET_TOKEN}`);
    await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/');
    await page.getByLabel('New password', { exact: true }).fill('tidepools-2');
    await page.getByLabel('Repeat new password').fill('tidepools-2');
    await page.getByRole('button', { name: 'Save new password' }).click();

    await expect(page.getByText('Your password was changed. Sign in with the new one.')).toBeVisible();
    await page.locator('input[type="email"]').fill(EMAIL);
    await page.locator('input[type="password"]').fill('tidepools-2');
    await page.locator('button[type="submit"]').click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('infinite_heroes_creator') || '{}').id)).toBe('e2e-user');
});

test('an expired reset link leads to asking for a new one', async ({ page }) => {
    await page.goto('/reset-password?error=INVALID_TOKEN');
    await expect(page.getByText('That reset link has expired or was already used.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
});

test('someone signed in changes their name, signs out in the Studio, and can sign out from the homepage too', async ({ page }) => {
    const signIn = async () => {
        await openLogin(page);
        await page.locator('input[type="email"]').fill(EMAIL);
        await page.locator('input[type="password"]').fill(PASSWORD);
        await page.locator('button[type="submit"]').click();
    };
    await signIn();
    await page.getByTitle('Your account').click();
    await page.getByLabel('Name', { exact: true }).fill('Robin Marsh');
    await page.getByRole('button', { name: 'Save name' }).click();
    await expect(page.getByText('Your name is saved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Your account, Robin Marsh' })).toBeVisible();

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('listitem').getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeVisible();
    await expect(page.getByTitle('Your account')).toHaveCount(0);
    await page.reload();
    await signIn();
    await expect(page.getByTitle('Your account')).toBeVisible();

    await page.getByRole('button', { name: 'Story.Menu' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Start free' }).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('infinite_heroes_creator'))).toBeNull();
});

test('someone deletes their account, and nothing of it stays in the browser', async ({ page }) => {
    await openLogin(page);
    await page.locator('input[type="email"]').fill(EMAIL);
    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.getByTitle('Your account').click();
    await expect(page.getByRole('button', { name: 'Earlier comics' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Delete my account' }).click();
    const last = page.getByRole('button', { name: 'Delete my account for good' });
    await expect(last).toBeDisabled();
    await page.getByLabel('Type your email address to confirm').fill(EMAIL);
    await last.click();

    await expect(page.getByText('Your account is deleted, with everything saved in it.')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('infinite_heroes_creator'))).toBeNull();
    await page.reload();
    await expect(page.getByRole('button', { name: /^(sign|log) in$/i }).first()).toBeVisible();
});
