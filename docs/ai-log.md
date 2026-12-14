# AI use log

A running record of what was asked of Claude Code, what it produced, and what the student checked or changed. Kept honest and specific for the process doc.

## Before the handoff
- **Asked:** connect the folder to GitHub; create a mobile-sized `index.html`; copy the backend from the Project 1 repo.
- **Claude produced:** the phone-style app shell, a copy of the backend and `data/events.json`, and a route to serve the page.
- **Student checked:** opened `localhost:3000` and saw the page and the JSON API.

## Milestone 1: restructure without changing behaviour
- **Asked:** follow the handoff file, starting by moving the Express app to `api/index.js`.
- **Claude produced:** moved `backend/` into the handoff layout (`server.js`, `api/index.js`, `public/index.html`, `vercel.json`), pointed the data path at `data/events.json`, served `public/` as static files, and limited Vercel rewrites to `/api/*`.
- **Checked:** `localhost:3000/` returns the page (200) and `/api/events/today` still returns events.
- **Student to check:** reload `http://localhost:3000` and confirm it looks the same.

## Milestone 2: database connection
- **Asked:** connect to a free MongoDB Atlas database and seed demo data.
- **Claude produced:** `lib/db.js` (cached connection), `scripts/seed.js` (5 demo users, 6 demo comments incl. organizer replies, indexes), `.env.example`, and `npm run seed` / `npm run dev` scripts.
- **Student did:** created the Atlas account and cluster, and put the connection string in `.env`.
- **Student to check:** after `npm run seed`, view the `users` and `comments` collections in Atlas.

## Milestone 3: comments API (the graded CRUD)
- **Asked:** build Create / Read / Update / Delete for comments with ownership rules.
- **Claude produced:** `lib/comments.js` (4 routes), `lib/validate.js` (trim, 1-500 chars), CORS + JSON body + error handling in `api/index.js`, and `data/demo-events.json` (3 demo events so the seed comments have events to belong to).
- **Checked:** ran 11 curl requests, including 403 for editing/deleting someone else's comment. Results are in `docs/api-check.md`.
- **Student to check:** re-run the curl examples in `docs/api-check.md` and look at the `comments` collection in Atlas.

## Milestones 4 and 5: app shell, feed and event detail (real data only)
- **Asked:** build the V3 feed and event detail from the real backend data (no placeholder events), and re-scrape so the events are current.
- **Claude produced:**
  - Copied Rita's scraper (`collector/`, `collect.py`) and ran it: 29 upcoming events from 6 sources. Removed its copy-to-`frontend/` step, which this repo doesn't have.
  - Removed the made-up demo events; the seed script now attaches sample comments to real events.
  - Backend: events now include `commentCount`, `commenters`, `isSaved`, and derived `campus` / `time_of_day` (`lib/enrich.js`); save/unsave routes (`lib/saves.js`).
  - Front-end in `public/`: design tokens, router, tab bar, feed with working filter chips, event detail with the Open discussion card, Register and View on source buttons. Everything on screen comes from the API.
- **Checked:** `/api/events` returns counts for the seeded events; rendered both screens in headless Chrome. Not yet checked on a real phone.
- **Student to check:** open http://localhost:3000, filter the feed, open an event, press Save and reload.
- **Known gaps:** the Discussion, Saved, Activity and Profile screens are placeholders until later milestones. Campus is guessed from the venue text, so some events have no campus.

## Milestones 6 and 7: discussion sheet and saved events, plus UI fixes
- **Asked:** make every button work and connect the pages (Back from an event was failing), show saved events on the Saved screen, turn the filters into a drop-down, fit images to their containers, rename the title to "Sheridan Central", then continue with each page.
- **Claude produced:**
  - Back now always returns to the list you came from (Events or Saved) and restores your scroll position.
  - Filters are a drop-down (Campus / Time of day / When) with removable chips for the active ones.
  - Poster images show the whole picture over a blurred copy of itself, so nothing is cropped.
  - Saved screen (from Figma node 75:2112): remove with Undo, "Clear past events", Ended badge, empty state. New backend routes `GET /api/me/saves`, `DELETE /api/me/saves?past=true`, `GET /api/me`, `GET /api/users`.
  - Discussion sheet: read (oldest first, "Show N earlier comments"), create, reply, edit your own, delete your own with a confirmation dialog, toasts, loading / empty / error states.
