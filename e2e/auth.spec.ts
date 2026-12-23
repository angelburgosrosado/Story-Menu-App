import { test, expect } from '@playwright/test';
import { EMAIL, PASSWORD, standInAccounts } from './helpers';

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
