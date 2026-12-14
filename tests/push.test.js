// Push notification tests (node:test + supertest). Run with: npm test
// They use a throwaway database (sheridan_events_push_test), their own small events file and a FAKE push sender:
// no real push service, no real students, nothing leaves the machine.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';

process.env.MONGODB_DB = 'sheridan_events_push_test';
process.env.DEMO_AUTH = '1';
process.env.NODE_ENV = 'test';
process.env.VERCEL = '1'; // importing the app must not start a server on :3000
process.env.CRON_SECRET = 'test-secret';
process.env.VAPID_PUBLIC_KEY = 'public-test-key';
process.env.VAPID_PRIVATE_KEY = 'private-test-key';
delete process.env.PUSH_ALLOW_REAL;
delete process.env.AUTH0_ISSUER_BASE_URL;
delete process.env.AUTH0_AUDIENCE;

const dir = mkdtempSync(join(tmpdir(), 'push-test-'));
process.env.DATA_FILE = join(dir, 'events.json');

const future = '2099-01-10';
const mk = (id, source, extra = {}) => ({
    id, source, source_name: { clubs: 'Sheridan Clubs', theatre: 'Theatre Sheridan' }[source], title: `Event ${id}`,
    start_date: future, end_date: future, occurrences: [{ date: future }], time: '6:00 PM', ...extra,
});
let version = 0;
function writeEvents(events) {
    writeFileSync(process.env.DATA_FILE, JSON.stringify({ last_updated: `v${++version}`, sources: {}, events }));
    const t = new Date(Date.now() + version * 2000); // a new modification time every time, so the app reloads the file
    utimesSync(process.env.DATA_FILE, t, t);
}

const RACE = { organizations: ['Robotics Club (HMC)'] };
const base = [mk('c-old', 'clubs', RACE), mk('t-old', 'theatre')];

let app, db, push, closeDb;
const sent = [];
before(async () => {
    writeEvents(base);
    app = (await import('../api/index.js')).default;
    const dbmod = await import('../lib/db.js');
    closeDb = dbmod.closeDb;
    db = await dbmod.getDb();
    push = await import('../lib/push.js');
    push.setPushSender(async (sub, payload) => {
        if (sub.endpoint.includes('gone')) { const e = new Error('gone'); e.statusCode = 410; throw e; }
        sent.push({ endpoint: sub.endpoint, payload });
    });
});
beforeEach(async () => {
    for (const c of ['users', 'subscriptions', 'saves', 'notifications', 'push_subscriptions', 'seen_events']) await db.collection(c).deleteMany({});
    push.resetIndexCache();
    sent.length = 0;
    writeEvents(base);
    await db.collection('users').insertMany([
        { user_id: 'u_sub', name: 'Sub Scriber', initials: 'SS', role: 'student', avatar_color: '#000' },
        { user_id: 'u_went', name: 'Went There', initials: 'WT', role: 'student', avatar_color: '#000' },
        { user_id: 'u_none', name: 'Not Interested', initials: 'NI', role: 'student', avatar_color: '#000' },
        { user_id: 'u_real', name: 'Real Person', initials: 'RP', role: 'student', avatar_color: '#000', auth0_sub: 'auth0|real' },
    ]);
});
after(async () => { await db.dropDatabase(); await closeDb(); });

const as = (id) => ({ 'X-User-Id': id });
const sub = (name) => ({ endpoint: `https://push.example/${name}`, keys: { p256dh: 'p', auth: 'a' } });
const runJob = (query = '') => request(app).post(`/api/jobs/notify-new-events${query}`).set('X-Cron-Secret', 'test-secret');
const turnOnPush = (id, name = id) => request(app).post('/api/me/push-subscriptions').set(as(id)).send(sub(name));

test('the job needs the secret', async () => {
    assert.equal((await request(app).post('/api/jobs/notify-new-events')).status, 401);
    assert.equal((await request(app).post('/api/jobs/notify-new-events').set('X-Cron-Secret', 'nope')).status, 401);
    assert.equal((await runJob()).status, 200);
});

