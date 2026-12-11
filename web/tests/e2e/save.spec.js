import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents, card, gotoEvents, topElementAt } from './helpers.js';

test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

test('Save from a card persists on the server and after reload; shows on Saved', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await gotoEvents(page);
    const btn = card(page, first.title).locator('.save-toggle');
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/#\/events$/); // did not open the card
    await page.reload();
    await expect(card(page, first.title).locator('.save-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.tabbar').getByRole('link', { name: 'Saved' }).click();
    await expect(card(page, first.title)).toBeVisible();
});

test('Save rolls back and shows a toast when the server refuses', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await gotoEvents(page);
    await page.route('**/api/me/saves/**', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"nope"}' }));
    const btn = card(page, first.title).locator('.save-toggle');
    await btn.click();
    await expect(page.locator('.toast')).toContainText("Couldn't update your saved events");
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
});

test('Saved: remove with Undo, then empty state', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await request.put(`/api/me/saves/${encodeURIComponent(first.id)}`, { headers: { 'X-User-Id': 'u_srivera' } });
    await page.goto('/#/saved');
    await expect(card(page, first.title)).toBeVisible();
    await card(page, first.title).getByRole('button', { name: /Remove .* from saved/ }).click();
    await expect(page.getByRole('heading', { name: 'No saved events' })).toBeVisible();
    await page.locator('.toast-action', { hasText: 'Undo' }).click();
    await expect(card(page, first.title)).toBeVisible();
});

test('Saved: "Clear past events" with nothing past says so', async ({ page }) => {
    await page.goto('/#/saved');
    await page.getByRole('button', { name: 'Clear past events' }).click();
    await expect(page.locator('.toast')).toContainText('No past events to clear');
});

test('event page Save toggles and keeps in sync with the server', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await page.goto(`/#/event/${encodeURIComponent(first.id)}`);
    const btn = page.locator('.hero .save-toggle');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    // the button flips at once; the server catches up a moment later
    await expect.poll(async () => (await (await request.get('/api/me/saves', { headers: { 'X-User-Id': 'u_srivera' } })).json()).events.map(e => e.id)).toContain(first.id);
});

// Round 5 bug: the Save button's invisible tap area once covered Back and Chat
test('tapping Back or Chat on the event page never presses Save', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    for (const w of [360, 430]) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.goto(`/#/event/${encodeURIComponent(first.id)}`);
        await expect(page.locator('.hero .save-toggle')).toBeVisible();
        expect(await topElementAt(page, page.getByRole('button', { name: 'Back', exact: true }))).not.toContain('save-toggle');
        expect(await topElementAt(page, page.locator('.chat-btn'))).not.toContain('save-toggle');
    }
    // and really clicking Chat then closing leaves Save alone
    await page.locator('.chat-btn').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close discussion' }).click();
    await expect(page.locator('.hero .save-toggle')).toHaveAttribute('aria-pressed', 'false');
    const saves = await (await request.get('/api/me/saves', { headers: { 'X-User-Id': 'u_srivera' } })).json();
    expect(saves.events).toHaveLength(0);
});
