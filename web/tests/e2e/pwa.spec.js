import { test, expect } from '@playwright/test';
import { signedIn, gotoEvents } from './helpers.js';

// Needs a production build with a service worker: for the React app use BASE_URL=http://localhost:4173.

test('Chrome says the app is installable (no installability errors)', async ({ page, context }) => {
    await signedIn(page);
    await gotoEvents(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true), null, { timeout: 15_000 });
    await page.reload();
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ name: 'Sheridan Central', display: 'standalone', start_url: '/' });
});

test('the old worker\'s shell-v1 and api-v1 caches are removed when the new worker takes over', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'The old app still uses shell-v1 itself.');
    await signedIn(page);
    await page.goto('/manifest.webmanifest'); // same origin, but no app and no worker yet
    await page.evaluate(async () => { for (const n of ['shell-v1', 'api-v1']) await (await caches.open(n)).put('/stale', new Response('old')); });
    await gotoEvents(page);
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter(n => n === 'shell-v1' || n === 'api-v1').length)).toBe(0);
});

test('the app shell is precached with hashed files, not a hand-kept list', async ({ page }) => {
    test.skip(!process.env.BASE_URL, 'Old app: hand-kept list.');
    await signedIn(page);
    await gotoEvents(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15_000 }).catch(() => page.reload());
    const urls = await page.evaluate(async () => {
        const out = [];
        for (const n of await caches.keys()) if (n.includes('precache')) out.push(...(await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname));
        return out;
    });
    expect(urls.some(u => /^\/assets\/index-.*\.js$/.test(u))).toBe(true);
    expect(urls).toContain('/index.html');
    expect(urls).toContain('/icons/icon-192.png');
});

test('requests carrying an Authorization header are never saved by the service worker', async ({ page }) => {
    await signedIn(page);
    await gotoEvents(page);
    await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15_000 }).catch(async () => {
        await page.reload();
        await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15_000 });
    });
    const cached = await page.evaluate(async () => {
        await fetch('/api/sources', { headers: { Authorization: 'Bearer not-a-real-token' } });  // like a real sign-in request
        await fetch('/api/events');                                                            // a public request
        await new Promise(r => setTimeout(r, 500));
        const out = [];
        for (const name of await caches.keys()) if (name.startsWith('api-')) for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname + new URL(r.url).search);
        return out;
    });
    expect(cached.some(u => u.startsWith('/api/events') && u.includes('__user=anon'))).toBe(true);   // public copy is kept
    expect(cached.some(u => u.startsWith('/api/sources') && u.includes('__user=anon'))).toBe(false); // token request is not
});
