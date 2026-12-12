import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// The Express API keeps running on :3000 (npm run dev at the repo root); Vite proxies /api to it.
// API_URL lets the Playwright run point Vite at a test API instead (see playwright.config.js).
const api = process.env.API_URL || 'http://localhost:3000';

export default defineConfig({
    plugins: [
        react(),
        // injectManifest keeps our own caching rules (src/sw.js) and fills in Vite's hashed file list.
        // The manifest is public/manifest.webmanifest, copied unchanged, so the plugin must not write another.
        VitePWA({
            strategies: 'injectManifest', srcDir: 'src', filename: 'sw.js',
            manifest: false, injectRegister: false,
            injectManifest: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'] },
        }),
    ],
    server: { port: 5173, proxy: { '/api': api } },
    preview: { port: 4173, proxy: { '/api': api } },
    test: { environment: 'jsdom', setupFiles: ['./tests/setup.js'], include: ['tests/**/*.test.{js,jsx}'], exclude: ['tests/e2e/**'], globals: true },
});
