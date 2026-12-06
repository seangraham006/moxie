# Moxie

This repository contains an early Expo Router Android and web **widget feasibility
prototype**, not the finished product. The demo counter contains no personal data
and is not a fatigue check-in.

## Run

Install dependencies with `npm ci`. Use `npm run web` for the desktop web app.
For Android, use a development build rather than Expo Go:

```sh
npx expo run:android
```

Open the app once to register the widget layout, then on a device or emulator
long-press the home screen and add **Moxie widget demo**.
Tap its button with the app closed and check that the demo counter changes. Open
Moxie and use **Reset widget demo** to check that an app action updates the
widget snapshot. Resize the widget using the launcher where supported.

`expo-widgets` uses a separate widget runtime and Android snapshots. Widget
layouts must use the supported `@expo/ui/jetpack-compose` components, cannot
use React hooks or perform asynchronous requests, and must not contain secrets
or personal data. Android widget configuration and timelines are not provided
by the library. See the [Expo widgets documentation](https://docs.expo.dev/versions/latest/sdk/widgets/).
The optional embedded initial layout is not configured: generating it with the
current Expo package failed with `ReferenceError: __d is not defined`. Until that
is resolved, the app must be opened before adding the widget.

## Backend (Phase 2)

`backend/` is a FastAPI service backed by PostgreSQL (SQLAlchemy 2, Alembic).
Configuration comes from `.env` (see `.env.example`; `.env` is git-ignored and
holds live credentials).

```sh
cd backend
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
alembic upgrade head                     # apply migrations
uvicorn app.main:app --port 8000         # run the API
python -m pytest                         # tests (in-memory SQLite, no real DB)
```

Authentication: `POST /auth/register`, `/auth/login`, `/auth/refresh`,
`/auth/logout`, `GET /auth/me`. Passwords use Argon2id. Access tokens are
15-minute JWTs; refresh tokens are opaque, stored hashed, rotated on every use,
and reuse of a rotated token revokes all of that user's sessions.

The Expo app (web and Android) shares one API client in `src/api` and an auth
provider in `src/auth`; the refresh token is kept in SecureStore on Android and
`localStorage` on web. Set `EXPO_PUBLIC_API_URL` to point at the API (the
Android emulator defaults to `http://10.0.2.2:8000`).

Not yet done: automatic access-token renewal while the app stays open, and
widget authentication.

## Phase 1 verification

Verified in a Linux codespace (JDK 21, Android SDK 36/37, x86_64 API 34 emulator):

- `npx expo export --platform web` and `--platform android` succeed.
- `npx expo prebuild --platform android` generates the widget receiver, and
  `./gradlew assembleDebug` builds an APK that installs and launches
  (`com.moxie.app`). Use JDK 21; the default JDK 25 was not tried.
- The widget appears in the launcher picker (3×2, resizable), renders, and
  tapping **Tap** with the app in the background changes the demo counter
  from 0 to 1. **Reset widget demo** in the app returns the widget to 0.

Known issue: the demo widget text is dark and unreadable on a dark wallpaper;
the product widgets need explicit colours.

## Remaining work

The application features (fatigue, exercise, activities, habits, commitments),
secure widget synchronisation,
deep links, and the three required product widgets are not implemented. They
must not be represented by the demo counter. In particular, authenticated
background check-ins and independent widget configuration may require native
Kotlin/Jetpack Glance integration.
