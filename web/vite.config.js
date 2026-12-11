import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Express API keeps running on :3000 (npm run dev at the repo root); Vite proxies /api to it.
// The PWA plugin is added in Step 5.
// API_URL lets the Playwright run point Vite at a test API instead (see playwright.config.js).
const api = process.env.API_URL || 'http://localhost:3000';

export default defineConfig({
    plugins: [react()],
    server: { port: 5173, proxy: { '/api': api } },
    preview: { port: 4173, proxy: { '/api': api } },
    test: { environment: 'jsdom', setupFiles: ['./tests/setup.js'], include: ['tests/**/*.test.{js,jsx}'], exclude: ['tests/e2e/**'], globals: true },
});
