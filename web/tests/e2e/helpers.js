import { expect } from '@playwright/test';

export const USER = 'u_srivera';
const headers = { 'X-User-Id': USER };

// Open the app already signed in as the demo student (same localStorage key as the app)
export async function signedIn(page, user = USER) {
    await page.addInitScript((id) => {
        if (!sessionStorage.getItem('__init')) { // only on the first load, so a reload keeps the test's own changes
            localStorage.setItem('userId', JSON.stringify(id));
            sessionStorage.setItem('__init', '1');
        }
    }, user);
}

// Start every test from the same place: nothing saved, nothing registered
export async function resetUser(request) {
    const saves = await (await request.get('/api/me/saves', { headers })).json();
    for (const e of saves.events) await request.delete(`/api/me/saves/${encodeURIComponent(e.id)}`, { headers });
}

export async function upcomingEvents(request) {
    const { events } = await (await request.get('/api/events', { headers })).json();
    return events;
}

// An event with no comments, and one with comments, so specs don't depend on exact titles
export async function pickEvents(request) {
    const events = (await upcomingEvents(request)).filter(e => !e.isPast);
    return {
        quiet: events.find(e => !e.commentCount),
        busy: events.find(e => e.commentCount > 0),
        first: events[0],
        all: events,
    };
}

export const card = (page, title) => page.locator('article.card', { has: page.getByRole('heading', { name: title, exact: true }) });

export async function gotoEvents(page) {
    await page.goto('/#/events');
    await expect(page.locator('.count-line')).toContainText(/Showing \d+ event/);
}

// What is under the middle of an element? (used to catch invisible buttons covering others)
export function topElementAt(page, locator) {
    return locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit?.closest('button, a')?.className || hit?.className || '';
    });
}
