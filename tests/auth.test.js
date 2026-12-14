// API sign-in tests (node:test + supertest). Run with: npm test
// They use a throwaway database (sheridan_events_test) and a locally made signing key, never real Auth0.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync, createSign } from 'node:crypto';
import request from 'supertest';

process.env.MONGODB_DB = 'sheridan_events_test';
process.env.AUTH0_AUDIENCE = 'https://api.test';
delete process.env.DEMO_AUTH;
process.env.NODE_ENV = 'test';
process.env.VERCEL = '1'; // importing the app must not start a server on :3000

// A tiny fake Auth0: publishes one public key and signs tokens with the private one
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const issuerServer = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/.well-known/openid-configuration') {
        res.end(JSON.stringify({ issuer: ISSUER, jwks_uri: ISSUER + '.well-known/jwks.json' }));
    } else if (req.url === '/.well-known/jwks.json') res.end(JSON.stringify({ keys: [jwk] }));
    else { res.statusCode = 404; res.end('{}'); }
});
let ISSUER;
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function token(claims = {}, { exp = Math.floor(Date.now() / 1000) + 600, aud = 'https://api.test', iss = ISSUER } = {}) {
    const head = b64({ alg: 'RS256', typ: 'JWT', kid: 'k1' });
    const body = b64({ iss, aud, sub: 'auth0|abc', iat: Math.floor(Date.now() / 1000), exp, ...claims });
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey).toString('base64url');
    return `${head}.${body}.${sig}`;
}
const NS = 'https://sheridancentral/';
const good = (extra = {}) => token({ [NS + 'email']: 'sam@sheridancollege.ca', [NS + 'email_verified']: true, [NS + 'name']: 'Sam Lee', ...extra });

let app, db, closeDb;
before(async () => {
    await new Promise(r => issuerServer.listen(0, '127.0.0.1', r));
    ISSUER = `http://127.0.0.1:${issuerServer.address().port}/`;
    process.env.AUTH0_ISSUER_BASE_URL = ISSUER;
    app = (await import('../api/index.js')).default;
    const dbmod = await import('../lib/db.js');
    closeDb = dbmod.closeDb;
    db = await dbmod.getDb();
});
beforeEach(async () => { await db.collection('users').deleteMany({}); });
after(async () => { await db.dropDatabase(); await closeDb(); issuerServer.close(); });

test('no token: public endpoints work, protected ones are 401', async () => {
    assert.equal((await request(app).get('/api/events')).status, 200);
    assert.equal((await request(app).get('/api/me')).status, 401);
    assert.equal((await request(app).get('/api/me/saves')).status, 401);
});

test('bad, expired and wrong-audience tokens count as signed out: public pages work, protected ones are 401', async () => {
    const cases = { malformed: 'not.a.jwt', expired: token({}, { exp: 1 }), 'wrong audience': token({}, { aud: 'https://other' }) };
    for (const [name, t] of Object.entries(cases)) {
        assert.equal((await request(app).get('/api/events').set('Authorization', `Bearer ${t}`)).status, 200, `${name} on a public endpoint`);
        assert.equal((await request(app).get('/api/me').set('Authorization', `Bearer ${t}`)).status, 401, `${name} on a protected endpoint`);
    }
    assert.equal(await db.collection('users').countDocuments(), 0);
});

test('valid token creates the user once and returns the token email, never the Auth0 sub', async () => {
    const t = good();
    const [a, b] = await Promise.all([ // two first requests at the same moment
        request(app).get('/api/me').set('Authorization', `Bearer ${t}`),
        request(app).get('/api/me').set('Authorization', `Bearer ${t}`),
    ]);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assert.equal(await db.collection('users').countDocuments(), 1);
    assert.equal(a.body.email, 'sam@sheridancollege.ca');
    assert.equal(a.body.name, 'Sam Lee');
    assert.equal(a.body.role, 'student');
    assert.match(a.body.user_id, /^u_[0-9a-f]{12}$/);
    assert.equal(a.body.user_id, b.body.user_id);
    assert.ok(!('auth0_sub' in a.body));
});

test('the public demo list GET /api/users never includes real (Auth0) accounts', async () => {
    await db.collection('users').insertOne({ user_id: 'u_demo1', name: 'Demo Student', initials: 'DS', role: 'student' });
    await request(app).get('/api/me').set('Authorization', `Bearer ${good()}`); // creates a real account (has an auth0_sub)
    const r = await request(app).get('/api/users');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.map(u => u.user_id), ['u_demo1']);
});

test('non-Sheridan, look-alike, unverified or missing email: 403 and no user is created', async () => {
    const bad = [
        good({ [NS + 'email']: 'sam@gmail.com' }),
        good({ [NS + 'email']: 'sam@sheridancollege.ca.evil.com' }),
        good({ [NS + 'email']: 'sam@evilsheridancollege.ca' }),
        good({ [NS + 'email_verified']: false }),
        token({}),
    ];
    for (const t of bad) assert.equal((await request(app).get('/api/me').set('Authorization', `Bearer ${t}`)).status, 403);
    assert.equal(await db.collection('users').countDocuments(), 0);
});

test('X-User-Id is ignored unless DEMO_AUTH=1 (and never in production)', async () => {
    await db.collection('users').insertOne({ user_id: 'u_demo', name: 'Demo', initials: 'D', role: 'student' });
    const ask = () => request(app).get('/api/me').set('X-User-Id', 'u_demo');
    assert.equal((await ask()).status, 401);
    process.env.DEMO_AUTH = '1';
    assert.equal((await ask()).status, 200);
    process.env.NODE_ENV = 'production';
    assert.equal((await ask()).status, 401);
    process.env.NODE_ENV = 'test'; delete process.env.DEMO_AUTH;
});

test('CORS stays open until APP_ORIGIN is set, then only that origin', async () => {
    let r = await request(app).get('/api/events').set('Origin', 'https://elsewhere.test');
    assert.equal(r.headers['access-control-allow-origin'], '*');
    process.env.APP_ORIGIN = 'https://sheridan.example';
    r = await request(app).get('/api/events').set('Origin', 'https://elsewhere.test');
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    r = await request(app).get('/api/events').set('Origin', 'https://sheridan.example');
    assert.equal(r.headers['access-control-allow-origin'], 'https://sheridan.example');
    assert.match(r.headers['access-control-allow-headers'], /Authorization/);
    delete process.env.APP_ORIGIN;
});

test('an email address is never kept as the display name (Auth0 fills name with the email for password accounts)', async () => {
    const t = good({ [NS + 'name']: 'sam@sheridancollege.ca', sub: 'auth0|emailname' });
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${t}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.name, 'New student');
});
