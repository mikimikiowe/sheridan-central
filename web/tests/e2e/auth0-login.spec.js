import { test, expect } from '@playwright/test';

// REAL Auth0 login against the dev tenant. Skipped unless the test accounts are set in the environment
// (never commit them; put them in the repo's .env, which is gitignored):
//   AUTH0_TEST_USER / AUTH0_TEST_PASSWORD         a verified @sheridancollege.ca test account
//   AUTH0_TEST_BAD_USER / AUTH0_TEST_BAD_PASSWORD an account that is NOT a Sheridan email (must be refused)
// Needs web/.env with the real VITE_AUTH0_* values, and the API started with the same AUTH0_* values.
// Run: AUTH0 ... BASE_URL=http://localhost:5173 npx playwright test -c web auth0-login
// NOTE: written from the plan and Auth0's Universal Login page without a tenant to try it on; adjust the selectors
// below to the real login page the first time it runs.
const { AUTH0_TEST_USER: USER, AUTH0_TEST_PASSWORD: PASS, AUTH0_TEST_BAD_USER: BAD, AUTH0_TEST_BAD_PASSWORD: BAD_PASS } = process.env;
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
    test.skip(!USER || !PASS, 'AUTH0_TEST_USER / AUTH0_TEST_PASSWORD not set');

    test('sign in returns to the same screen, a reload keeps you signed in, and you can comment', async ({ page, request }) => {
        await page.goto('/#/saved');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await loginOnAuth0(page, USER, PASS);
        await expect(page).toHaveURL(/#\/(saved|profile)/); // back where we started (a first-time account sees "Finish your profile" first)
        const finish = page.getByRole('heading', { name: 'Finish your profile' });
        if (await finish.isVisible().catch(() => false)) {
            await page.getByLabel('Name').fill('Playwright Test');
            await page.getByLabel('Campus').selectOption('Trafalgar');
            await page.getByRole('button', { name: 'Continue' }).click();
        }
        await expect(page.getByRole('heading', { name: 'Saved events' })).toBeVisible();

        await page.reload();                                   // still signed in after a reload
        await expect(page.getByRole('heading', { name: 'Saved events' })).toBeVisible();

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
        await page.waitForURL((u) => !/auth0\.com/.test(u.href));
        await expect(page.getByRole('button', { name: 'Sign in', exact: true }).first()).toBeVisible();
        expect(await has()).toBe(false);
        expect((await page.evaluate(() => caches.keys())).filter(n => n.startsWith('api-')).length).toBe(0);
    });
});

test.describe('with a non-Sheridan account', () => {
    test.skip(!BAD || !BAD_PASS, 'AUTH0_TEST_BAD_USER / AUTH0_TEST_BAD_PASSWORD not set');

    test('is refused with the friendly message', async ({ page }) => {
        await page.goto('/#/saved');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await loginOnAuth0(page, BAD, BAD_PASS);
        await expect(page.getByText(/Sheridan Central is for Sheridan/i)).toBeVisible();
    });
});
