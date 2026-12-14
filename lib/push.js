// Push notifications for new events.
//
//   1. The collector commits fresh data/events.json. Its GitHub Action then calls  POST /api/jobs/notify-new-events.
//   2. notifyNewEvents() compares the current event ids with the ones in `seen_events`. Anything not seen before is "new".
//      The very first run only fills `seen_events` (so nobody is flooded with the whole current calendar).
//   3. For each new event it works out who should hear about it:
//        - students subscribed to the event's source (clubs, theatre, ...)          -> reason "subscribed"
//        - students who attended a group that runs it (a saved event of that group that has finished) -> reason "attended_group"
//      One notification per student per event (a unique index makes that a hard rule, not a hope).
//   4. Each notification is stored in `notifications` (the bell panel reads them) and, if the student has turned on push
//      on a device, sent as a Web Push message (the service worker shows it, a tap opens the event).
//
// Safety: a push is only SENT to demo students (no auth0_sub) unless PUSH_ALLOW_REAL=1. Real accounts still get the
// stored notification in the bell. Turn PUSH_ALLOW_REAL on only after Miki has agreed to the first real fan-out.
import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import * as webpush from 'web-push';
import { getDb } from './db.js';
import { requireUser } from './auth.js';

// ---------- configuration ----------

export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const realPushAllowed = () => process.env.PUSH_ALLOW_REAL === '1';
// Push services see this value. It must be a URL or mailto: that identifies the app, so use the app address, never a personal email.
const vapidSubject = () => process.env.VAPID_SUBJECT || 'https://sheridan-central.vercel.app';

