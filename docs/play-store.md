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

### 2. Create the app
Play Console → **Create app**: name *Moxie*, default language English, **App**, **Free**.

### 3. App content (Policy → App content)

| Form | Answer |
|---|---|
| Privacy policy | https://moxie-nu.vercel.app/privacy.html |
| App access | **All or some functionality is restricted.** Add instructions with the email and password of a test account you create for Google's reviewers (email sign-up, not Google). |
| Ads | **No**, the app doesn't contain ads. |
| Content rating | Category **All other app types**. Answer **No** to everything (no violence, no user interaction or sharing between users, no purchases, no location sharing). |
| Target audience | **18 and over** (keeps Moxie out of the Families policy). |
| News app | No |
| Health apps | Not telehealth, not medical. Pick only wellness features such as activity/fitness tracking and mood or mental wellbeing tracking. |
| Government app / Financial features | No / none |
| Advertising ID | **No** (Moxie has no ad or analytics SDKs) |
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

Data types. For each: **Collected: yes. Shared: no** (Vercel, Layerbase, Google and Expo are
service providers acting for Moxie, which Google doesn't count as sharing). **Processed
ephemerally: no.**

| Data type | What it is in Moxie | Required or optional | Purposes |
|---|---|---|---|
| Personal info → **Email address** | Account email | Required | App functionality, Account management |
| Personal info → **User IDs** | Google account identifier, when signing in with Google | Optional | Account management |
| Health and fitness → **Health info** | Mood and mental fatigue scores | Optional | App functionality |
| Health and fitness → **Fitness info** | Activity logs (runs, weights, time spent…) | Optional | App functionality |
| App activity → **Other user-generated content** | Names of custom activities | Optional | App functionality |

Everything else (location, contacts, photos, device or other IDs, financial info, messages,
app interactions, crash logs, diagnostics) is **not collected**.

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
      `com.moxie.app`, that SHA-1. Keep the existing Android client; it serves the current APK.

### 7. Let the pipeline submit builds
- [ ] Google Cloud Console → enable the **Google Play Android Developer API**.
- [ ] **IAM & Admin → Service accounts → Create service account** (no roles needed) → **Keys →
      Add key → JSON**. Download the file.
- [ ] Play Console → **Users and permissions → Invite new users**: the service account's
      email, with access to Moxie and permission to **release to testing tracks**.
- [ ] expo.dev → Moxie → **Credentials → Android → com.moxie.app → Service Credentials**: add
      the JSON key as the *Google Service Account Key for submissions*. Then delete the file.
- [ ] GitHub → **Settings → Environments → production → Variables**: add `PLAY_SUBMIT` =
      `true`.

From then on, a release that changes native code builds a bundle and Expo submits it to the
internal testing track; phones update from Play.

### 8. Move your phone over
The Play build is signed with a different key from the APK, so Android won't install it over
the top.
- [ ] Open Moxie once so the widgets upload anything still queued.
- [ ] Uninstall Moxie, open the tester join link, accept, and install from Play. Your entries
      are on the server, so sign in and they're all there. Re-add the widgets.
