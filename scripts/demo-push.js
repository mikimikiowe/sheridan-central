// Demo helper for push notifications (see docs/push-notifications.md). It only works on a throwaway/demo database.
//
//   MONGODB_DB=sheridan_events_demo node --env-file=.env scripts/demo-push.js setup [--user u_srivera | --real]
//       Gets a demo student ready: follows Theatre Sheridan, and "attended" one club (a saved event of that club that has finished).
//       Also records every current event as already seen, so nothing counts as new yet.
//   MONGODB_DB=sheridan_events_demo node --env-file=.env scripts/demo-push.js new-event --kind attended|subscribed
//       Makes ONE current event look new (forgets it in seen_events) and runs the real job against the local server.
//       The demo student then gets the stored notification and, if push is turned on in the browser, a real push.
//
// Needs the server running locally (npm run dev) with the same MONGODB_DB, DEMO_AUTH=1, CRON_SECRET and VAPID keys in .env.
import { readFileSync } from 'node:fs';
import { getDb, closeDb } from '../lib/db.js';

const dbName = process.env.MONGODB_DB || '';
if (!/demo|dev|test/i.test(dbName)) {
    console.error(`Refusing to run on "${dbName || '(no MONGODB_DB set)'}": use a demo database, e.g. MONGODB_DB=sheridan_events_demo.`);
    process.exit(1);
}

const [command, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : fallback; };
let userId = flag('user', 'u_srivera');

const data = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf-8'));
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());
const upcoming = data.events.filter(e => (e.end_date || e.start_date) >= today); // the job only looks at events that have not finished
const clubEvents = upcoming.filter(e => e.source === 'clubs' && e.organizations?.length);
const theatreEvents = upcoming.filter(e => e.source === 'theatre');
const db = await getDb();
// --real: use the most recently created REAL (Auth0) account in this database, i.e. whoever signed in last
if (rest.includes('--real')) {
    const latest = await db.collection('users').find({ auth0_sub: { $exists: true } }).sort({ created_at: -1 }).limit(1).next();
    if (!latest) { console.error('No real (Auth0) account in this database yet. Sign in once in the app first.'); process.exit(1); }
    userId = latest.user_id;
}

if (command === 'setup') {
    const user = await db.collection('users').findOne({ user_id: userId });
    if (!user) { console.error(`No user ${userId} in "${db.databaseName}". Seed the demo database first (ALLOW_SEED=1 MONGODB_DB=${db.databaseName} npm run seed).`); process.exit(1); }
    const group = clubEvents[0].organizations[0];
    const upcomingOfGroup = clubEvents.filter(e => e.organizations.includes(group));
    // an earlier event of that group, already finished (a copy of a real one with dates in the past)
    const past = { ...upcomingOfGroup[0], id: `demo-past-${upcomingOfGroup[0].id}`, title: `${group}: earlier meetup`,
        start_date: '2026-09-15', end_date: '2026-09-15', occurrences: [{ date: '2026-09-15' }] };
    await db.collection('saves').updateOne({ user_id: userId, event_id: past.id },
        { $setOnInsert: { created_at: new Date() }, $set: { removed: false, snapshot: past } }, { upsert: true });
    await db.collection('subscriptions').updateOne({ user_id: userId, source: 'theatre' }, { $set: { source: 'theatre' } }, { upsert: true });
    await db.collection('subscriptions').deleteOne({ user_id: userId, source: 'clubs' }); // so a club notification can only come from "attended"
    await db.collection('users').updateOne({ user_id: userId }, { $set: { notifications_enabled: true } });
    for (const e of data.events) {
        await db.collection('seen_events').updateOne({ event_id: e.id }, { $setOnInsert: { event_id: e.id, first_seen_at: new Date() } }, { upsert: true });
    }
    await db.collection('notifications').deleteMany({ user_id: userId });
    if (rest.includes('--reset-devices')) await db.collection('push_subscriptions').deleteMany({ user_id: userId }); // forget old test devices; turn push on again after this
    console.log(`Ready: ${user.name} follows Theatre Sheridan and attended "${group}". ${data.events.length} events recorded as seen in "${db.databaseName}".`);
} else if (command === 'new-event') {
    const kind = flag('kind', 'attended');
    const saved = await db.collection('saves').findOne({ user_id: userId, event_id: /^demo-past-/ });
    if (!saved) { console.error('Run "setup" first.'); process.exit(1); }
    const group = saved.snapshot.organizations[0];
    const pool = kind === 'subscribed' ? theatreEvents : clubEvents.filter(e => e.organizations.includes(group));
    // pick one that has not been made "new" already in this demo
    const seen = new Set((await db.collection('seen_events').find({}).toArray()).map(s => s.event_id));
    const target = pool.find(e => seen.has(e.id));
    if (!target) { console.error('No more events of that kind to replay. Run "setup" again to reset.'); process.exit(1); }
    await db.collection('seen_events').deleteOne({ event_id: target.id });
    await db.collection('notifications').deleteMany({ user_id: userId, event_id: target.id });
    const url = `http://localhost:${process.env.PORT || 3000}/api/jobs/notify-new-events`;
    const res = await fetch(url, { method: 'POST', headers: { 'X-Cron-Secret': process.env.CRON_SECRET || '' } });
    console.log(`Made "${target.title}" look new (${kind}). Job answered ${res.status}:`, await res.text());
} else {
    console.error('Usage: demo-push.js setup | new-event --kind attended|subscribed   [--user u_srivera]');
    process.exit(1);
}
await closeDb();
