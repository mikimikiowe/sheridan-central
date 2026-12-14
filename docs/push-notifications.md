# Push notifications for new events

A student gets a push notification when a **new event** is uploaded and it comes from
1. a source they **follow** (Subscribed: clubs, theatre, radio, ...), or
2. a **group they attended** (they have a finished event of that group in their saved events).

Tapping the notification opens the event. The same item also appears in the bell panel.

> **Scope for the demo.** Auth0 is left untouched (see "Limits"). The demo runs on the demo sign-in (`X-User-Id`, `DEMO_AUTH=1`).
> Pushes are only sent to **demo students**; real (Auth0) accounts get the bell item but no push until `PUSH_ALLOW_REAL=1`.

## Data flow

```mermaid
flowchart LR
    A[Collector<br/>GitHub Action, daily] -->|commits| B[data/events.json]
    B -->|Vercel redeploys| C[API]
    A -->|POST /api/jobs/notify-new-events<br/>X-Cron-Secret, ?expect=last_updated| C
    C --> D{id in<br/>seen_events?}
    D -->|no = new| E[Who should hear?<br/>followers of the source<br/>+ attended the group]
    D -->|yes| X[nothing]
    E --> F[(notifications)]
    E --> G[web-push<br/>VAPID]
    G --> H[Browser push service<br/>FCM / Apple]
    H --> I[Service worker<br/>push event]
    I --> J[Notification on the device]
    J -->|tap| K[App opens /#/event/ID]
    F --> L[Bell panel<br/>GET /api/me/notifications]
```

## Data (MongoDB)

```mermaid
erDiagram
    users ||--o{ subscriptions : "follows a source"
    users ||--o{ saves : "saves events (a finished one = attended)"
    users ||--o{ push_subscriptions : "has devices"
    users ||--o{ notifications : "receives"
    seen_events {
        string event_id UK
        date first_seen_at
    }
    notifications {
        string user_id
        string event_id "unique together with user_id"
        string reason "subscribed or attended_group"
        string group
        string text
        string url
        date created_at
    }
    push_subscriptions {
        string endpoint UK
        string user_id
        object keys "p256dh, auth"
    }
    saves {
        string user_id
        string event_id
        object snapshot "copy of the event incl. organizations and dates"
        bool removed
    }
```

New collections: `seen_events`, `notifications`, `push_subscriptions`. "Attended" needs no new collection (see below).

## Decisions (and why)

| Decision | Why |
| --- | --- |
| **Web Push (VAPID) with the `web-push` package, not Firebase** | Works in the PWA we already have, no Google account/SDK in the front end, keys are ours. Firebase would add a second backend for one feature. |
| **"New" = an id not in `seen_events`** | Events live in `data/events.json`, not in the database, so nothing says "inserted". The first run only records what exists so nobody is flooded with the whole calendar. |
| **Store notifications, then push** | The bell panel and the push show the same list; a student who never enabled push still sees it. |
| **One push per student per event** | A unique index on `(user_id, event_id)` makes it a rule of the database. If a student both follows the source and attended the group, they get one (the more specific "attended_group" wording). |
| **More than 3 new events for one student in a run = one summary push** | A big scrape must not buzz a phone ten times. The bell still lists each one. |
| **"Attended" = a saved event of that group that has finished** | No new button or data. The scraper only keeps upcoming events, so each save keeps a snapshot (with its `organizations`); when its date passes it counts as attended. An "I went" button can be added later if saves turn out to be too weak a signal. |
| **Permission is asked only from a tap** | Browsers punish sites that ask on load; Safari refuses. The switch is in Profile. |
| **Payload = short text + link** | No email addresses and no comment text ever go to a push service. |
| **`?expect=` on the job** | The Action commits the data, then Vercel needs a minute to deploy it. The job answers 409 until the app has the new `last_updated`, and the Action retries (up to about 10 minutes). |
| **Real accounts are not pushed to yet** | `PUSH_ALLOW_REAL` is off. First real fan-out is Miki's call. |

## Files

