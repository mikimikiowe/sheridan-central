import { test, expect } from '@playwright/test';
import { signedIn, resetUser, gotoEvents } from './helpers.js';

test('signed out: shows the demo picker and no tab bar; picking a student opens the feed', async ({ page }) => {
    // '' means signed out; a missing key falls back to the default demo student (same as the old app)
    await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { localStorage.setItem('userId', '""'); sessionStorage.setItem('__init', '1'); } });
    await page.goto('/#/events');
    await expect(page.getByRole('heading', { name: 'Choose a demo student' })).toBeVisible();
    await expect(page.locator('.tabbar .tab')).toHaveCount(0);
    await page.getByRole('button', { name: /S\. Rivera/ }).click();
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/);
    await expect(page.locator('.tabbar .tab')).toHaveCount(4);
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('userId')))).toBe('u_srivera');
});

test('API calls carry X-User-Id', async ({ page }) => {
    await signedIn(page);
    const seen = [];
    page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/') && !r.url().endsWith('/api/users')) seen.push(r.headers()['x-user-id']); });
    await gotoEvents(page);
    await page.waitForLoadState('networkidle');
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(['u_srivera']));
});

test('tab bar links change routes and mark the current tab', async ({ page }) => {
    await signedIn(page);
    await gotoEvents(page);
    for (const [name, hash] of [['Saved', '#/saved'], ['Activity', '#/activity'], ['Profile', '#/profile'], ['Events', '#/events']]) {
        await page.locator('.tabbar').getByRole('link', { name }).click();
        await expect(page).toHaveURL(new RegExp(`${hash}$`));
        await expect(page.locator('.tabbar .tab[aria-current="page"]')).toContainText(name);
    }
});

test('sign out returns to the picker and remembers it after reload', async ({ page }) => {
    await signedIn(page);
    await page.goto('/#/profile');
    await expect(page.locator('.profile-name')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a demo student' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('userId'))).toBe('""');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Choose a demo student' })).toBeVisible();
});
