import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents, card, gotoEvents } from './helpers.js';

test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

test('event page shows the facts and an action bar', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await page.goto(`/#/event/${encodeURIComponent(first.id)}`);
    await expect(page.locator('.detail-title')).toHaveText(first.title);
    await expect(page.locator('dl.info dt', { hasText: 'Date' })).toBeVisible();
    await expect(page.locator('.discussion-card')).toBeVisible();
    await expect(page.locator('.action-bar a.btn')).toHaveAttribute('href', first.url);
    await expect(page.locator('.action-bar a.btn')).toHaveAttribute('target', '_blank');
});

test('Register opens the source page once, toggles to Registered, and is remembered', async ({ page, request }) => {
    const { first } = await pickEvents(request);
    await page.addInitScript(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a[0]); return null; }; });
    await page.goto(`/#/event/${encodeURIComponent(first.id)}`);
    const reg = page.locator('.action-bar button.btn');
    await expect(reg).toHaveText('Register');
    await reg.click();
    await expect(reg).toHaveText('Registered');
    expect(await page.evaluate(() => window.__opened)).toEqual(first.url ? [first.url] : []);
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('registered')))).toContain(first.id);
    await page.reload();
    await expect(page.locator('.action-bar button.btn')).toHaveText('Registered');
    await page.locator('.action-bar button.btn').click(); // un-register: does not open anything
    await expect(page.locator('.action-bar button.btn')).toHaveText('Register');
    expect(await page.evaluate(() => window.__opened.length)).toBe(0); // (counter restarts after the reload)
});

test('action bar buttons stay on one line', async ({ page, request }) => {
    const { all } = await pickEvents(request);
    for (const w of [320, 360, 430]) {
        await page.setViewportSize({ width: w, height: 800 });
        for (const e of all.slice(0, 3)) {
            await page.goto(`/#/event/${encodeURIComponent(e.id)}`);
            await expect(page.locator('.detail-title')).toBeVisible();
            for (const b of await page.locator('.action-bar .btn').all()) {
                const h = (await b.boundingBox()).height;
                expect(h, `${e.source_name} at ${w}px`).toBeLessThan(60);
            }
        }
    }
});

test('unknown event shows an error with a way back', async ({ page }) => {
    await page.goto('/#/event/does-not-exist');
    await expect(page.getByRole('heading', { name: "Couldn't open this event" })).toBeVisible();
    await page.getByRole('link', { name: 'Back to events' }).click();
    await expect(page).toHaveURL(/#\/events$/);
});

test('chat button and discussion card both open the discussion sheet', async ({ page, request }) => {
    const { busy } = await pickEvents(request);
    await page.goto(`/#/event/${encodeURIComponent(busy.id)}`);
    await expect(page.locator('.chat-btn .count-badge')).toHaveText(String(busy.commentCount));
    await page.locator('.chat-btn').click();
    await expect(page).toHaveURL(/\/discussion$/);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close discussion' }).click();
    await expect(page).toHaveURL(new RegExp(`#/event/${encodeURIComponent(busy.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    await page.locator('.discussion-card').click();
    await expect(page.getByRole('dialog')).toBeVisible();
});
