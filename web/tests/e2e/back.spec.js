import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents, gotoEvents } from './helpers.js';

const back = (page) => page.getByRole('button', { name: 'Back', exact: true });

test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

test('Events -> event -> Back returns to Events', async ({ page }) => {
    await gotoEvents(page);
    await page.locator('article.card').first().click();
    await expect(page).toHaveURL(/#\/event\/[^/]+$/);
    await back(page).click();
    await expect(page).toHaveURL(/#\/events$/);
});

test('Saved -> event -> Back returns to Saved', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await request.put(`/api/me/saves/${encodeURIComponent(first.id)}`, { headers: { 'X-User-Id': 'u_srivera' } });
    await page.goto('/#/saved');
    await page.locator('article.card').first().click();
    await expect(page).toHaveURL(/#\/event\//);
    await back(page).click();
    await expect(page).toHaveURL(/#\/saved$/);
});

test('refresh on an event page, then Back, goes to the list you came from', async ({ page }) => {
    await gotoEvents(page);
    await page.locator('article.card').first().click();
    await expect(page).toHaveURL(/#\/event\//);
    await page.reload();
    await expect(page.locator('.detail-title')).toBeVisible();
    await back(page).click();
    await expect(page).toHaveURL(/#\/events$/);
});

test('refresh on an event opened from Saved, then Back, returns to Saved', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await request.put(`/api/me/saves/${encodeURIComponent(first.id)}`, { headers: { 'X-User-Id': 'u_srivera' } });
    await page.goto('/#/saved');
    await page.locator('article.card').first().click();
    await page.reload();
    await expect(page.locator('.detail-title')).toBeVisible();
    await back(page).click();
    await expect(page).toHaveURL(/#\/saved$/);
});

test('opening an event link directly (no earlier page): Back falls back to Events', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await page.goto(`/#/event/${encodeURIComponent(first.id)}`);
    await expect(page.locator('.detail-title')).toBeVisible();
    await back(page).click();
    await expect(page).toHaveURL(/#\/events$/);
});

test('Profile -> Account settings -> Back, and Profile -> Subscribed -> Back', async ({ page }) => {
    await page.goto('/#/profile');
    await page.getByRole('link', { name: /Account settings/ }).click();
    await expect(page).toHaveURL(/#\/profile\/settings$/);
    await back(page).click();
    await expect(page).toHaveURL(/#\/profile$/);
    await page.getByRole('link', { name: /Subscribed/ }).click();
    await expect(page).toHaveURL(/#\/profile\/subscribed$/);
    await back(page).click();
    await expect(page).toHaveURL(/#\/profile$/);
});

test('Settings opened directly: Back falls back to Profile', async ({ page }) => {
    await page.goto('/#/profile/settings');
    await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();
    await back(page).click();
    await expect(page).toHaveURL(/#\/profile$/);
});

test('closing the discussion returns to the event page (opened from it, and opened directly)', async ({ page, request }) => {
    const { busy } = await pickEvents(request);
    const eventHash = new RegExp(`#/event/${encodeURIComponent(busy.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    await page.goto(`/#/event/${encodeURIComponent(busy.id)}`);
    await page.locator('.chat-btn').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(eventHash);
    // directly
    await page.goto(`/#/event/${encodeURIComponent(busy.id)}/discussion`);
    await page.reload();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close discussion' }).click();
    await expect(page).toHaveURL(eventHash);
    await expect(page.locator('.detail-title')).toBeVisible();
});
