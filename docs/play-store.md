# Google Play setup

Moxie goes to testers through Google Play's **internal testing** track: a private listing for
up to 100 testers, with no store review, that Play keeps updated like any other app. JavaScript
changes still arrive as over-the-air updates; Play delivers the builds needed when native code
changes.

Privacy policy: https://moxie-nu.vercel.app/privacy.html
Account deletion URL: https://moxie-nu.vercel.app/privacy.html#delete

## Checklist

### 1. Account (once)
- [ ] Play Console developer account created and identity verified.
- [ ] Declared as a **non-trader** (free personal project; change it if Moxie ever earns money).

### 2. Create the apps
Play Console → **Create app**, twice. Package names are permanent and unique across all of Play
(`com.moxie.app` was taken):

| App | Package name | Update channel |
|---|---|---|
| Moxie | `app.moxietracker` | production |
| Moxie Dev | `app.moxietracker.dev` | staging |

Default language English, **App**, **Free**. Give both the same App content and Data safety
answers below, and the same privacy policy URL (production's).

### 3. App content (Policy → App content)

| Form | Answer |
|---|---|
| Privacy policy | https://moxie-nu.vercel.app/privacy.html |
| App access | **All or some functionality is restricted.** Give the email and password of a test account: `moxie.prod.tester1@example.com` (password in the git-ignored `TEST-USERS.md`); for Moxie Dev, a staging one. They're on `ALLOWED_EMAILS`, so they can sign in. Mention the consent screen to tick on first sign-in. |
| Ads | **No**, the app doesn't contain ads. |
| Content rating | Category **All other app types**. Answer **No** to everything (no violence, no user interaction or sharing between users, no purchases, no location sharing). |
| Target audience | **18 and over** (keeps Moxie out of the Families policy). |
| News app | No |
| Health apps | Pick the features Moxie has: **activity and fitness** tracking, and **wellness / mood or energy** tracking (with insights and predictions). Not a medical device, no diagnosis or treatment, no clinical or telehealth features, no Health Connect or body sensors. |
| Government app / Financial features | No / none |
| Advertising ID | **No** (Moxie has no ad or analytics SDKs, and never reads it) |
| Store listing | Category **Health & Fitness**. Describe it as tracking energy and activities and seeing your own patterns; make no medical claims (diagnose, treat, prevent). |
| Data safety | See below |

### 4. Data safety

Overview questions:
- Does your app collect or share any of the required user data types? **Yes**
- Is all of the user data collected by your app encrypted in transit? **Yes**
- Which account creation methods does your app support? **Username and password** and **OAuth** (Google)
- Account deletion URL: https://moxie-nu.vercel.app/privacy.html#delete (it explains
  **Settings → Delete account**, in the app and on the website, which deletes everything at once)
- Do you provide a way for users to request that some or all of their data is deleted, without
  deleting their account? **Yes** (entries can be deleted in the app)

Data types. For each: **Collected: yes. Shared: no** (Vercel, Supabase, Google and Expo are
service providers acting for Moxie, which Google doesn't count as sharing). **Processed
ephemerally: no.** Data kept only on the phone (the offline queue, the cached account) isn't
"collected" in Play's sense, as it never leaves the device until uploaded as an entry.

| Data type | What it is in Moxie | Required or optional | Purposes |
|---|---|---|---|
| Personal info → **Email address** | Account email | Required | App functionality, Account management |
| Personal info → **User IDs** | Google account identifier, when signing in with Google | Optional | Account management |
| Health and fitness → **Health info** | Energy scores (and older mood scores) | Optional | App functionality, Personalization (insights and predictions for that user) |
| Health and fitness → **Fitness info** | Activity logs (runs, weights, time spent…) and their effect on energy | Optional | App functionality, Personalization |
| App activity → **Other user-generated content** | Names of custom activities | Optional | App functionality |
| Device or other IDs → **Device or other IDs** | A random per-installation ID (`EAS-Client-ID`) that expo-updates sends to Expo with each update check | Required | App functionality (delivering updates and staged rollouts), Analytics (Expo counts installs per version) |

Everything else (location, contacts, photos, financial info, messages, app interactions, crash
logs, diagnostics) is **not collected**.

### 5. First release (by hand, once)
Google only accepts an app's first bundle through Play Console.
- [ ] **Actions → Deploy → Run workflow**, phone app **bundle**. The run summary links the
      Expo build; download the `.aab` when it finishes.
- [ ] Play Console → **Test and release → Testing → Internal testing → Create new release**.
      Accept **Play App Signing** (Google holds the signing key), upload the `.aab`, add a note,
      **Save → Review release → Start rollout**.
- [ ] **Testers** tab: create an email list, add your Google account, save, and copy the
      **join on Android** link.

### 6. Keep Google sign-in working
Play re-signs the app with its own key, so Google must be told about that key too.
- [ ] Play Console → **Test and release → App integrity → App signing**: copy the **SHA-1** of
      the *App signing key certificate*.
- [ ] Google Cloud Console (the project with Moxie's OAuth clients) → **APIs & Services →
      Credentials → Create credentials → OAuth client ID → Android**: package name
      `app.moxietracker`, that SHA-1. Do the same for Moxie Dev (`app.moxietracker.dev`).

### 7. Let the pipeline submit builds
- [ ] Google Cloud Console → enable the **Google Play Android Developer API**.
- [ ] **IAM & Admin → Service accounts → Create service account** (no roles needed) → **Keys →
      Add key → JSON**. Download the file.
- [ ] Play Console → **Users and permissions → Invite new users**: the service account's
      email, with access to Moxie and permission to **release to testing tracks**.
- [ ] expo.dev → Moxie → **Credentials → Android → app.moxietracker → Service Credentials**: add
      the JSON key as the *Google Service Account Key for submissions*. Then delete the file.
- [ ] GitHub → **Settings → Environments → production → Variables**: add `PLAY_SUBMIT` =
      `true`.

From then on, a release that changes native code builds a bundle and Expo submits it to the
internal testing track; phones update from Play.

### 8. Move your phone over
Moxie's package name changed from `com.moxie.app` (taken on Play) to `app.moxietracker`, so to
Android the Play build is a different app from the hand-installed APK.
- [ ] Open Moxie once so the widgets upload anything still queued.
- [ ] Uninstall Moxie, open the tester join link, accept, and install from Play. Your entries
      are on the server, so sign in and they're all there. Re-add the widgets.