- Server: `lib/push.js` (job, routes, sending), `lib/activity.js` (bell items), `api/index.js` (mounts the routes)
- Front end: `web/src/sw.js` (push + click), `web/src/lib/pushDevice.js` (subscribe / unsubscribe), `web/src/components/PushRow.jsx` (Profile switch + test button), `web/src/components/NotificationsPanel.jsx` (new row type)
- Automation: `.github/workflows/collect.yml` (last step), `scripts/demo-push.js` (demo helper)
- Tests: `tests/push.test.js` (API, 19 tests), `web/tests/push.test.jsx` (UI)

## Environment variables

| Name | Where | Notes |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY` | `.env`, Vercel | public, also served at `GET /api/push/public-key` |
| `VAPID_PRIVATE_KEY` | `.env`, Vercel | **secret**, never commit. Make a pair with `npx web-push generate-vapid-keys` |
| `CRON_SECRET` | `.env`, Vercel, GitHub secret | **secret**. Protects the job |
| `VAPID_SUBJECT` | optional | the push services see it. Default is the app URL, never a personal email |
| `PUSH_ALLOW_REAL` | leave unset | `1` = also push to real (Auth0) accounts |
| GitHub secrets `APP_URL`, `CRON_SECRET` | repo settings | the Action step is skipped without them |

## Demo runbook (local, demo sign-in)

The demo uses its own throwaway database so it can never touch real data.

```bash
# once: a demo database with the 5 demo students (NOT the live database)
ALLOW_SEED=1 MONGODB_DB=sheridan_events_demo npm run seed

# build the front end WITHOUT Auth0, so the demo picker shows (the service worker only exists in a build)
(cd web && VITE_AUTH0_DOMAIN= VITE_AUTH0_CLIENT_ID= VITE_AUTH0_AUDIENCE= npx vite build)

# start the app (demo sign-in on)
MONGODB_DB=sheridan_events_demo DEMO_AUTH=1 npm run dev          # http://localhost:3000

# get the demo student ready: follows Theatre Sheridan, attended one club (S. Rivera by default)
MONGODB_DB=sheridan_events_demo node --env-file=.env scripts/demo-push.js setup
```

1. Open `http://localhost:3000` in **Chrome** (a normal window, not Incognito: Chrome has no push in Incognito), choose **S. Rivera**.
2. Profile → **Push on this device** → allow. **Send test notification** → a notification appears.
3. In a terminal: `MONGODB_DB=sheridan_events_demo node --env-file=.env scripts/demo-push.js new-event --kind attended`
   (or `--kind subscribed`). A push arrives; the bell shows it; tapping the push opens the event.
4. Backup: screen-record steps 2 and 3.

If port 3000 is already in use, start the app with `PORT=3100` and run `demo-push.js` with `PORT=3100` too (open `http://localhost:3100`).

To go back to the normal build afterwards: `cd web && npx vite build`.

## Tested

- `npm test`: 26/26 (19 new push tests: first run silent, follow / attended / both = one push, repeat run, many devices, summary push, real accounts blocked, notifications off, dead devices removed, `?expect`, bell items, sign-in required, own devices only).
- Vitest 23/23 (4 new).
- Playwright on the dev server: 59 pass. The 6 offline/installable specs need a production build, as before. 5 screenshot specs fail because the first event in the feed changed since the baselines were taken (data drift, not these changes).
- **By hand in real Chrome** (Playwright's own Chromium has no push service): turn on push, test push shown, a "new" event from an attended group produced exactly one push with the right title, body and link, and the bell listed it.

## Limits and not checked

- **Auth0 untouched.** Real accounts can be notified in the bell but not pushed until `PUSH_ALLOW_REAL=1`. The demo sign-in is not available on Vercel (and must not be).
- **Tapping a push** (`notificationclick`) is not covered by an automated test: it needs a real OS notification click. Check it in the demo.
- **iPhone**: Web Push only works from the app added to the Home Screen (iOS 16.4+). Not tried on a device.
- **Production fan-out** has not happened: the GitHub step needs the two secrets, and `PUSH_ALLOW_REAL` is off.
- Only **upcoming** events are considered (the scraper drops finished ones), so an event that was removed and re-added with the same id is not "new".
