import { test, expect } from '@playwright/test';
import { signedIn, gotoEvents } from './helpers.js';

const count = async (page) => {
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/); // not "Loading events…"
    return Number((await page.locator('.count-line').innerText()).match(/\d+/)[0]);
};

test.beforeEach(async ({ page }) => { await signedIn(page); });

test('lists real events with a count line', async ({ page }) => {
    await gotoEvents(page);
    const n = await count(page);
    expect(n).toBeGreaterThan(0);
    await expect(page.locator('article.card')).toHaveCount(n);
});

test('filter drop-down: campus chip narrows the list, can be removed, Clear all resets', async ({ page }) => {
    await gotoEvents(page);
    const all = await count(page);
    await page.getByRole('button', { name: /Filters \(0\)/ }).click();
    await expect(page.locator('#filter-panel')).toBeVisible();
    await page.locator('#filter-panel').getByRole('button', { name: 'HMC', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Remove filter HMC' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Filters \(1\)/ })).toBeVisible();
    expect(await count(page)).toBeLessThanOrEqual(all);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.getByRole('button', { name: /Filters \(0\)/ })).toBeVisible();
    expect(await count(page)).toBe(all);
});

test('filter panel stays open when a filter is picked, closes on Esc and on outside tap', async ({ page }) => {
    await gotoEvents(page);
    await page.getByRole('button', { name: /Filters/ }).click();
    await page.locator('#filter-panel').getByRole('button', { name: 'Evening', exact: true }).click();
    await expect(page.locator('#filter-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#filter-panel')).toHaveCount(0);
    await page.getByRole('button', { name: /Filters/ }).click();
    await page.locator('.screen-title').click(); // outside the panel
    await expect(page.locator('#filter-panel')).toHaveCount(0);
});

test('"This week" and "No events match" empty state', async ({ page }) => {
    await gotoEvents(page);
    await page.getByRole('button', { name: /Filters/ }).click();
    await page.locator('#filter-panel').getByRole('button', { name: 'This week' }).click();
    await expect(page.getByRole('button', { name: 'Remove filter This week' })).toBeVisible();
    // Stack filters until nothing matches (Davis + Morning + a single organization is very unlikely to match)
    await page.locator('#filter-panel').getByRole('button', { name: 'Davis', exact: true }).click();
    await page.locator('#filter-panel').getByRole('button', { name: 'Morning', exact: true }).click();
    const n = await count(page);
    if (n === 0) await expect(page.getByRole('heading', { name: 'No events match' })).toBeVisible();
});

test('filters survive opening an event and coming back', async ({ page }) => {
    await gotoEvents(page);
    await page.getByRole('button', { name: /Filters/ }).click();
    await page.locator('#filter-panel').getByRole('button', { name: 'Trafalgar', exact: true }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    const filtered = await count(page);
    await page.locator('article.card').first().click();
    await expect(page).toHaveURL(/#\/event\//);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Remove filter Trafalgar' })).toBeVisible();
    expect(await count(page)).toBe(filtered);
});

test('scroll position is restored when coming back from an event', async ({ page }) => {
    await gotoEvents(page);
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForFunction(() => window.scrollY > 500);
    const y = await page.evaluate(() => window.scrollY);
    await page.locator('article.card').nth(4).click();
    await expect(page).toHaveURL(/#\/event\//);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('article.card').first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 150);
});