- **Checked:** a scripted browser test clicked through all of it (30 checks, all passing). The test found a real bug (the filter drop-down closed itself as it opened), which was then fixed. Not yet tried on a real phone.
- **Student to check:** post, edit and delete a comment yourself, and try the drop-down on your phone.
- **Known gaps:** Activity, Profile (and its sub-screens), Notifications and the Share sheet are still to build. The bell shows a "coming soon" message.

## Milestones 8 and 9: Activity, Profile, Notifications, shared header
- **Asked:** fix containers that look wrong, fill in Notifications, Activity and Profile, and keep the top header in the same place on every screen.
- **Claude produced:**
  - Fixed the squashed (oval) close button on the discussion sheet and removed its stray focus ring.
  - One shared sticky header component, so the title is at the same position on Events, Saved, Activity and Profile (measured identical: 72px tall, title 20px from the top) and stays pinned while scrolling.
  - Activity (threads you have commented on, latest comment, "new reply" pill, Event details / Open), a Notifications panel (replies, comments on your threads, reminders for saved events starting soon, Mark all read), Profile, Account settings (editable name / program / year / campus, privacy switch), Subscribed (the 6 real sources with upcoming counts, saved per user) and a demo sign-in picker for Sign out.
  - New backend routes: `/api/me/activity`, `/api/me/notifications`, `PATCH /api/me`, `/api/me/subscriptions`, and a "seen" marker so opening a thread clears its new-reply flag.
