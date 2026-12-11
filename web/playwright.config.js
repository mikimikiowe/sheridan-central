// Parity tests: the same specs run against the OLD app (public/, port 3000) and the NEW React app.
//   npx playwright test                         -> old app, started here against the DEV database
//   BASE_URL=http://localhost:5173 npx playwright test   -> React app (start it yourself: npm run dev:web)
//   BASE_URL=https://<preview>.vercel.app ...   -> a deployed preview (WARNING: uses that deployment's database)
//   npx playwright test --update-snapshots      -> retake the screenshot baselines (old app only)
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const startOldApp = baseURL === 'http://localhost:3000';

export default defineConfig({
    testDir: './tests/e2e',
    // Screenshot baselines live next to the specs, not in per-spec folders
    snapshotPathTemplate: '{testDir}/../baseline/{arg}{ext}',
    fullyParallel: false,
    workers: 1, // the specs share one demo database
    retries: 0,
    reporter: [['list']],
    use: { baseURL, trace: 'retain-on-failure', ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
    // Writing tests (save, comments) must never touch the real database, so the local server is
    // always started here against the _dev database and an already-running server is never reused.
    webServer: startOldApp ? {
        command: 'node --env-file=../.env ../server.js',
        cwd: '.',
        url: 'http://localhost:3000/api/events',
        reuseExistingServer: false,
        env: { MONGODB_DB: 'sheridan_events_dev', PORT: '3000' },
        timeout: 30_000,
    } : undefined,
});
