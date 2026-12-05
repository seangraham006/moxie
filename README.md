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

## Remaining work

Device/emulator installation and interaction must be verified before widget
feasibility can be considered proven. The authenticated FastAPI/PostgreSQL
backend, shared API client, application features, secure widget synchronisation,
deep links, and the three required product widgets are not implemented. They
must not be represented by the demo counter. In particular, authenticated
background check-ins and independent widget configuration may require native
Kotlin/Jetpack Glance integration.
