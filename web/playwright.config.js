// Parity tests: the same specs run against the OLD app (public/, port 3000) and the NEW React app.
//   npx playwright test                         -> old app, started here against the DEV database
//   BASE_URL=http://localhost:5173 npx playwright test   -> React app (dev server, started here with a test API)
//   BASE_URL=http://localhost:4173 npx playwright test   -> React app, production build (needed for offline.spec.js)
//   BASE_URL=https://<preview>.vercel.app ...   -> a deployed preview (WARNING: uses that deployment's database)
//   BASE_URL=http://localhost:5174 npx playwright test -> real-sign-in screens against a FAKE Auth0 tenant (signed-out browsing, locked screens, login redirect)
//   REAL_AUTH0=1 BASE_URL=http://localhost:5173 npx playwright test auth0-login -> real login (needs web/.env and AUTH0_TEST_* in .env)
//   npx playwright test --update-snapshots      -> retake the screenshot baselines (old app only)
import { defineConfig, devices } from '@playwright/test';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch {} // VERCEL_BYPASS for deployed previews


const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const isVercel = /\.vercel\.app/.test(baseURL);
const isOld = baseURL === 'http://localhost:3000';
const isDev = baseURL === 'http://localhost:5173';
const isPreview = baseURL === 'http://localhost:4173';
const isAuthFake = baseURL === 'http://localhost:5174';

// Writing tests (save, comments) must never touch the real database, so every local server is started here
// against the _dev database, and an already-running server is never reused.
const devDb = { MONGODB_DB: 'sheridan_events_dev' };
const testApi = (port) => ({
    command: 'node --env-file=../.env ../server.js',
    url: `http://localhost:${port}/api/events`,
    reuseExistingServer: false,
    env: { ...devDb, PORT: String(port), DEMO_AUTH: '1' }, // tests pick users with X-User-Id
    timeout: 30_000,
});
// The React app talks to a test API on :3001 (the old app serves its own API on :3000)
// Real Auth0 values in web/.env must not leak into the demo-sign-in runs, so blank them unless REAL_AUTH0=1
const noAuth0 = process.env.REAL_AUTH0 === '1' ? {} : { VITE_AUTH0_DOMAIN: '', VITE_AUTH0_CLIENT_ID: '', VITE_AUTH0_AUDIENCE: '' };
const fakeAuth0 = { VITE_AUTH0_DOMAIN: 'fake-tenant.auth0.com', VITE_AUTH0_CLIENT_ID: 'fake-client-id', VITE_AUTH0_AUDIENCE: 'https://api.sheridancentral' };
const servers = isAuthFake ? [testApi(3001), { command: 'npx vite --port 5174 --strictPort', url: baseURL, reuseExistingServer: false, env: { API_URL: 'http://localhost:3001', ...fakeAuth0 }, timeout: 30_000 }]
    : isOld ? [testApi(3000)]
    : isDev ? [testApi(3001), { command: 'npx vite', url: baseURL, reuseExistingServer: false, env: { API_URL: 'http://localhost:3001', ...noAuth0 }, timeout: 30_000 }]
    : isPreview ? [testApi(3001), { command: 'npx vite build && npx vite preview', url: baseURL, reuseExistingServer: false, env: { API_URL: 'http://localhost:3001', ...noAuth0 }, timeout: 60_000 }]
    : [];

export default defineConfig({
    testDir: './tests/e2e',
    // The fake-tenant run only has the real-sign-in screens (no demo picker); every other run skips that spec
    testMatch: isAuthFake ? /auth-browse\.spec\.js/ : undefined,
    testIgnore: isAuthFake ? undefined : /auth-browse\.spec\.js/,
    // Screenshot baselines live next to the specs, not in per-spec folders
    snapshotPathTemplate: '{testDir}/../baseline/{arg}{ext}',
    globalSetup: isVercel ? './tests/vercel-bypass.setup.js' : undefined,
    fullyParallel: false,
    workers: 1, // the specs share one demo database
    retries: 0,
    reporter: [['list']],
    use: { baseURL, ...(isVercel ? { storageState: 'test-results/vercel-state.json' } : {}), trace: 'retain-on-failure', ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    expect: { toHaveScreenshot: { maxDiffPixelRatio: Number(process.env.PIXEL_RATIO ?? 0.02), animations: 'disabled' } },
    webServer: servers.length ? servers : undefined,
});