test('the job is switched off when CRON_SECRET is not set', async () => {
    delete process.env.CRON_SECRET;
    try { assert.equal((await request(app).post('/api/jobs/notify-new-events').set('X-Cron-Secret', 'x')).status, 503); }
    finally { process.env.CRON_SECRET = 'test-secret'; }
});

test('the first run only records what exists: nobody is flooded', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub');
    const r = await runJob();
    assert.equal(r.body.first_run, true);
    assert.equal(r.body.notifications, 0);
    assert.equal(sent.length, 0);
    assert.equal(await db.collection('notifications').countDocuments(), 0);
});

test('a new event from a followed source reaches the subscriber only', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub'); await turnOnPush('u_none');
    await runJob();                                              // first run
    writeEvents([...base, mk('c-new', 'clubs', RACE)]);
    const r = await runJob();
    assert.equal(r.body.new_events, 1);
    assert.equal(r.body.pushes, 1);
    assert.equal(sent.length, 1);
    assert.match(sent[0].endpoint, /u_sub/);
    assert.deepEqual(Object.keys(sent[0].payload).sort(), ['body', 'tag', 'title', 'url']); // short text and a link, nothing else
    assert.equal(sent[0].payload.url, '/#/event/c-new');
    assert.equal((await db.collection('notifications').findOne({ user_id: 'u_sub' })).reason, 'subscribed');
    assert.equal(await db.collection('notifications').countDocuments({ user_id: 'u_none' }), 0);
});

test('a student who attended a group hears about its next event even without following the source', async () => {
    // saved an earlier, now finished, event of the group
    await db.collection('saves').insertOne({ user_id: 'u_went', event_id: 'c-past', removed: false,
        snapshot: mk('c-past', 'clubs', { ...RACE, start_date: '2020-01-01', end_date: '2020-01-01' }) });
    await turnOnPush('u_went');
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs', RACE)]);
    const r = await runJob();
    assert.equal(r.body.pushes, 1);
    assert.equal((await db.collection('notifications').findOne({ user_id: 'u_went' })).reason, 'attended_group');
    assert.match(sent[0].payload.title, /Robotics Club \(HMC\)/);
});

test('a save for an event that has not happened yet does not count as attending', async () => {
    await db.collection('saves').insertOne({ user_id: 'u_went', event_id: 'c-old', removed: false, snapshot: mk('c-old', 'clubs', RACE) });
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs', RACE)]);
    assert.equal((await runJob()).body.notifications, 0);
});

test('someone who both follows and attended gets exactly one notification and one push', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_went'));
    await db.collection('saves').insertOne({ user_id: 'u_went', event_id: 'c-past', removed: false,
        snapshot: mk('c-past', 'clubs', { ...RACE, start_date: '2020-01-01', end_date: '2020-01-01' }) });
    await turnOnPush('u_went');
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs', RACE)]);
    await runJob();
    assert.equal(sent.length, 1);
    assert.equal(await db.collection('notifications').countDocuments({ user_id: 'u_went' }), 1);
});

test('running the job again does not notify twice', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub');
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    await runJob();
    const again = await runJob();
    assert.equal(again.body.new_events, 0);
    assert.equal(sent.length, 1);
});

test('a student with several devices gets the push on each', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub', 'phone'); await turnOnPush('u_sub', 'laptop');
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    assert.equal((await runJob()).body.pushes, 2);
});

test('many new events at once become one summary push, not a burst', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub');
    await runJob();
    writeEvents([...base, ...['a', 'b', 'c', 'd', 'e'].map(x => mk(`c-${x}`, 'clubs'))]);
    const r = await runJob();
    assert.equal(r.body.notifications, 5); // all five are in the bell
    assert.equal(sent.length, 1);          // but only one push
    assert.match(sent[0].payload.body, /5 new events/);
});

