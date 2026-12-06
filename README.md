# Moxie

Track mood, mental fatigue and habits from an Android home-screen widget, and review,
edit and chart everything in the app or on the web.

- **Android app + web app** from one Expo Router / React Native codebase (`app/`, `src/`).
  Both show the same screens and the same data.
- **Native Android widgets** in Kotlin / Jetpack Glance (`modules/moxie-widgets/`).
- **FastAPI + PostgreSQL backend** (`backend/`), the single source of truth.

## What it does

| Where | Feature |
|---|---|
| Check-in widget | Tap mood 1–5 and mental fatigue 1–5, then Save. As often as you like; each entry is timestamped. |
| Activity widget | Pick Running (km/mi), Weights (intensity 1–5), Reading or Gaming (time, 15-min steps), set the amount, Save. |
| App / web: Log | The same check-in and activity entry, including your own activities. |
| App / web: History | Mood & fatigue chart, per-activity charts, a "compare everything" chart (each series scaled to its own maximum), and a list of entries you can edit or delete. Ranges: 7 / 30 / 90 / 365 days. |
| App / web: Activities | Add, rename and delete your own activities, choosing a measurement: distance, time spent, intensity 1–5, count / reps, weight, volume or energy. |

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
and shows the newest check-in on the widget, including ones made on the web.

## Run

### Backend

```sh
cd backend
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
alembic upgrade head                     # apply migrations
uvicorn app.main:app --port 8000         # run the API
python -m pytest                         # tests (in-memory SQLite, no real DB)
```

Configuration comes from `.env` (see `.env.example`; `.env` is git-ignored).

### Web

```sh
npm ci
npm run web
```

### Android

Use a development build (not Expo Go), JDK 21 and an Android SDK:

```sh
npx expo run:android
```

Set `EXPO_PUBLIC_API_URL` to point at the API (the Android emulator defaults to
`http://10.0.2.2:8000`). Sign in, go to **Settings → Enable widgets**, then long-press the home
screen and add **Moxie check-in** and **Moxie activity**.

## Phone app: builds and over-the-air updates

The Android app is built on Expo's servers (EAS Build) and updated over the air (EAS Update).
Release builds always talk to the hosted API at `https://moxie-nu.vercel.app/api`.

Commands need an Expo token: put `EXPO_TOKEN=…` in `.env.expo` (git- and Vercel-ignored), then
load it with `set -a && . ./.env.expo && set +a`.

- **New APK** (needed after native changes, e.g. the widgets, or a new native library):
  `npx eas-cli build --profile phone --platform android`
  Install it from the link or QR code it gives.
- **Update the installed app** (JavaScript/styling/screens only):
  `npx eas-cli update --channel production --platform android --message "what changed"`
  The phone applies it the next time Moxie opens or returns to the foreground; Settings shows
  the running update. Updates use a fingerprint runtime version, so they are only offered to
  builds with matching native code.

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
