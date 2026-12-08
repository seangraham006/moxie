# Notes for agents working on Moxie

See README.md for what Moxie is, how to run it and how releases work.

## Android widgets: keep the picker previews in step

The widget picker shows a static picture of each widget, separate from the widget itself:

| Widget | Real widget (Glance) | Picker preview |
|---|---|---|
| Energy (classes still named CheckIn…) | `CheckInContent` in `modules/moxie-widgets/android/src/main/java/expo/modules/moxiewidgets/Widgets.kt` | `modules/moxie-widgets/android/src/main/res/layout/moxie_checkin_preview.xml` |
| Activity | `ActivityContent` in the same file | `modules/moxie-widgets/android/src/main/res/layout/moxie_activity_preview.xml` |

**Whenever you change what a widget shows** (labels, rows, buttons, colours, the built-in
activities, sizes), **update its preview layout in the same change**, and any
`res/drawable/moxie_preview_*.xml` shapes whose colours changed. Also update the widget
descriptions in `res/values/strings.xml`. Nothing checks this automatically. The previews are
plain RemoteViews XML, so use only views RemoteViews allows (LinearLayout, FrameLayout,
TextView, ImageView…). Adding a new widget means adding a provider in `res/xml/` with an
`android:previewLayout`.

## Other things that are easy to get wrong

- **Try risky changes on staging first:** push to the `staging` branch (README → Staging) for
  migrations, widget and other native changes, then merge to `main`. Small, safe fixes can go
  straight to `main`.

- **Native vs over-the-air:** anything under `modules/`, a native library, `app.json` native
  settings or the icon changes the runtime fingerprint, so the release builds a new app
  instead of an over-the-air update. Say so when a change will need a new install.
- **Migrations run before the new API is live:** keep them compatible with the running API
  (see README), or tell the user about the brief window when they aren't.
- **Old phones keep old widgets:** widgets on an older build keep sending what they sent
  before (for example `mental_fatigue`, which the API still accepts and converts to
  `energy` = 6 − fatigue). Don't remove such compatibility until every phone has the new build.
- **New tables need row level security:** in the migration that creates a table, also run
  `ALTER TABLE … ENABLE ROW LEVEL SECURITY` on PostgreSQL (see migration a7c3e9d15b42), or
  Supabase's Data API exposes it. Also add it to the export in `GET /auth/me/export` if it holds
  user data, and to `DELETE /auth/me`.
- **Health data needs consent:** endpoints that add or change check-ins, activity logs or
  custom activities use `ConsentedUser` / `ConsentedUserOrWidget` (app/deps.py).
- **Consent is versioned:** consent only covers the wording the user agreed to. If a change uses
  health data in a new way (as modelling and prediction did for version 2), update the consent
  screen and the privacy policy, and raise `CONSENT_VERSION` (src/auth/consent.ts) and
  `CURRENT_CONSENT_VERSION` (backend/app/schemas.py) together, so everyone is asked again.
  Features that model or predict must check `health_consent_version >= 2`.
- **Local settings:** the backend reads `.env.staging` by default and `.env.prod` only with
  `MOXIE_ENV=prod` (backend/app/config.py). For throwaway local testing, override
  `DATABASE_URL` with a SQLite file (`sqlite:////path/to/local.db`) and run `alembic upgrade head`.
- **Never print secrets:** don't `cat`/`grep` `.env.*` or `COPY-ME.md`, or echo connection
  strings or error messages that may contain them. Print only names, hostnames or lengths.
