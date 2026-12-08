# Moxie

Track energy, and how your habits affect it, from an Android home-screen widget, and review,
edit and chart everything in the app or on the web.

- **Android app + web app** from one Expo Router / React Native codebase (`app/`, `src/`).
  Both show the same screens and the same data.
- **Native Android widgets** in Kotlin / Jetpack Glance (`modules/moxie-widgets/`).
- **FastAPI + PostgreSQL backend** (`backend/`), the single source of truth.

## What it does

| Where | Feature |
|---|---|
| Energy widget (4×1) | Tap your energy 1–5 (5 is best) and it's saved: the text beside the scores shows "Saving…", then "Saved" and whether it has uploaded. As often as you like; each entry is timestamped. |
| Activity widget (2×3) | Pick Running (km/mi: tap the amount to switch), Weights (intensity 1–5), Reading or Gaming (time, 15-min steps) from a scrolling list, set the amount, then save by tapping how it changed your energy (less / same / more). |
| App / web: Log | Today at a glance (energy check-ins, activities; tap one to log it again), then the energy check-in and activity entry (which also asks how it changed your energy). Both can be dated earlier: 1 h or 3 h ago, earlier today or yesterday (the API accepts up to 7 days back). |
| App / web: Insights | What gives you energy and what drains you: per activity, your own answers, the measured change in energy in the 4 h after it, and energy on days with vs without it (shown once there's enough data). Also energy by time of day, your check-in streak, and average energy vs the previous period. |
| App / web: History | Daily energy chart with each day's range, per-activity charts, a "compare everything" chart (tap a name to hide its line), and entries grouped by day; tap one to edit or delete it. Ranges: 7 / 30 / 90 / 365 days. |
| App / web: Activities | Add, rename and delete your own activities, choosing a measurement: distance, time spent, intensity 1–5, count / reps, weight, volume or energy. Hide any you don't do (built-ins too) to keep them out of Log and the compare chart. |

Every value is stored as entered (value + unit) **and** normalised to the measurement's
canonical unit (km, min, kg, l, kcal…), so entries in different units chart together.

### Privacy and security

- Every API query is scoped to the signed-in user; tests check users cannot read or change each other's data.
- Passwords use Argon2id; access tokens are 15-minute JWTs; refresh tokens are opaque, hashed,
  rotated on every use, and reuse of a rotated token revokes all of that user's sessions.
- The widgets get their own revocable **widget token** (Settings → Enable widgets). It can only
  *create* check-ins and activity logs: it cannot read, edit or delete anything. It is encrypted
  at rest with an Android Keystore key, and wiped on sign-out.
- The activity widget shows only the four built-in activities, so custom (possibly personal)
  activity names never appear on the home screen.

### How the widgets work

The widgets do not need the React Native app to be running. A Save is written to a local queue
straight away and uploaded by WorkManager when there is a network connection (retries with
backoff; a client-generated id makes retries idempotent). Opening the app also flushes the queue
and shows the newest check-in on the widget, including ones made on the web. An entry still
queued after 7 days is dropped, since the API no longer accepts it.

### Offline

- **Opening offline:** the app remembers the signed-in account and the activity list, so it
  opens on Log instead of the sign-in screen, and reconnects by itself.
- **Saving offline:** check-ins and activities saved in the app go to an offline queue on the
  device (Keystore-encrypted on Android, localStorage on the web), with a pink "pushed to the
  offline queue" message and a pink banner under the header. The queue uploads on launch, on
  returning to the app, and every 20 s while offline or while entries are waiting. Each entry
  keeps the time it was saved and a client id, so a retry never saves it twice. Entries older
  than 7 days are dropped (the API refuses them).
- **Requests time out after 15 s**, so a weak signal can't leave a Save spinning; the entry is
  queued instead.
- **Signing out** tries to upload the queue first and warns before deleting anything still
  waiting.
- **The website** works offline after one online visit: a service worker (template in
  `scripts/service-worker.js`, written to `dist/sw.js` by `npm run build:web`) keeps every file
  of the site, so every tab opens offline, not only those already visited. Pages are fetched
  network-first, so online reloads always get the latest deploy; a new deploy's files download
  in the background and take over straight away, keeping the previous version's files for tabs
  still running it. `/api` is never cached.

## Run

### Backend

```sh
cd backend
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
alembic upgrade head                     # apply migrations
uvicorn app.main:app --port 8000         # run the API
python -m pytest                         # tests (in-memory SQLite, no real DB)
```

Configuration comes from `.env.staging`, or `.env.prod` with `MOXIE_ENV=prod` (see `.env.example`;
both are git-ignored). Local runs use staging by default, so they can't touch production by
accident.

### Web

```sh
npm ci
npm run web
```

`npm run build:web` builds the release website into `dist/` (what Vercel runs), including the
offline service worker. The development server has no service worker.

### Android

Use a development build (not Expo Go), JDK 21 and an Android SDK:

```sh
npx expo run:android
```

Set `EXPO_PUBLIC_API_URL` to point at the API (the Android emulator defaults to
`http://10.0.2.2:8000`). Sign in, go to **Settings → Enable widgets**, then long-press the home
screen and add **Moxie energy** and **Moxie activity**.

## Releasing

Merging to `main` releases everything, through one GitHub Actions workflow
(`.github/workflows/deploy.yml`; progress and a summary are in the repo's **Actions** tab):

1. **Test:** backend tests and an app type-check. Nothing deploys if either fails.
2. **Migrate** the production database (`alembic upgrade head`).
3. **Website and API:** copies runtime settings from GitHub to Vercel, deploys to
   https://moxie-nu.vercel.app and checks `/api/health`. Vercel's own Git deploys are off
   (`vercel.json`), so this is the only way production changes.
4. **Phone app:** if the native code is unchanged, an over-the-air update (phones get it on next
   open). If it changed (widgets, a native library, the icon), a new build is made: with
   `PLAY_SUBMIT=true`, a bundle that Expo sends to Google Play's internal testing track;
   otherwise an APK linked in the run summary to install. The "native code" fingerprint is
   configured in `fingerprint.config.js`.

You can also run it by hand from **Actions → Deploy → Run workflow**, choosing whether the phone
app gets an update, a build, a Play bundle without submitting it (for Play's first, manual
upload), or nothing. Google Play setup is in [docs/play-store.md](docs/play-store.md).

### Staging

Pushing to the `staging` branch runs the same workflow against a separate copy of everything,
so changes can be tried before they reach real data:

| | Production (`main`) | Staging (`staging`) |
|---|---|---|
| Website + API | https://moxie-nu.vercel.app | https://moxie-staging-three.vercel.app (Vercel project `moxie-staging`) |
| Database | production Layerbase database | separate staging database |
| Phone app | Moxie (`app.moxietracker`), update channel `production` | Moxie Dev (`app.moxietracker.dev`, orange icon), channel `staging`; installs next to Moxie |
| Configuration | GitHub environment `production` | GitHub environment `staging` (same names) |

Moxie Dev is the same app built with `APP_VARIANT=staging` (see `app.config.ts`, and the
`staging` profile in `eas.json`).

**Configuration** lives in the GitHub environment `production` (Settings → Environments), limited
to the `main` branch:

| Name | Kind | Used for |
|---|---|---|
| `VERCEL_TOKEN` | secret | deploying to Vercel |
| `EXPO_TOKEN` | secret | Expo builds and updates |
| `DATABASE_URL` | secret | migrations, and copied to Vercel |
| `JWT_SECRET`, `CORS_ORIGINS` | secret, optional | copied to Vercel when set; otherwise Vercel's value stays |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | variable (or secret) | which Vercel project to deploy |
| `PLAY_SUBMIT` | variable, optional | `true` sends new builds to Google Play instead of making an APK |
| `ALLOWED_EMAILS` | **secret**, required | who may use Moxie (comma-separated emails), copied to Vercel; see below |

**If a release fails after deploying** (the live API or invite-only check, or a phone app step),
the workflow puts the website and API back on the deployment that was live before, and confirms
the site serves it. The database stays migrated, which is why migrations must work with the
running API. To test it: Actions → Deploy → Run workflow with *Test only: fail on purpose after
deploying*, or push a commit whose message contains `[test rollback]`.

**Who can use Moxie** is set per environment by `ALLOWED_EMAILS`. Only those addresses can create
an account (password or Google sign-in) and add or change entries; anyone else who already has
an account can still sign in to read, download or delete their data. The workflow refuses to
deploy without it, so sign-up can't open to everyone by accident. Keep each Google Play app's
tester list (Play Console → Internal testing → Testers) the same as its environment's list. It's a secret so testers' addresses
stay private. Each environment also has three test accounts (`moxie.<prod|staging>.testerN@example.com`) on its
list; their passwords are in the git-ignored `TEST-USERS.md` in the Codespace.

To change a production setting, change it in GitHub and re-run the workflow; GitHub overwrites
Vercel on every release.

**Database changes must be backwards compatible:** migrations run before the new API is live, so
the old API briefly runs against the new schema. Add columns before using them; remove them in a
later release.

## Layout

```
app/                     Expo Router screens: sign-in, Log, History, Activities, Settings
src/api                  Shared API client (zod-validated), token refresh
src/auth, src/data       Auth and activity-type providers
src/lib, src/ui          Validation, date/series helpers, chart and form components
modules/moxie-widgets    Expo native module + Glance widgets, offline queue, sync worker
backend/                 FastAPI app, SQLAlchemy models, Alembic migrations, pytest suite
```

## Not done yet

- iOS widgets (Android only).
- The extra items from `INSTRUCTIONS.md` beyond the core tracker: a "daily capacity" widget,
  commitments, and analytics / ML.
- Deployment configuration (Docker Compose, hosting).
