# Notes for agents working on Moxie

See README.md for what Moxie is, how to run it and how releases work.

## Android widgets: keep the picker previews in step

The widget picker shows a static picture of each widget, separate from the widget itself:

| Widget | Real widget (Glance) | Picker preview |
|---|---|---|
| Check-in | `CheckInContent` in `modules/moxie-widgets/android/src/main/java/expo/modules/moxiewidgets/Widgets.kt` | `modules/moxie-widgets/android/src/main/res/layout/moxie_checkin_preview.xml` |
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
- **The local `.env` points at the production database.** For local testing, override
  `DATABASE_URL` with a SQLite file (`sqlite:////path/to/local.db`) and run `alembic upgrade head`.