// One function sends to one subscription. Tests swap it for a fake (setPushSender), production uses web-push.
let sender = async (subscription, payload) => {
    webpush.setVapidDetails(vapidSubject(), process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    return webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
};
export const setPushSender = (fn) => { sender = fn; };

// ---------- indexes (created once, on first use) ----------

let indexesReady = null;
function ensureIndexes(db) {
    indexesReady ??= Promise.all([
        db.collection('push_subscriptions').createIndex({ endpoint: 1 }, { unique: true }),
        db.collection('push_subscriptions').createIndex({ user_id: 1 }),
        db.collection('seen_events').createIndex({ event_id: 1 }, { unique: true }),
        db.collection('notifications').createIndex({ user_id: 1, event_id: 1 }, { unique: true }), // one per student per event
        db.collection('notifications').createIndex({ user_id: 1, created_at: -1 }),
    ]).catch((e) => { indexesReady = null; throw e; });
    return indexesReady;
}
// The test database is dropped between runs, so tests can reset this
export const resetIndexCache = () => { indexesReady = null; };

// ---------- who is allowed to receive a push ----------

const canSendPushTo = (user) => user && user.notifications_enabled !== false && (!user.auth0_sub || realPushAllowed());

// ---------- sending ----------

// Sends one message to every device a student has turned push on for. Dead devices (404 / 410) are forgotten.
// Returns how many devices accepted it.
export async function sendToUser(db, user, payload) {
    if (!canSendPushTo(user)) return 0;
    const subs = await db.collection('push_subscriptions').find({ user_id: user.user_id }).toArray();
    let delivered = 0;
    for (const sub of subs) {
        try {
            await sender({ endpoint: sub.endpoint, keys: sub.keys }, payload);
            delivered += 1;
        } catch (err) {
            if (err?.statusCode === 404 || err?.statusCode === 410) {
                await db.collection('push_subscriptions').deleteOne({ _id: sub._id }); // the person removed the app or turned it off in the browser
            } else {
                console.warn(`Push to one device failed (${err?.statusCode || err?.message})`);
            }
        }
    }
    return delivered;
}

// What the push contains: a short line and a link. No emails, no comment text.
const eventUrl = (id) => `/#/event/${encodeURIComponent(id)}`;
function describe(event, reason, group) {
    const from = group || event.source_name;
    return reason === 'attended_group'
        ? { title: `${from} posted a new event`, body: `${event.title}. You went to one of their events.` }
        : { title: `New from ${from}`, body: event.title };
}

// ---------- finding the new events and who to tell ----------

// For the "attended" rule: group name -> students who saved (and so, we assume, went to) a finished event of that group.
async function attendedGroups(db, isPast) {
    const saves = await db.collection('saves').find({ removed: { $ne: true }, snapshot: { $exists: true } }).toArray();
    const byGroup = new Map();
    for (const s of saves) {
        if (!s.snapshot || !isPast(s.snapshot)) continue;
        for (const org of s.snapshot.organizations || []) {
            if (!byGroup.has(org)) byGroup.set(org, new Set());
            byGroup.get(org).add(s.user_id);
        }
    }
    return byGroup;
}

// events: the current (upcoming) events. Returns a summary and never throws for one bad recipient.
export async function notifyNewEvents({ events, isPast }) {
    const db = await getDb();
    await ensureIndexes(db);

    // "New" = not in seen_events yet. The upsert is atomic, so two runs at once never both count the same event as new.
    const firstRun = (await db.collection('seen_events').estimatedDocumentCount()) === 0;
    const fresh = [];
    for (const e of events) {
        const r = await db.collection('seen_events').updateOne({ event_id: e.id },
            { $setOnInsert: { event_id: e.id, first_seen_at: new Date() } }, { upsert: true });
        if (r.upsertedCount === 1) fresh.push(e);
    }
    if (firstRun) return { first_run: true, new_events: 0, notifications: 0, pushes: 0, skipped: fresh.length };
    if (fresh.length === 0) return { first_run: false, new_events: 0, notifications: 0, pushes: 0 };

    const groups = await attendedGroups(db, isPast);
    const subscriptions = await db.collection('subscriptions').find({ source: { $in: [...new Set(fresh.map(e => e.source))] } }).toArray();
    const usersById = new Map((await db.collection('users').find({}).toArray()).map(u => [u.user_id, u]));

    const created = new Map(); // user_id -> [{ event, text }] for the push step
    for (const event of fresh) {
        const recipients = new Map(); // user_id -> { reason, group }
        for (const s of subscriptions) if (s.source === event.source) recipients.set(s.user_id, { reason: 'subscribed' });
        for (const org of event.organizations || []) {
            for (const userId of groups.get(org) || []) recipients.set(userId, { reason: 'attended_group', group: org }); // the more specific reason wins
        }
        for (const [userId, { reason, group }] of recipients) {
            const user = usersById.get(userId);
            if (!user || user.notifications_enabled === false) continue;
            const text = describe(event, reason, group);
            const r = await db.collection('notifications').updateOne({ user_id: userId, event_id: event.id }, {
                $setOnInsert: {
                    user_id: userId, event_id: event.id, event_title: event.title, reason,
                    group: group || event.source_name, text: `${text.title}: ${text.body}`, url: eventUrl(event.id), created_at: new Date(), read_at: null,
                },
            }, { upsert: true });
            if (r.upsertedCount === 1) {
                if (!created.has(userId)) created.set(userId, []);
                created.get(userId).push({ event, text });
            }
        }
    }

    // Push. A student who gets many at once (a big scrape) gets one summary instead of a burst.
    let pushes = 0, notifications = 0;
    for (const [userId, list] of created) {
        notifications += list.length;
        const user = usersById.get(userId);
        if (list.length <= 3) {
            for (const { event, text } of list) pushes += await sendToUser(db, user, { ...text, url: eventUrl(event.id), tag: `event-${event.id}` });
        } else {
            pushes += await sendToUser(db, user, { title: 'New events from groups you follow', body: `${list.length} new events`, url: '/#/events', tag: 'new-events' });
        }
    }
    return { first_run: false, new_events: fresh.length, notifications, pushes };
}

// ---------- routes ----------

function sameSecret(given, expected) {
    const a = Buffer.from(String(given || '')), b = Buffer.from(String(expected || ''));
    return a.length === b.length && timingSafeEqual(a, b);
}

// loadData() returns { last_updated, events } for the whole file; upcoming() only the events that have not finished
export function pushRouter({ loadData, upcoming, isPast }) {
    const router = Router();

    // The browser needs the public half of the key to subscribe. Public by design.
    router.get('/push/public-key', (req, res) => {
        res.json({ publicKey: pushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
    });

    // Turn push on for this device
    router.post('/me/push-subscriptions', requireUser, async (req, res) => {
        const { endpoint, keys } = req.body || {};
        if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || endpoint.length > 1000
            || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
            return res.status(400).json({ error: 'That is not a valid push subscription.' });
        }
        const db = await getDb();
        await ensureIndexes(db);
        // Upsert by endpoint: if this device was used by someone else before, it now belongs to the person signed in
        await db.collection('push_subscriptions').updateOne({ endpoint },
            { $set: { user_id: req.me.user_id, keys: { p256dh: keys.p256dh, auth: keys.auth }, updated_at: new Date() }, $setOnInsert: { created_at: new Date() } },
            { upsert: true });
        res.status(204).end();
    });

    // Turn push off for this device
    router.delete('/me/push-subscriptions', requireUser, async (req, res) => {
        const endpoint = req.body?.endpoint;
        if (typeof endpoint !== 'string') return res.status(400).json({ error: 'Say which device (endpoint).' });
        const db = await getDb();
        await db.collection('push_subscriptions').deleteOne({ endpoint, user_id: req.me.user_id }); // only your own devices
        res.status(204).end();
    });

    // "Send test notification": a push to the signed-in person's own devices (for the demo and for checking it works)
    router.post('/me/push-test', requireUser, async (req, res) => {
        if (!pushConfigured()) return res.status(503).json({ error: 'Push is not set up on the server yet.' });
        if (!canSendPushTo(req.me)) return res.status(403).json({ error: 'Push is only switched on for demo accounts right now.' });
        const db = await getDb();
        const sent = await sendToUser(db, req.me, { title: 'Sheridan Central', body: 'Test notification. Push is working on this device.', url: '/#/events', tag: 'test' });
        res.json({ sent });
    });

    // Called by the collector's GitHub Action after it commits new data. Protected by a shared secret.
    // ?expect=<last_updated of the new file>: the deploy that contains the new data may still be building, so if this
    // server still has older data we answer 409 and the Action tries again a little later.
    router.post('/jobs/notify-new-events', async (req, res) => {
        if (!process.env.CRON_SECRET) return res.status(503).json({ error: 'CRON_SECRET is not set, so this job is switched off.' });
        if (!sameSecret(req.get('X-Cron-Secret'), process.env.CRON_SECRET)) return res.status(401).json({ error: 'Wrong or missing secret.' });
        const data = loadData();
        const expect = req.query.expect;
        if (expect && String(data.last_updated) !== String(expect)) return res.status(409).json({ error: 'This server has older event data. Try again soon.', have: data.last_updated });
        try {
            res.json(await notifyNewEvents({ events: upcoming(), isPast }));
        } catch (err) {
            console.error('notify-new-events failed:', err.message);
            res.status(500).json({ error: 'Could not check for new events.' });
        }
    });

    return router;
}