test('real (Auth0) accounts get the bell notification but no push until PUSH_ALLOW_REAL=1', async () => {
    await db.collection('subscriptions').insertOne({ user_id: 'u_real', source: 'clubs' });
    await db.collection('push_subscriptions').insertOne({ user_id: 'u_real', endpoint: 'https://push.example/real', keys: { p256dh: 'p', auth: 'a' } });
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    const r = await runJob();
    assert.equal(r.body.notifications, 1);
    assert.equal(r.body.pushes, 0);
    assert.equal(sent.length, 0);

    process.env.PUSH_ALLOW_REAL = '1';
    try {
        writeEvents([...base, mk('c-new', 'clubs'), mk('c-new2', 'clubs')]);
        assert.equal((await runJob()).body.pushes, 1);
    } finally { delete process.env.PUSH_ALLOW_REAL; }
});

test('a student with notifications turned off hears nothing', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub');
    await request(app).patch('/api/me').set(as('u_sub')).send({ notifications_enabled: false });
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    const r = await runJob();
    assert.equal(r.body.notifications, 0);
    assert.equal(sent.length, 0);
});

test('a device the push service says is gone (410) is forgotten', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await turnOnPush('u_sub', 'gone-device');
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    await runJob();
    assert.equal(await db.collection('push_subscriptions').countDocuments({ user_id: 'u_sub' }), 0);
});

test('?expect waits for the deploy that has the new data', async () => {
    const r = await runJob('?expect=not-this-version');
    assert.equal(r.status, 409);
    assert.equal(await db.collection('seen_events').countDocuments(), 0); // nothing was recorded
});

test('the bell panel lists the new event, and notifications keep working for the other item types', async () => {
    await request(app).put('/api/me/subscriptions/clubs').set(as('u_sub'));
    await runJob();
    writeEvents([...base, mk('c-new', 'clubs')]);
    await runJob();
    const { body } = await request(app).get('/api/me/notifications').set(as('u_sub'));
    const item = body.items.find(i => i.type === 'new_event');
    assert.equal(item.event_id, 'c-new');
    assert.equal(item.unread, true);
    assert.equal(body.unread_count, 1);
    await request(app).post('/api/me/notifications/read').set(as('u_sub'));
    assert.equal((await request(app).get('/api/me/notifications').set(as('u_sub'))).body.unread_count, 0);
});

test('turning push on and off: needs sign-in, validates, only touches your own devices', async () => {
    assert.equal((await request(app).post('/api/me/push-subscriptions').send(sub('x'))).status, 401);
    assert.equal((await request(app).post('/api/me/push-subscriptions').set(as('u_sub')).send({ endpoint: 'http://insecure', keys: {} })).status, 400);
    assert.equal((await turnOnPush('u_sub', 'dev1')).status, 204);
    assert.equal((await turnOnPush('u_sub', 'dev1')).status, 204); // repeating is safe
    assert.equal(await db.collection('push_subscriptions').countDocuments(), 1);
    await request(app).delete('/api/me/push-subscriptions').set(as('u_none')).send({ endpoint: sub('dev1').endpoint }); // someone else
    assert.equal(await db.collection('push_subscriptions').countDocuments(), 1);
    await request(app).delete('/api/me/push-subscriptions').set(as('u_sub')).send({ endpoint: sub('dev1').endpoint });
    assert.equal(await db.collection('push_subscriptions').countDocuments(), 0);
});

test('a shared device moves to whoever signs in last', async () => {
    await turnOnPush('u_sub', 'shared'); await turnOnPush('u_none', 'shared');
    assert.equal((await db.collection('push_subscriptions').findOne({})).user_id, 'u_none');
});

test('"Send test notification" reaches your own devices only', async () => {
    await turnOnPush('u_sub'); await turnOnPush('u_none');
    const r = await request(app).post('/api/me/push-test').set(as('u_sub'));
    assert.equal(r.body.sent, 1);
    assert.match(sent[0].endpoint, /u_sub/);
    assert.equal((await request(app).post('/api/me/push-test').set(as('u_real'))).status, 403); // real accounts: not yet
});

test('the public key is shared, the private key never is', async () => {
    const { body } = await request(app).get('/api/push/public-key');
    assert.equal(body.publicKey, 'public-test-key');
    assert.ok(!JSON.stringify(body).includes('private-test-key'));
});
