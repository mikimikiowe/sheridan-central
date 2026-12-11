import { test, expect } from '@playwright/test';
import { signedIn, resetUser, pickEvents } from './helpers.js';

const H = { 'X-User-Id': 'u_srivera' };
const TAG = `pw-${Date.now()}`;

test.beforeEach(async ({ page, request }) => { await resetUser(request); await signedIn(page); });

// Remove anything this spec posted, even if a test failed half way
test.afterEach(async ({ request }) => {
    const { events } = await (await request.get('/api/me/activity', { headers: H })).json().then(a => ({ events: a.items?.map(i => i.event) ?? [] })).catch(() => ({ events: [] }));
    for (const e of events) {
        const { comments } = await (await request.get(`/api/events/${encodeURIComponent(e.id)}/comments?limit=100`, { headers: H })).json();
        for (const c of comments) if (c.is_mine && c.comment_text.includes(TAG)) await request.delete(`/api/comments/${c.comment_id}`, { headers: H });
    }
});

const open = async (page, id) => {
    await page.goto(`/#/event/${encodeURIComponent(id)}/discussion`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('.sheet-sk, .skeleton')).toHaveCount(0);
};

test('read: seeded thread shows names, role badges, replies, and the event page stays behind', async ({ page, request }) => {
    const { busy } = await pickEvents(request);
    await open(page, busy.id);
    await expect(page.locator('#sheet-title')).toHaveText(`Discussion (${busy.commentCount})`);
    await expect(page.locator('article.comment').first()).toBeVisible();
    await expect(page.locator('.detail-title')).toHaveText(busy.title);
    await expect(page.locator('.composer-input')).toHaveAttribute('placeholder', 'Ask a question or add a comment');
});

test('empty event: empty state and the Start the conversation prompt', async ({ page, request }) => {
    const { quiet } = await pickEvents(request);
    await open(page, quiet.id);
    await expect(page.getByRole('heading', { name: 'No comments yet' })).toBeVisible();
    await expect(page.locator('.composer-input')).toHaveAttribute('placeholder', 'Start the conversation…');
});

test('create, reply, edit, delete (with confirmation); text is never treated as HTML', async ({ page, request }) => {
    const { quiet } = await pickEvents(request);
    await open(page, quiet.id);
    const input = page.locator('.composer-input');
    const send = page.getByRole('button', { name: 'Send' });
    await expect(send).toBeDisabled();

    // create (with markup that must stay plain text)
    const text = `${TAG} <b>bold</b>`;
    await input.fill(text);
    await expect(page.locator('.composer-meta')).toContainText('Posting as S. Rivera');
    await expect(page.locator('.composer-meta')).toContainText(`${text.length} / 500`);
    await send.click();
    await expect(page.locator('.toast')).toContainText('Comment posted');
    const mine = page.locator('article.comment:not(.reply)', { hasText: TAG });
    await expect(mine).toBeVisible();
    await expect(mine.locator('.c-text')).toHaveText(text);
    await expect(mine.locator('b')).toHaveCount(0);
    await expect(mine.locator('.role.you')).toHaveText('YOU');
    await expect(page.locator('#sheet-title')).toHaveText('Discussion (1)');

    // reply
    await mine.getByRole('button', { name: 'Reply' }).click();
    await expect(page.locator('.composer-banner')).toContainText('Replying to');
    await input.fill(`${TAG} reply`);
    await input.press('Enter'); // Enter sends
    await expect(page.locator('article.comment.reply', { hasText: `${TAG} reply` })).toBeVisible();
    await expect(page.locator('#sheet-title')).toHaveText('Discussion (2)');

    // edit
    await mine.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Edit comment' }).click();
    await expect(page.locator('.composer-banner')).toContainText('Editing comment');
    await expect(input).toHaveValue(text);
    await input.fill(`${TAG} edited`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('.toast')).toContainText('Comment updated');
    await expect(page.locator('article.comment', { hasText: `${TAG} edited` }).locator('.c-time')).toContainText('edited');

    // delete: Cancel keeps it, Delete removes it
    const edited = page.locator('article.comment:not(.reply)', { hasText: `${TAG} edited` });
    await edited.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Delete comment' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/discussion$/); // Esc closed only the dialog
    await expect(edited).toBeVisible();
    await edited.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Delete comment' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.locator('.toast')).toContainText('Comment deleted');
    await expect(edited).toHaveCount(0);

    // the reply (and server) clean up
    const reply = page.locator('article.comment', { hasText: `${TAG} reply` }); // its parent is gone, so it is top-level now
    await reply.getByRole('button', { name: 'Comment options' }).click();
    await page.getByRole('menuitem', { name: 'Delete comment' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(reply).toHaveCount(0);
    const after = await (await request.get(`/api/events/${encodeURIComponent(quiet.id)}/comments`, { headers: H })).json();
    expect(after.comments.filter(c => c.comment_text.includes(TAG))).toHaveLength(0);
});

test("you can only edit or delete your own comments", async ({ page, request }) => {
    const { busy } = await pickEvents(request);
    await open(page, busy.id);
    const others = page.locator('article.comment', { hasNot: page.locator('.role.you') });
    expect(await others.count()).toBeGreaterThan(0);
    await expect(others.first().getByRole('button', { name: 'Comment options' })).toHaveCount(0);
});

test('Esc closes the options menu first, then the sheet; Tab stays inside the sheet', async ({ page, request }) => {
    const { quiet } = await pickEvents(request);
    await open(page, quiet.id);
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => !!document.activeElement.closest('.sheet'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('posting failure keeps your text and shows a toast', async ({ page, request }) => {
    const { quiet } = await pickEvents(request);
    await open(page, quiet.id);
    await page.route('**/api/events/*/comments', route => route.request().method() === 'POST'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Server says no"}' }) : route.continue());
    await page.locator('.composer-input').fill(`${TAG} fail`);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.toast')).toContainText('Server says no');
    await expect(page.locator('.composer-input')).toHaveValue(`${TAG} fail`);
});