- **Checked:** the scripted browser test now has 53 checks, all passing. It found three real bugs that were fixed: the filter drop-down closing itself, Sign out not signing out, and "Mark all read" bringing the dot back.
- **Student to check:** look at each screen on your phone; turn "Show my name on comments" off and see what others see.
- **Known gaps:** Followers / Following are fixed demo numbers; "Password" and "Who can follow me" show a "not available in the demo" message; the Share sheet from Figma is not built (Share uses the phone's own share menu or copies the link).

## Round 3 adjustments
- **Asked:** notification panel should pop (no slide); Back should always go to the previous page; explain the "three dots" button; Clear past events on Saved; on cards with no image put the wording above the graphics; "Show my name on comments" off should make comments Anonymous; add an Organization filter.
- **Claude produced:**
  - Notification panel and its backdrop no longer animate.
  - Back (event page, Settings, Subscribed, closing the discussion) now uses the real browser history, with a fallback if the app has no earlier page.
  - Saved events keep a copy ("snapshot") so a finished event still shows as "Ended" after the scraper drops it. "Clear past events" is always visible, and removing or clearing is reversible, so Undo works even for finished events.
  - Poster titles are drawn above the decorative circles.
  - Anonymous means anonymous everywhere (card avatars, comments, notifications, Activity); the YOU badge still marks your own comment, and the composer says "Posting as Anonymous".
  - Filters now include Organization (the 6 real sources).
- **Checked:** the scripted browser test now has 73 checks, all passing on the final run.
- **Honest notes:** while testing, an earlier broken run of my test script (a) switched the demo user's "Show my name on comments" setting, (b) deleted the seeded organizer reply on the Cozy Scavenger Hunt thread, and (c) the cleanup removed one stray comment ("hhhh") that looked like a manual test comment. I restored (a) and (b) and told the student about (c).

## Round 4: Back after refresh, chat button
- **Asked:** Back still not going back properly; replace the share icon with the chat icon that opens the discussion.
- **Claude produced:** Back now asks the browser (Navigation API, with a fallback) whether an earlier page exists, so it keeps working after a refresh instead of falling back to Events; the browser's own scroll restoration is turned off in favour of ours. The share icon on the event page is replaced by a chat button with the comment count, which opens the discussion directly.
- **Checked:** 79 scripted checks pass, including refreshing an event page and then pressing Back (returns to Events, or to Saved if you came from Saved). The chat-button change first broke event pages (a function used before it was defined); the test caught it and it was fixed before reporting.
- **Honest note:** I could not reproduce the student's original Back problem exactly, so the refresh case is my best explanation, not a confirmed cause.

## Round 5: Back and Chat were secretly pressing Save
- **Asked:** the chat button must only open the discussion, never change Save.
- **Cause (found by measuring what a tap actually hits):** the Save button has an invisible oversized tap area. On the event page the button was positioned so that area stretched across the whole row of top buttons, so tapping Back or Chat really tapped Save. This also explains the earlier "Back toggles Save" report.
- **Fix:** one CSS line so the tap area stays around the Save button itself.
- **Checked:** with the old CSS, Back and Chat both hit "save-toggle"; with the fix each hits itself. New tests cover this and that opening/closing chat leaves Save unchanged on the page and on the server. 83/83 pass.

## Round 6: small polish
- Notification rows now show only the sentence and the time (event title removed from the subtext).
- Event page action bar: "View on {organization}" wrapped onto three lines. Both buttons are now single-line; names longer than 10 characters use "View event page". Tested every organization at 320, 360, 390 and 430px wide, in both the Register and Registered states (no wrapping or clipping). Full suite still passes.

## Deployment prep
- `server.js` now also exports the app so Vercel can use either file as its entry point (local `npm run dev` still works).
- Added `.github/workflows/collect.yml`: re-scrapes all six sources daily (about 6 AM Toronto time) and commits `data/events.json`, which also triggers a Vercel redeploy. It can be run by hand from the Actions tab. YAML checked; the scraper was dry-run locally. The workflow itself has not run on GitHub yet.

## Vercel import trouble
- Vercel's import page detected the scraper (`collector/requirements.txt`) as a second app and offered a multi-service import. Moved that file to `scripts/collector-requirements.txt` and pointed the daily workflow at it, so the repo has no Python manifest for Vercel to find. The scraper and workflow still work (dry run and YAML checked). Whether this clears the import page has not been confirmed yet.

## React migration, Step 0: Playwright parity suite and baseline screenshots
- **Asked:** start Step 0 of `sheridan-central-react-plan.md`: a Playwright suite against the current app, plus baseline screenshots of every screen at 360 and 430 px.
- **Claude produced:**
  - Branch `react-migration`. `@playwright/test` as a dev dependency. Config in `web/playwright.config.js`, specs in `web/tests/e2e/`, baselines in `web/tests/baseline/` (24 images: 12 screens at 2 widths).
  - 65 tests (41 behaviour specs and 24 screenshot comparisons) covering sign in/out, tab bar, `X-User-Id` header, feed filters (open/close, chips, Clear all, survive leaving and returning, scroll restore), event page (Register, one-line buttons, error page), Save (card, event page, rollback on server error, Saved remove with Undo, Clear past events), Back rules (refresh then Back, Back from Saved, direct link fallback, Settings/Subscribed, closing the discussion), the Round 5 tap-area check, discussion create/reply/edit/delete with confirm dialog, Esc and focus trap, failed post, Activity, Notifications, Profile, Settings, Subscribed, and offline open + sign-out cache clearing.
  - The same specs are meant to run against the React app: `BASE_URL=http://localhost:5173 npx playwright test` (use a production build for `offline.spec.js`).
- **Checked:** all pass against the old app on :3000 (one spec is flaky, see below). Baselines were retaken, then the suite passed again against them.
- **Safety:** `.env` points at the `sheridan_events` database, which looks like the live one. The specs create and delete comments and saves, so the test server is always started with `MONGODB_DB=sheridan_events_dev` (seeded with `npm run seed` into that database only; `sheridan_events` was only read, to compare counts). It never reuses an already-running server. **Running with `BASE_URL` set to a Vercel preview uses that deployment's database, which is probably the live one. Do not do that without a `_dev` database for the preview (Step 6).**
- **Difference found in the old code:** signing out calls `setUser(null)`, which starts deleting the `api-*` caches without waiting, and then `location.reload()` runs straight away. About 1 run in 6 the reload cuts the delete off and the cached events, profile and activity of the signed-out student stay on the device. The old app is the spec, so the test retries on the old app only. In React, sign-out must `await` the cache delete before navigating, and `offline.spec.js` must pass every time there.
- **Other notes for later steps:**
  - A missing `userId` in localStorage means the default student `u_srivera`; only an empty string means signed out. React must keep this.
  - Deleting a comment that has replies turns its replies into top-level comments (the old code treats a reply with a missing parent as top-level).
  - There was no earlier browser script in the repo (the 83-check script from the log was never committed), so these specs are new, not a copy.
  - The `feed` and `discussion` baselines depend on `data/events.json` and the seeded comments. They will need retaking (against the old app) when the daily scrape changes the first events. Relative times are masked.
- **Student to check:** whether these specs cover what you care about (this is the Step 0 stop point). Look through `web/tests/baseline/` to see that the screenshots show the screens as you expect.

## React migration, Step 1: scaffold
- **Asked:** Step 1 of the React plan.
- **Claude produced:** `web/` as its own Vite 8 + React 19 project (own `package.json`; react-router 8.5, @tanstack/react-query 5.108; `vite-plugin-pwa` is added in Step 5 when it is first used). Proxy `/api` to `localhost:3000`. Copied unchanged: the CSS (`web/src/styles/`), `format.js` (`web/src/lib/`), the icons and `manifest.webmanifest` (`web/public/`). `index.html` keeps the meta tags and fonts; the CSS is imported from `main.jsx`. Root scripts: `dev:web`, `dev:all` (API + Vite together), `build:web`.
- **Difference from the plan:** the root build script is called `build:web`, not `build`. A root `build` script would make Vercel run it on preview deploys of this branch while the old `public/` app is still what is served. It becomes `build` in Step 6.
- **Checked:** `npm run dev:web` serves an empty React page on http://localhost:5173, `/api/events` works through the proxy, and `vite build` succeeds.
- **Student to check:** run `npm run dev:all` and open http://localhost:5173 (blank page is expected).

## React migration, Steps 2 to 4: foundations, shared components, all screens
- **Asked:** Steps 2, 3 and 4 of the React plan (the same screens, behaviour and look, no redesign).
- **Claude produced** (all in `web/src/`, one commit per step and per screen):
  - Step 2: `api/client.js` (the 22 endpoint functions; the signed-in id is a module variable set by the provider), `api/queries.js` (one hook per endpoint, every key starts with the `userId`), `UserContext` (same `userId` key and rules; sign-out clears the query cache, the filters and the `api-*` caches, and **waits** for the cache delete), `ToastProvider`, `Icon`, `useLocalStorage`/`useRegistered`, `useGoBack`, `useScrollRestore`, and the layout with `TabBar`.
  - Step 3: `Poster`, `AvatarStack`, `SaveToggle` (optimistic, rolls back with a toast), `EventCard`, `PageHeader`, `BellButton`, `NotificationsPanel`, `Switch`, `ConfirmDialog`; 10 Vitest tests for `SaveToggle` and `EventCard`.
  - Step 4: SignIn, Feed, Detail, Saved, Profile, Settings, Subscribed, Activity, DiscussionSheet. `/event/:id/discussion` is a nested route, so the event page stays mounted behind the sheet.
- **Checked:** the Playwright suite passes against the React dev server (`BASE_URL=http://localhost:5173`, 41 behaviour specs; the offline specs are for Step 5) and Vitest passes. The 24 screenshots match the old baselines within 2%; at zero tolerance the largest difference is about 220 pixels out of 290,000 (under 0.1%, antialiasing and a few unmasked times). The React run starts its own test API on :3001 against `sheridan_events_dev`.
- **Where React differs from the old code on purpose:**
  - Feed filters live in a small module store, not the URL. The old app kept them across tabs, and a URL query would reset them when you tap the Events tab. A shareable URL can come later.
  - Sign-out no longer reloads the page (the cache clear is awaited instead). That fixes the flaky cache clear found in Step 0.
  - Opening a discussion still sends the "mark seen" request from an effect (once per opening, guarded by a ref, and safe to repeat). The plan says mutations must not run in effects; this one is the old behaviour on purpose.
  - Unknown `#/...` addresses redirect to `#/events` (the old app showed the feed without changing the address).
- **Test fixes:** the `X-User-Id` spec matched Vite's `/src/api/...` module URLs, so it now checks the request path. I have not re-run the old-app side of that spec because the old suite will not start while a server is already on :3000 (on purpose, so tests can never reuse a server that points at the live database).
- **Process note:** the plan says to stop after the Feed and Detail screens for a first look. I wrote all the screens before stopping, so please look at everything now.
- **Student to check:** run `npm run dev:all`, open http://localhost:5173 and click through every screen on your phone size. Compare with http://localhost:3000.

## React migration, Step 5: PWA
- **Asked:** Step 5 of the React plan: `vite-plugin-pwa` with `injectManifest`, keep the per-user API cache rules, clear them on sign-out, remove the old caches.
- **Claude produced:**
  - `web/src/sw.js`: Workbox `precacheAndRoute(self.__WB_MANIFEST)` replaces the hand-kept `SHELL` list (Vite's hashed files), every page address opens the saved `index.html`, and the old rules are kept as they were (per-user network-first for `/api/events*`, `/api/sources`, `/api/me`, `/api/me/saves|activity|subscriptions`; stale-while-revalidate for Google Fonts; comments, notifications and all writes never cached).
  - Cache version bumped (`api-v2`); on activate the old `shell-v1` and `api-v1` caches are deleted, so installed users don't keep the old app. The new worker is served from the same `/sw.js`, so it replaces the old one in place.
  - `registerSW` (from `virtual:pwa-register`) in `main.jsx`, production builds only. `skipWaiting` and `clientsClaim` mean a new version takes over on the next load, so I did not add the optional "Update available" toast.
  - The manifest is still `public/manifest.webmanifest`, copied unchanged (the plugin's own manifest is off).
  - New `pwa.spec.js` (installability, old caches removed, shell precached with hashed files).
- **Checked:** against the production build (`BASE_URL=http://localhost:4173`) the whole suite passes, including both offline specs (open offline after one visit; sign-out clears `api-*`, repeated 4 times with no flakiness) and the 24 screenshot comparisons. The offline and PWA specs run only on the production build because the worker is not registered in the dev server.
- **Difference from the plan:** the plan says "Lighthouse PWA install check". Lighthouse no longer has a PWA category, so the check uses Chrome's own installability test (`Page.getInstallabilityErrors`, which must be empty) plus the manifest values.
- **Not checked yet (needs a real phone):** install on Android Chrome and iOS Safari, and a real offline open from the installed app. The plan lists these in Step 5; they cannot be run here.
- **Student to check:** `npm run build` then `npm --prefix web run preview` and open http://localhost:4173 (with the API running). Install it, switch on airplane mode, open it again, then sign out and confirm the data is gone.

## Step 6 (prepared, not deployed): switch the deploy to `web/dist`
- **Asked:** Prepare the deploy switch from the React plan, without deploying or deleting `public/`.
- **Claude produced:** `build:web` renamed to `build` (root `package.json`). `vercel.json` now has `buildCommand: npm run build` and `outputDirectory: web/dist`; the `/sw.js` no-cache header and manifest content-type header are unchanged (same paths in the new output). `api/index.js` serves `web/dist` when it has been built, otherwise falls back to `public/` (the only edit under `api/`, which the plan asks for).
- **Checked:** `npm run build` succeeds; the Express server on a spare port serves the React `index.html` (hashed assets) and `/sw.js` with 200.
- **Still to do (needs the student):** use a database other than the live one for the Vercel preview, run the full Playwright suite against the preview URL (`BASE_URL=<preview>`), check install/offline on a real phone, merge, then delete `public/js` and the old CSS.
- **Student to check:** the preview deployment looks and behaves like the old app. Once the preview is on the new build, a deploy of `main` will switch production, so merge only when happy.

## Step 6: preview checks (found a deploy bug)
- **Asked:** Run the full Playwright suite on the Vercel preview.
- **Claude produced:** `web/tests/vercel-bypass.setup.js` (gets a Vercel protection-bypass cookie from `VERCEL_BYPASS` in `.env` when `BASE_URL` is a `*.vercel.app` address) and a small change to `web/playwright.config.js` to use it. `.vercelignore` with `/public`.
- **Checked:** the preview first had no `MONGODB_DB` of its own and read the live database (found with a marker-user check: a user that exists only in `sheridan_events_dev` was unknown to the preview). Fixed by adding a Preview-only `MONGODB_DB=sheridan_events_dev` in Vercel; the same check then passed. First full run on the preview: 67 pass, 2 PWA specs fail. Cause: Vercel merged the repo-root `public/` into the output, so the OLD `public/sw.js` and `public/js/` were served over the React build. `.vercelignore` stops that.
- **Student to check:** after the new preview is built, `/sw.js` should start with Workbox code, not "// Service worker: makes Sheridan Central open offline".

## Auth0 A2 + A3: environment variables and API (branch `auth0`, built with DEMO_AUTH)
- **Asked:** Follow `sheridan-central-auth0-plan.md` steps A2 and A3. A1 (Auth0 dashboard) is Miki's.
- **Claude produced:** `lib/auth.js` rewritten: `checkJwt` (express-oauth2-jwt-bearer, optional token), `currentUser` / `requireUser` (find or create the user by `auth0_sub` with an upsert and a unique sparse index; `req.me` keeps its shape), a second check that the token's email is verified and on an exact `ALLOWED_EMAIL_DOMAINS` match (403 otherwise, no user created), `requireRole`, and the `X-User-Id` demo fallback only when `DEMO_AUTH=1` and `NODE_ENV !== production`. `api/index.js`: `checkJwt` on `/api`, `Authorization` allowed in CORS, JSON 401 for bad tokens. CORS stays `*` until `APP_ORIGIN` is set, so the deployed app does not change until Miki sets it. `lib/me.js`: `GET /api/me` returns the verified email from the token; `auth0_sub` is never sent to the browser. `scripts/seed.js`: refuses to run without `ALLOW_SEED=1`, adds the `auth0_sub` index. `.env.example`: all new variables. `tests/auth.test.js` (6 tests, node:test + supertest, fake local Auth0 key server, throwaway `sheridan_events_test` database). Playwright's test API now sets `DEMO_AUTH=1`.
- **Differences from the plan:** `GET /api/users` is NOT removed (the plan says to ask first, and the demo picker needs it). A bad or expired token on a public endpoint counts as signed out (200) instead of 401; protected endpoints still return 401. The 401 message changed to "Please sign in first."
- **Checked:** `npm test` 6/6; Playwright on the React dev server 64 pass (the 5 offline/PWA specs need a production build, as before).
- **Student to check:** `.env` needs `DEMO_AUTH=1` for `npm run dev` to keep the demo sign-in. Do not set `DEMO_AUTH` on Vercel. Note: if this branch is deployed before A4 (the React sign-in) is done, the live demo sign-in stops working.

## Auth0 A4: React sign-in (branch `auth0`, not connected to a real tenant yet)
- **Asked:** Follow A4 of the Auth0 plan.
- **Claude produced:** `@auth0/auth0-react` in `web/`. `state/auth.js` (`authEnabled()` = `VITE_AUTH0_DOMAIN` + `VITE_AUTH0_CLIENT_ID` set; without them the demo picker works exactly as before). `main.jsx`: `Auth0Provider` (refresh tokens, localStorage cache, `onRedirectCallback` returns to the screen you were on, which works with `HashRouter`). `UserContext`: demo and Auth0 providers behind the same `useUser()` (`userId`, `authMode`, `canBrowse`, `ready`, `login({signup})`, `signOut`); sign out clears query data, filters, `api-*` caches, then Auth0 `logout`. `api/client.js`: sends `Authorization: Bearer <token>` (fresh from `getAccessTokenSilently`), errors carry `status`, a dead session or a 401 returns the app to signed out. Signed-out browsing (Auth0 mode only): events, event pages and comments load under an `'anon'` query key; Saved, Activity, Profile, Settings and Subscribed show "Sign in to ..." with Sign in / Create account (`RequireSignIn`, `SignIn what=`); the Save button shows a "Sign in to save events" toast; the bell is hidden; the discussion sheet shows "Sign in to join the discussion"; Reply asks you to sign in. `ProfileGate`: a 403 from the API shows "This account can't use Sheridan Central" with Sign out; a new account with no campus gets a "Finish your profile" form (`PATCH /api/me`). `web/.env.example`. 3 new Vitest tests (Auth0 library faked).
- **Checked:** Vitest 13/13; Playwright on the dev server 64 pass (same as before; the 5 offline/PWA specs need a production build); a browser run with a fake Auth0 domain showed signed-out browsing, the locked screens, the save prompt and no console errors. NOT checked: a real login (needs the Auth0 tenant from A1).
- **Differences from the plan:** the demo picker is hidden under real sign-in unless `VITE_DEMO_AUTH=1`. The "Finish your profile" form replaces the screens instead of being a sheet. `logout` for a dead session uses `openUrl: false` (no redirect).
- **Student to check:** Auth0 values (A1) in `web/.env` to try a real sign-in; the bundle grew by about 240 KB (the Auth0 library).

## Auth0 A5: service worker and offline data (branch `auth0`)
- **Asked:** Follow A5 of the Auth0 plan.
- **Claude produced:** `web/src/sw.js`: requests with an `Authorization` header are never cached (the worker can't tell who is behind a token, so a cached copy could reach the next person on the device); public `/api/events*` and `/api/sources` are still cached; cache version `v3` so the old `api-v2` caches are deleted. `web/src/state/persist.js`: signed-in data (events with saved hearts, event pages, saves, activity, profile, subscriptions; never comments or notifications) is kept in IndexedDB by TanStack Query (`@tanstack/react-query-persist-client` + `idb-keyval`), with the person's id as the "buster" so nobody else ever gets it, kept for at most 7 days, and deleted on sign out and when a session ends (a late save can't bring it back). Wired into the Auth0 `UserContext` only. Tests: 3 Vitest tests (what is kept, same person vs different person, wipe on sign out) and 1 Playwright spec (an Authorization request is not stored, a public one is).
- **Differences from the plan:** the service worker still caches `/api/me*` for the DEMO sign-in (X-User-Id, local work only), so the existing offline tests keep working. Real-token requests are never cached, which is what the plan is after. I did not add the separate `@tanstack/query-async-storage-persister` package; `persist.js` has a ten-line IndexedDB persister instead.
- **Checked:** Vitest 16/16; Playwright on a production build 70/70 (offline, PWA and the new spec included).
- **Not checked:** offline open of a REAL signed-in session (needs the Auth0 tenant). Known gap: a signed-in person who opens the app offline for the very first time on a device, with nothing saved yet, sees "Loading…" rather than an offline message (TanStack Query waits for the network).
- **Student to check:** after A1, sign in, browse, switch to airplane mode and reopen the app: events, saved, activity and profile should still show; sign out and confirm they are gone.

## Auth0 A6: tests (branch `auth0`)
- **Asked:** Follow A6 of the Auth0 plan.
- **Claude produced:** (1) Most Playwright specs already run with `DEMO_AUTH=1` (the test API sets it). (2) `web/tests/e2e/auth-browse.spec.js`: real sign-in screens against a FAKE Auth0 tenant (`BASE_URL=http://localhost:5174`, the config starts the API and Vite with fake `VITE_AUTH0_*`): signed-out browsing with no auth headers, tab bar and no bell, the Save prompt sends nothing to the API, five locked screens, reading but not joining a discussion, the Sign in / Create account requests to Auth0 (client id, audience, redirect, `offline_access`, PKCE, `screen_hint=signup`), a bad return code. (3) `web/tests/e2e/auth0-login.spec.js`: the real-login spec (sign in returns to the same screen, reload keeps you signed in, comment as the real user, sign out clears the IndexedDB copy and `api-*` caches, a non-Sheridan account is refused). It is skipped unless `AUTH0_TEST_USER` / `AUTH0_TEST_PASSWORD` (and `AUTH0_TEST_BAD_USER` / `_PASSWORD`) are set. (4) `web/tests/profileGate.test.jsx`: 403 message and Sign out, the Finish-your-profile form, a finished profile goes straight in. Placeholders added to `.env.example`.
- **Checked:** Playwright against the fake tenant 10/10; Vitest 19/19; the real-login spec skips cleanly without credentials. The API's own 6 tests (A3) cover the Sheridan-only rule on the server.
- **Not checked:** `auth0-login.spec.js` has never run (no tenant yet); its selectors for Auth0's login page are a best guess and will probably need adjusting the first time. Reload-keeps-you-signed-in inside an installed iOS PWA must be tried by hand on a real iPhone.
- **Student to check:** after A1, put the test accounts in `.env` and run the real-login spec; try the iOS home-screen app by hand (sign in, close it, reopen).

## Auth0 A1 follow-through: first real sign-in against the dev tenant (branch `auth0`)
- **Asked:** Run the real-login spec once Miki had set up the Auth0 dev tenant (A1, done by Miki in the dashboard: application, API, two Actions, test users).
- **Claude produced:** `.env` and `web/.env` hold the tenant's public values (domain, client id, audience; no client secret). The real-login spec now runs with `REAL_AUTH0=1` (without it the dev-server and Vitest runs blank the `VITE_AUTH0_*` values so they stay on demo sign-in). The non-Sheridan check now tries to SIGN UP with a Gmail address instead of needing a Gmail user (the pre-registration Action also blocks creating one by hand). Three app fixes found by the real run: (1) after sign-in the "/" route redirected to Events and lost the screen the person was on, so the return address is now handed to the "/" route (`loginReturn` in `state/auth.js`); (2) `ProfileGate` showed the underlying screen for a moment before swapping to "Finish your profile", so it now shows Loading until the profile is known; (3) `GET /api/users` (the demo picker list) listed every account, including real students, so it now returns only the seeded demo users. API test added for (3).
- **Checked:** real-login spec 3/3 against the dev tenant (sign in returns to the same screen, reload stays signed in, comment as the real user and delete it, sign out clears the offline copy, a Gmail sign-up is refused); API tests 7/7; Vitest 19/19; fake tenant 10/10; Playwright on a production build 70/70 (3 skipped); dev server 64 pass (the 6 offline/PWA specs need a production build).
- **Mistakes on the way:** Auth0 fixes first needed on the dashboard: the API's Application Access had no user grant for the app (error "Client is not authorized to access resource server"), and an unquoted `#` in `.env` cut the test password short (dotenv treats it as a comment). The real-login test left a real test user in the shared `sheridan_events_dev` database (it showed up in the demo picker and failed a screenshot test) until (3) above.
- **Not checked:** the iOS home-screen app staying signed in; sign-in on a Vercel preview (A7, the preview URLs are not in Auth0's allowed list yet); the production Auth0 tenant (not created).
- **Student to check:** the test user "Playwright Test" now exists in the `sheridan_events_dev` database; decide whether to delete it (not deleted: removing data is your call).

## Push notifications for new events (branch `push-notifications`)
- **Asked:** The short, demo-scoped handoff (`handoff-push-notifications.md`): push when a new event comes from a followed source or from a group the student attended; tap opens the event; use the demo sign-in, leave Auth0 alone; stop and ask before pushing to real users, changing the data model beyond a few collections, or touching Auth0.
- **Claude produced:** `lib/push.js` (new-event detection with a `seen_events` collection, recipients = followers of the source + students who attended the group, one notification per student per event via a unique index, Web Push with VAPID, push-subscription routes, test push, a secret-protected job `POST /api/jobs/notify-new-events` with `?expect=`); the bell panel (`lib/activity.js`) lists the new events; the service worker (`web/src/sw.js`) shows the push and opens the event on tap; Profile has a "Push on this device" switch and a test button (permission only asked from a tap); a last step in the collector's GitHub Action (inert without secrets); `scripts/demo-push.js` for the demo; `docs/push-notifications.md` with the data-flow diagram, ERD, decisions and runbook.
- **Differences from the handoff:** the handoff described the old layout (`public/sw.js`); the service worker is now `web/src/sw.js`. "Attended" = a saved event of the group that has finished (the data already keeps a snapshot with the group), so no new button or collection. Pushes go to demo students only unless `PUSH_ALLOW_REAL=1` (keeps the "ask before real users" rule). More than 3 new events for one student in one run become one summary push. The VAPID contact is the app URL, never a personal email.
- **Checked:** `npm test` 26/26; Vitest 23/23; Playwright dev 59 pass (offline/PWA specs need a production build; 5 screenshot specs fail because the feed's first event changed since the baselines). In real Chrome through Google's push service: subscribe, test push, and a new event from an attended group gave one push with the right text and link, and the bell listed it.
- **Mistakes on the way:** `web-push` is CommonJS (needed `import * as`); my first demo run called port 3000, where an older server was running, and the job returned 404; the demo script first picked an event that had already finished (the job only looks at upcoming events); Playwright's own Chromium has no push service and counts as Incognito (use real Chrome in a normal profile).
- **Not checked:** tapping a notification (needs a real OS click); iPhone Home Screen; production fan-out (no secrets set, `PUSH_ALLOW_REAL` off).
- **Student to check:** add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` in Vercel only when ready for production; add GitHub secrets `APP_URL` and `CRON_SECRET` to switch the Action step on; run the demo runbook once and tap the push.
