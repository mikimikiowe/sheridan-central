import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents } from './helpers.js';

test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

test('Activity lists threads you commented on, with Event details / Open', async ({ page }) => {
    await page.goto('/#/activity');
    await expect(page.getByRole('heading', { name: 'My Activity' })).toBeVisible();
    await expect(page.locator('.activity-title').first()).toBeVisible();
    await page.getByRole('link', { name: 'Open' }).first().click();
    await expect(page).toHaveURL(/\/discussion$/);
    await expect(page.getByRole('dialog')).toBeVisible();
});

test('Notifications panel opens from the bell and closes on Esc', async ({ page }) => {
    await page.goto('/#/events');
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.locator('.notif-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.notif-panel')).toHaveCount(0);
});

test('Profile shows the student, stats and links', async ({ page }) => {
    await page.goto('/#/profile');
    await expect(page.locator('.profile-name')).toHaveText('S. Rivera');
    await expect(page.locator('.stat')).toHaveCount(3);
    await expect(page.getByRole('link', { name: /Account settings/ })).toBeVisible();
});

test('Account settings and Subscribed render (read-only checks)', async ({ page }) => {
    await page.goto('/#/profile/settings');
    await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();
    await expect(page.locator('.row').first()).toBeVisible();
    await page.goto('/#/profile/subscribed');
    await expect(page.getByRole('heading', { name: 'Subscribed' })).toBeVisible();
    await expect(page.locator('.row').first()).toBeVisible();
});

test('signing in as someone else shows their profile', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('userId', '"u_apatel"'));
    await signedIn(page, 'u_apatel');
    await page.goto('/#/profile');
    await expect(page.locator('.profile-name')).toHaveText('A. Patel');
});
