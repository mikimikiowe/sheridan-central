import { test, expect } from '@playwright/test';

// Real sign-in turned on with a FAKE Auth0 tenant (no real login is possible here): what a signed-out person sees,
// and that the Sign in buttons send them to Auth0 with the right request. Run with BASE_URL=http://localhost:5174.
const HOST = 'fake-tenant.auth0.com';

test.beforeEach(async ({ page }) => {
    await page.route(`https://${HOST}/**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>fake login</h1>' }));
});

test('signed out: events are browsable, the tab bar shows, there is no bell and no demo picker', async ({ page }) => {
    const apiHeaders = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/')) apiHeaders.push(r.headers()); });
    await page.goto('/#/events');
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/);
    await expect(page.locator('.tab')).toHaveCount(4);
    await expect(page.locator('.bell')).toHaveCount(0);
    await expect(page.getByText('Choose a demo student')).toHaveCount(0);
    expect(apiHeaders.length).toBeGreaterThan(0);
    for (const h of apiHeaders) { expect(h['x-user-id']).toBeUndefined(); expect(h['authorization']).toBeUndefined(); }
});

test('Save asks you to sign in and sends nothing to the API', async ({ page }) => {
    const writes = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/api/')) writes.push(r.url()); });
    await page.goto('/#/events');
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/);
    await page.locator('.save-toggle').first().click();
    await expect(page.locator('.toast')).toContainText('Sign in to save events.');
    expect(writes).toEqual([]);
});

for (const [hash, what] of [['saved', 'see your saved events'], ['activity', 'see your activity'], ['profile', 'see your profile'],
    ['profile/settings', 'change your settings'], ['profile/subscribed', 'manage your subscriptions']]) {
    test(`/${hash} is locked: "Sign in to ${what}" with both buttons`, async ({ page }) => {
        await page.goto(`/#/${hash}`);
        await expect(page.getByRole('heading', { name: `Sign in to ${what}` })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
    });
}

test('an event and its discussion can be read signed out, but not joined', async ({ page, request }) => {
    const { events } = await (await request.get('/api/events')).json();
    const busy = events.find(e => e.commentCount > 0);
    await page.goto(`/#/event/${encodeURIComponent(busy.id)}/discussion`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('article.comment').first()).toBeVisible();
    await expect(page.locator('.composer-input')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign in to join the discussion' })).toBeVisible();
    await expect(page.locator('.c-reply').first()).toBeVisible();
    // Reply sends you to sign in instead of opening a composer
    const login = page.waitForRequest((r) => r.url().startsWith(`https://${HOST}/authorize`));
    await page.locator('.c-reply').first().click();
    await login;
});

test('Sign in goes to Auth0 with the right request, and Create account asks for the sign-up page', async ({ page, baseURL }) => {
    await page.goto('/#/saved');
    let req = page.waitForRequest((r) => r.url().startsWith(`https://${HOST}/authorize`));
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    let q = new URL((await req).url()).searchParams;
    expect(q.get('client_id')).toBe('fake-client-id');
    expect(q.get('audience')).toBe('https://api.sheridancentral');
    expect(q.get('redirect_uri')).toBe(baseURL);
    expect(q.get('scope')).toContain('offline_access');
    expect(q.get('code_challenge_method')).toBe('S256'); // the safe browser flow (PKCE), no client secret
    expect(q.get('screen_hint')).toBeNull();
    expect(q.get('prompt')).toBe('login'); // always show the form, never silently reuse an earlier half-finished attempt

    await page.goto('/#/saved');
    req = page.waitForRequest((r) => r.url().startsWith(`https://${HOST}/authorize`));
    await page.getByRole('button', { name: 'Create account' }).click();
    q = new URL((await req).url()).searchParams;
    expect(q.get('screen_hint')).toBe('signup');
    expect(q.get('prompt')).toBe('login');
});

test('coming back from Auth0 with a bad code does not break the app', async ({ page }) => {
    await page.goto('/?code=bad&state=bad#/events');
    await expect(page.locator('.count-line, .message').first()).toBeVisible();
    await expect(page.locator('.tab')).toHaveCount(4);
});
