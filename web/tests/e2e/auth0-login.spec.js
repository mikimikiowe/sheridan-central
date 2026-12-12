import { test, expect } from '@playwright/test';

// REAL Auth0 login against the dev tenant. Skipped unless the test accounts are set in the environment
// (never commit them; put them in the repo's .env, which is gitignored):
//   AUTH0_TEST_USER / AUTH0_TEST_PASSWORD         a verified @sheridancollege.ca test account
// The non-Sheridan check needs no account: it tries to SIGN UP with a Gmail address, which the pre-registration Action must refuse
// (the dev tenant cannot hold a verified non-Sheridan user, because that same Action blocks creating one).
// Needs web/.env with the real VITE_AUTH0_* values, and the API started with the same AUTH0_* values.
// Run: REAL_AUTH0=1 BASE_URL=http://localhost:5173 npx playwright test auth0-login   (from web/)
// NOTE: written from the plan and Auth0's Universal Login page without a tenant to try it on; adjust the selectors
// below to the real login page the first time it runs.
const { AUTH0_TEST_USER: USER, AUTH0_TEST_PASSWORD: PASS, REAL_AUTH0 } = process.env;
const real = REAL_AUTH0 === '1' && USER && PASS; // opt in: REAL_AUTH0=1 (otherwise the app runs on demo sign-in)
test.describe.configure({ mode: 'serial' });

async function loginOnAuth0(page, email, password) {
    await page.waitForURL(/auth0\.com/);
    await page.locator('input[name="username"], input[name="email"]').fill(email);
    const pw = page.locator('input[name="password"]');
    if (!(await pw.isVisible().catch(() => false))) await page.getByRole('button', { name: /continue/i }).click(); // two-step pages
    await pw.fill(password);
    await page.locator('button[type="submit"]:visible, button[name="action"]:visible').first().click();
}

test.describe('with a Sheridan test account', () => {
    test.skip(!real, 'set REAL_AUTH0=1 and AUTH0_TEST_USER / AUTH0_TEST_PASSWORD');

    test('sign in returns to the same screen, a reload keeps you signed in, and you can comment', async ({ page, request }) => {
        await page.goto('/#/saved');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await loginOnAuth0(page, USER, PASS);
        await expect(page).toHaveURL(/#\/(saved|profile)/); // back where we started (a first-time account sees "Finish your profile" first)
        const finish = page.getByRole('heading', { name: 'Finish your profile' });
        await expect(finish.or(page.getByRole('heading', { name: 'Saved events', exact: true }))).toBeVisible();
        if (await finish.isVisible()) {
            await page.getByLabel('Name').fill('Playwright Test');
            await page.getByLabel('Campus').selectOption('Trafalgar');
            await page.getByRole('button', { name: 'Continue' }).click();
        }
        await expect(page.getByRole('heading', { name: 'Saved events', exact: true })).toBeVisible();

        await page.reload();                                   // still signed in after a reload
        await expect(page.getByRole('heading', { name: 'Saved events', exact: true })).toBeVisible();

        // Comment as the real user, then remove it again
        const { events } = await (await request.get('/api/events')).json();
        const event = events.find(e => !e.isPast);
        await page.goto(`/#/event/${encodeURIComponent(event.id)}/discussion`);
        const text = `pw-auth0-${Date.now()}`;
        await page.locator('.composer-input').fill(text);
        await page.getByRole('button', { name: 'Send' }).click();
        const mine = page.locator('article.comment', { hasText: text });
        await expect(mine).toBeVisible();
        await mine.getByRole('button', { name: /more|options|menu/i }).click();
        await page.getByRole('menuitem', { name: /delete/i }).click();
        await page.getByRole('button', { name: /^delete$/i }).click();
        await expect(mine).toHaveCount(0);
    });

    test('sign out clears the saved copy of your data and returns to signed out', async ({ page }) => {
        await page.goto('/#/profile');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await loginOnAuth0(page, USER, PASS);
        await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
        await page.waitForTimeout(2000); // let the offline copy be written
        const has = () => page.evaluate(() => new Promise((res) => {
            const open = indexedDB.open('keyval-store');
            open.onsuccess = () => { const g = open.result.transaction('keyval').objectStore('keyval').get('sc-query-cache'); g.onsuccess = () => res(Boolean(g.result)); };
            open.onerror = () => res(false);
        }));
        expect(await has()).toBe(true);
        await page.getByRole('button', { name: 'Sign out' }).click();
        await expect(page).toHaveURL(/#\/events$/); // sign out goes through Auth0 and comes back to Events
        await page.goto('/#/profile'); // Events is public and has no Sign in button; Profile is locked when signed out
        await expect(page.getByRole('button', { name: 'Sign in', exact: true }).first()).toBeVisible();
        expect(await has()).toBe(false);
        // The service worker may keep the PUBLIC events list (production build). Nothing signed-in (/api/me...) may remain.
        const signedInCopies = await page.evaluate(async () => {
            const found = [];
            for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) if (/\/api\/me/.test(req.url)) found.push(req.url);
            return found;
        });
        expect(signedInCopies).toEqual([]);
    });
});

test.describe('with a non-Sheridan email', () => {
    test.skip(!real, 'set REAL_AUTH0=1 and AUTH0_TEST_USER / AUTH0_TEST_PASSWORD');

    test('cannot create an account and sees the friendly message', async ({ page }) => {
        await page.goto('/#/saved');
        await page.getByRole('button', { name: 'Create account' }).click();
        await page.waitForURL(/auth0\.com/);
        await page.locator('input[name="email"], input[name="username"]').fill(`pw-refused-${Date.now()}@gmail.com`);
        await page.locator('input[name="password"]').fill('Not-A-Real-Pass-123!');
        await page.locator('button[type="submit"]:visible, button[name="action"]:visible').first().click();
        await expect(page.getByText(/Sheridan Central is for Sheridan|invalid.?email.?domain/i)).toBeVisible();
        await expect(page).toHaveURL(/auth0\.com/); // still on the Auth0 page: no account, no sign-in
    });
});
