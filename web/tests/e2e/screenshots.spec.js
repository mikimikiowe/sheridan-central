import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents } from './helpers.js';

// Baseline screenshots of every screen at 360 and 430 px (saved in web/tests/baseline/).
// Retake with:  npx playwright test screenshots --update-snapshots   (against the OLD app only)
// Relative times ("5m ago") change, so they are masked.
const WIDTHS = [360, 430];

for (const width of WIDTHS) {
    test.describe(`${width}px`, () => {
        test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });
        test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

        const shot = async (page, name, extra = []) => {
            await page.evaluate(() => document.fonts.ready);
            await page.waitForLoadState('networkidle');
            await expect(page).toHaveScreenshot(`${name}-${width}.png`, {
                mask: [page.locator('.c-time, .sub, .row-sub, .notif-time, time'), ...extra], animations: 'disabled', caret: 'hide',
            });
        };

        test('signin', async ({ page }) => {
            await page.addInitScript(() => { localStorage.setItem('userId', '""'); });
            await page.goto('/#/events');
            await expect(page.getByRole('heading', { name: 'Choose a demo student' })).toBeVisible();
            await expect(page.locator('.source-row').first()).toBeVisible();
            await shot(page, 'signin');
        });

        test('feed', async ({ page }) => {
            await page.goto('/#/events');
            await expect(page.locator('article.card').first()).toBeVisible();
            await shot(page, 'feed');
        });

        test('feed with filters open', async ({ page }) => {
            await page.goto('/#/events');
            await expect(page.locator('article.card').first()).toBeVisible();
            await page.getByRole('button', { name: /Filters/ }).click();
            await shot(page, 'feed-filters');
        });

        test('detail', async ({ page, request }) => {
            const { busy } = await pickEvents(request);
            await page.goto(`/#/event/${encodeURIComponent(busy.id)}`);
            await expect(page.locator('.detail-title')).toBeVisible();
            await shot(page, 'detail');
        });

        test('discussion', async ({ page, request }) => {
            const { busy } = await pickEvents(request);
            await page.goto(`/#/event/${encodeURIComponent(busy.id)}/discussion`);
            await expect(page.locator('article.comment').first()).toBeVisible();
            await shot(page, 'discussion');
        });

        test('saved', async ({ page, request }) => {
            const { first } = await pickEvents(request);
            await request.put(`/api/me/saves/${encodeURIComponent(first.id)}`, { headers: { 'X-User-Id': 'u_srivera' } });
            await page.goto('/#/saved');
            await expect(page.locator('article.card').first()).toBeVisible();
            await shot(page, 'saved');
        });

        test('saved empty', async ({ page }) => {
            await page.goto('/#/saved');
            await expect(page.getByRole('heading', { name: 'No saved events' })).toBeVisible();
            await shot(page, 'saved-empty');
        });

        test('activity', async ({ page }) => {
            await page.goto('/#/activity');
            await expect(page.locator('.activity-title').first()).toBeVisible();
            await shot(page, 'activity');
        });

        test('notifications', async ({ page }) => {
            await page.goto('/#/events');
            await expect(page.locator('article.card').first()).toBeVisible();
            await page.getByRole('button', { name: 'Notifications' }).click();
            await expect(page.locator('.notif-panel')).toBeVisible();
            await page.waitForTimeout(300);
            await shot(page, 'notifications');
        });

        test('profile', async ({ page }) => {
            await page.goto('/#/profile');
            await expect(page.locator('.profile-name')).toBeVisible();
            await shot(page, 'profile');
        });

        test('settings', async ({ page }) => {
            await page.goto('/#/profile/settings');
            await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();
            await page.waitForTimeout(300);
            await shot(page, 'settings');
        });

        test('subscribed', async ({ page }) => {
            await page.goto('/#/profile/subscribed');
            await expect(page.getByRole('heading', { name: 'Subscribed' })).toBeVisible();
            await expect(page.locator('.row').first()).toBeVisible();
            await shot(page, 'subscribed');
        });
    });
}
