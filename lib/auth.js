// Sign-in for the API.
//
//   Real sign-in: the browser sends  Authorization: Bearer <Auth0 access token>.
//   express-oauth2-jwt-bearer (see checkJwt below) checks the signature, issuer, audience and expiry,
//   then we find (or create) our own user for the token's `sub` and put it on req.me.
//
//   Demo sign-in: the browser sends X-User-Id. This is NOT real security, so it only works when
//   DEMO_AUTH=1 and NODE_ENV is not "production" (local work and Playwright tests).
import { randomBytes } from 'node:crypto';
import { auth } from 'express-oauth2-jwt-bearer';
import { getDb } from './db.js';
import { initialsOf } from './authors.js';

// Claims added to the access token by the Auth0 post-login Action (access tokens have no email or name by default)
const NS = 'https://sheridancentral/';
const COLORS = ['#7C3AED', '#D6247A', '#0E9F6E', '#1B8FD9', '#F59E0B', '#0E7FA0'];

export const demoAuthOn = () => process.env.DEMO_AUTH === '1' && process.env.NODE_ENV !== 'production';
export const auth0Configured = () => Boolean(process.env.AUTH0_ISSUER_BASE_URL && process.env.AUTH0_AUDIENCE);

const allowedDomains = () => (process.env.ALLOWED_EMAIL_DOMAINS || 'sheridancollege.ca')
    .split(',').map(d => d.trim().toLowerCase()).filter(Boolean);

// Exact domain match ("@sheridancollege.ca"), never a suffix, so look-alike domains are refused
export function isAllowedEmail(email) {
    if (typeof email !== 'string') return false;
    const parts = email.trim().toLowerCase().split('@');
    return parts.length === 2 && parts[0] !== '' && allowedDomains().includes(parts[1]);
}

// Checks the Bearer token if there is one. No token is fine (public endpoints); a bad token is a 401.
// Built on first use so tests can set the environment first. Does nothing until Auth0 is configured.
let jwtCheck = null;
let jwtCheckKey = '';
export function checkJwt(req, res, next) {
    if (!auth0Configured()) return next();
    const key = `${process.env.AUTH0_ISSUER_BASE_URL}|${process.env.AUTH0_AUDIENCE}`;
    if (!jwtCheck || jwtCheckKey !== key) {
        jwtCheck = auth({ issuerBaseURL: process.env.AUTH0_ISSUER_BASE_URL, audience: process.env.AUTH0_AUDIENCE, authRequired: false });
        jwtCheckKey = key;
    }
    jwtCheck(req, res, next);
}

let indexReady = null;
function ensureIndexes(db) {
    indexReady ??= db.collection('users')
        .createIndex({ auth0_sub: 1 }, { unique: true, sparse: true })
        .catch((e) => { indexReady = null; throw e; });
    return indexReady;
}

// Find the user for an Auth0 `sub`, creating it the first time. findOneAndUpdate + upsert, plus the unique
// index, means two requests arriving together for a new person still create only one user.
async function userForSub(sub, claims) {
    const db = await getDb();
    await ensureIndexes(db);
    const users = db.collection('users');
    // Auth0 fills `name` with the email address for password accounts: never keep that as a display name
    const given = String(claims.name || '').trim();
    const name = (given.includes('@') ? '' : given).slice(0, 40) || 'New student';
    const fresh = {
        user_id: 'u_' + randomBytes(6).toString('hex'),
        auth0_sub: sub,
        name, initials: initialsOf(name),
        role: 'student',
        program: '', year: '', campus: null,
        avatar_color: COLORS[Math.floor(Math.random() * COLORS.length)],
        show_name_on_comments: true,
        created_at: new Date(),
    };
    try {
        return await users.findOneAndUpdate({ auth0_sub: sub }, { $setOnInsert: fresh }, { upsert: true, returnDocument: 'after' });
    } catch (e) {
        if (e?.code === 11000) return users.findOne({ auth0_sub: sub }); // lost the race: the other request created it
        throw e;
    }
}

// Works out who is calling. Returns { user, email } or { error: { status, message } } or {} (nobody).
async function resolve(req) {
    if (req._who) return req._who;
    req._who = (async () => {
        const payload = req.auth?.payload;
        if (payload?.sub) {
            const email = payload[NS + 'email'];
            if (!isAllowedEmail(email) || payload[NS + 'email_verified'] !== true) {
                return { error: { status: 403, message: 'Sheridan Central is for Sheridan email accounts. Please sign in with your verified @sheridancollege.ca email.' } };
            }
            return { user: await userForSub(payload.sub, { name: payload[NS + 'name'] }), email };
        }
        const demoId = req.get('X-User-Id');
        if (demoId && demoAuthOn()) {
            const db = await getDb();
            return { user: await db.collection('users').findOne({ user_id: demoId }) };
        }
        return {};
    })();
    return req._who;
}

// The signed-in user, or null. Never throws for "not allowed": public endpoints just treat that as signed out.
export async function currentUser(req) {
    const who = await resolve(req);
    return who.user || null;
}

export async function requireUser(req, res, next) {
    try {
        const who = await resolve(req);
        if (who.error) return res.status(who.error.status).json({ error: who.error.message });
        if (!who.user) return res.status(401).json({ error: 'Please sign in first.' });
        req.me = who.user;
        req.authEmail = who.email || null;
        next();
    } catch (e) {
        next(e);
    }
}

// For future moderation routes: router.delete('/x', requireUser, requireRole('admin'), ...)
export const requireRole = (...roles) => (req, res, next) =>
    roles.includes(req.me?.role) ? next() : res.status(403).json({ error: 'You do not have permission to do that.' });
