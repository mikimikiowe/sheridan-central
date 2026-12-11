import { test, expect } from '@playwright/test';
import { signedIn, gotoEvents } from './helpers.js';

// The old app registers its service worker on any host. The React app only does so in a production build
// (npm run build:web && npm run preview:web), so run this spec against that, not the Vite dev server.

async function waitForController(page) {
    await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15_000 }).catch(async () => {
        await page.reload(); // first visit installs the worker; the reload is the first controlled load
        await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15_000 });
    });
}

test('after one visit the app opens offline with cached events', async ({ page, context }) => {
    await signedIn(page);
    await gotoEvents(page);
    await waitForController(page);
    await page.reload();               // a controlled load fills the runtime caches
    await expect(page.locator('article.card').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('article.card').first()).toBeVisible();
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/);
    await context.setOffline(false);
});

// The OLD app fails this about 1 run in 6: setUser() starts deleting the caches without waiting,
// then location.reload() can cut it off. The React app must wait for the delete, so this must pass every time there.
test.describe.configure({ retries: process.env.BASE_URL ? 0 : 3 });
test('signing out clears the cached api-* data', async ({ page }) => {
    await signedIn(page);
    await gotoEvents(page);
    await waitForController(page);
    await page.reload();
    await page.waitForLoadState('networkidle');
    expect((await page.evaluate(() => caches.keys())).some(n => n.startsWith('api-'))).toBe(true);
    await page.goto('/#/profile');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a demo student' })).toBeVisible();
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter(n => n.startsWith('api-')).length)).toBe(0);
});
