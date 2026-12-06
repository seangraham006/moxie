# Architecture Amendment — Native Android Widgets and Web Application

This amendment supersedes the original PWA-only frontend architecture.

## 1. Platform requirements

The product must provide:

1. A native installable Android application.
2. A desktop-accessible web application.
3. Native Android home-screen widgets.

Android widgets are a fundamental requirement, not a future enhancement.

## 2. Frontend architecture

Use:

- Expo
- React Native
- TypeScript
- Expo Router
- React Native Web
- Expo Web
- expo-widgets for Android home-screen widgets

Prefer a shared application codebase for Android and web.

Separate platform-specific components where necessary.

Use a shared API client, domain types, validation schemas and business logic.

Do not force identical layouts across mobile and desktop. Mobile should prioritise quick interactions; desktop should prioritise analytics and historical exploration.

## 3. Android widgets

Investigate and implement the Expo `expo-widgets` library.

The initial application must include:

### Widget A: Quick fatigue check-in
- Display a fatigue scale from 1–10.
- Allow the user to record a score without opening the full application, where supported.
- Confirm successful recording.
- Update the displayed latest score.

### Widget B: Daily capacity
- Display latest fatigue score.
- Display latest check-in time.
- Display a short-term trend indicator.
- Display next upcoming commitment where available.
- Provide a deep link to the Today screen.

### Widget C: Quick activity logging
- Provide configurable shortcuts for common activities.
- Initially support walking, running, strength training and reading.
- Allow the user to open the relevant logging screen.

Widgets should be independently configurable and resizable where supported.

## 4. Widget architecture constraints

Android widgets must not depend on the normal React Native application runtime being active.

Investigate the limitations of `expo-widgets` before implementation.

Requirements:
- Use widget-compatible components.
- Maintain a clear distinction between application state and widget snapshot state.
- Update snapshots following relevant application actions.
- Use cached data for widget rendering.
- Do not make direct asynchronous backend calls from widget rendering code.
- Handle stale or unavailable data gracefully.
- Use deep links to navigate into the full application.
- Avoid displaying sensitive habit names or personal information unless explicitly enabled.

If Expo widgets cannot meet the required Android interactions, evaluate implementing the Android widgets natively with Kotlin and Jetpack Glance.

Do not abandon native widgets or replace them with a web shortcut.

## 5. Shared backend

Both Android and web must use the same FastAPI backend and PostgreSQL database.

The backend remains the source of truth.

Use authenticated API requests for all personal data.

Widget interactions must follow the same validation and security rules as application interactions.

## 6. Repository structure

Propose a monorepo similar to:

- apps/mobile: Expo Android application
- apps/web: Expo Web application, if separate deployment is required
- packages/shared: Shared TypeScript types, validation and business logic
- packages/api-client: Shared backend API client
- backend: FastAPI application
- infrastructure: Docker Compose and deployment configuration

The exact structure may be simplified if a single Expo project can efficiently serve both Android and web.

## 7. Implementation order

Native widget feasibility must be tested early.

Phase 1:
- Create Expo project.
- Confirm Android build works.
- Confirm web build works.
- Create a basic Android home-screen widget.
- Verify widget installation and interaction on a real Android device or emulator.

Phase 2:
- Establish FastAPI and PostgreSQL.
- Implement authentication.
- Connect mobile and web to the same backend.

Phase 3:
- Implement fatigue, exercise, activity, habit and commitment features.

Phase 4:
- Implement the full widget designs and synchronisation.

Phase 5:
- Implement analytics and ML capabilities.

Do not postpone widget feasibility testing until the rest of the application has been built.

## 8. Definition of done for the frontend foundation

The foundation is not complete until:

- The Android app installs and launches.
- The web application runs in a desktop browser.
- Both access the same authenticated user data.
- At least one native Android home-screen widget can be installed.
- The widget can display current data.
- A widget interaction can trigger a valid application action.
- The widget updates after relevant changes.
- No personal data is exposed to unauthorised users.