// Deployed previews sit behind Vercel Authentication. When BASE_URL is a Vercel address, ask Vercel for a
// bypass cookie once (using VERCEL_BYPASS from the repo's .env) and let every test reuse it.
// Only the cookie is sent, never a custom header, so Google Fonts and other cross-origin calls are unaffected.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const STATE_FILE = 'test-results/vercel-state.json';

export default async function globalSetup() {
    const base = process.env.BASE_URL;
    if (!base || !/\.vercel\.app/.test(base)) return;
    const secret = process.env.VERCEL_BYPASS;
    if (!secret) throw new Error('BASE_URL is a Vercel preview: put VERCEL_BYPASS=<secret> in .env');
    const res = await fetch(base + '/', {
        redirect: 'manual',
        headers: { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'samesitenone' },
    });
    const cookies = res.headers.getSetCookie().map((c) => {
        const [pair, ...attrs] = c.split(';').map((s) => s.trim());
        const i = pair.indexOf('=');
        return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: new URL(base).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'None', expires: -1 };
    });
    if (!cookies.length) throw new Error(`Vercel did not give a bypass cookie (status ${res.status}). Check VERCEL_BYPASS.`);
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    writeFileSync(STATE_FILE, JSON.stringify({ cookies, origins: [] }));
}
