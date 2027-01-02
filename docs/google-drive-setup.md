---
title: Google Drive setup
nav_order: 7
---

# Google Drive setup: register Waraqa with Google (one time)

Waraqa syncs through each user's own Google Drive. Before anyone can sign in, the app needs a
free **Google Cloud project** with two **OAuth clients**: one for Windows and one for Android.
You do this once, as the developer; users never see it. It costs nothing.

The clients give you a **client ID** for Windows (plus its "client secret"), and a client ID for
Android. Google says an app installed on people's devices can't keep a secret, so these aren't
passwords and it's fine to keep them in the code. Why Google: [ADR 0014](decisions/0014-google-drive.md).

Takes about 15 minutes.

## 1. Create the project

1. Go to <https://console.cloud.google.com> and sign in with your Google account.
2. At the top, open the project picker → **New project** → name `Waraqa` → **Create**. Make sure
   it's selected in the picker afterwards.
3. Search bar → **Google Drive API** → **Enable**.
4. Search bar → **Google Sheets API** → **Enable** (Memoa 2.1: for the AI edit request sheet; it uses
   the same `drive.file` access, so no new scope). Already set up before Memoa 2.1? This is the only
   new step.

## 2. The sign-in screen (consent screen)

1. Menu → **Google Auth Platform** (in older consoles: *APIs & Services → OAuth consent
   screen*) → **Get started**.
2. **App name:** `Waraqa`. **User support email:** your email. **Audience:** *External*.
   **Contact email:** your email. Agree and **Create**.
3. **Data access** → **Add or remove scopes**. Tick (or paste into "Manually add scopes"):
   - `https://www.googleapis.com/auth/drive.appdata` (Waraqa's own hidden folder only)
   - `https://www.googleapis.com/auth/drive.file` (Memoa 2.0.4: only files and folders the app made
     itself, for the optional **AI mirror folder** `Memoa_AI_Bridge` and its request sheet, both
     off by default since Memoa 2.1.1; never the rest of the Drive)
   - `openid` and `.../auth/userinfo.email` (to show which account is signed in)

   **Update**, then **Save**. Google lists these as *non-sensitive*, so it doesn't need to review
   the app (check the console's label next to each scope when you add it).

   **Already set up before Memoa 2.0.4?** Only the `drive.file` line is new: Google Auth Platform →
   **Data access** → **Add or remove scopes** → paste it → **Update** → **Save**. Then, on each device
   that should mirror, Settings → Google Drive sync → **Sign in again to allow**. Sync keeps working
   with or without it.
4. **Audience** → **Test users** → **Add users** → your Google address → **Save**. While the
   app is in *Testing*, only test users can sign in, and a sign-in lasts 7 days: after that
   Waraqa says you were signed out and you sign in again.
5. To end the weekly sign-in, the app has to be **published** (Audience → **Publish app**, status
   *In production*). Google only allows that once the **Branding** page has an **Application home
   page** and an **Application privacy policy link**: two public web pages about the app. The
   original Waraqa uses `https://aaltatan.github.io/waraqa/` and
   `https://aaltatan.github.io/waraqa/privacy.html`, with `aaltatan.github.io` under **Authorised
   domains**. For Memoa, publish this repository's `docs/` folder with GitHub Pages (Settings →
   Pages) and use `https://cws2512.github.io/waraqa/` and
   `https://cws2512.github.io/waraqa/privacy.html` ([privacy.md](privacy.md)), with
   `cws2512.github.io` under **Authorised domains** (changing the consent screen is the project
   owner's step). With only
   non-sensitive scopes and no logo, publishing needs no Google review. Sign-ins made while the
   app was in *Testing* still expire after 7 days: sign out and in again once on each device.

## 3. The Windows client

1. **Clients** → **Create client** → **Application type:** *Desktop app* → name
   `Waraqa Windows` → **Create**.
2. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) and the **Client secret**
   (starts with `GOCSPX-`) **before closing the box**: Google shows the secret only once. (If it's
   lost, open the client and add a new secret.)

## 4. The Android client

1. You need the **SHA-1 fingerprint** of the key the APK is signed with. Debug builds (`pnpm
   tauri android dev`, and the APKs used so far) are signed with Android's debug key:

   ```powershell
   & "$env:JAVA_HOME\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android
   ```

   Release builds use your upload key from [install-android.md](install-android.md) (same
   command with `-keystore "$env:USERPROFILE\waraqa-upload.jks" -alias upload`, and type its
   password). Copy the line that starts with `SHA1:`.
2. **Clients** → **Create client** → **Application type:** *Android* → name e.g.
   `Waraqa Android (debug)`, **Package name** `com.waraqa.app`, paste the **SHA-1**.
3. **Show advanced settings** → tick **Enable custom URI scheme** → **Yes** → **Create**.
   (After signing in, the browser sends the phone back to the app through
   `com.waraqa.app:/oauth2redirect`. Google switches this off by default for new Android
   clients and prefers its own Android library; Waraqa uses the browser instead, see ADR 0014.)
4. Copy this client's **Client ID**.

## 5. Put them in the app

The values go in a file that stays on your computer and never goes into Git. Copy the template
and fill it in:

```powershell
Copy-Item apps/client/src-tauri/.env.example apps/client/src-tauri/.env
```

```
WARAQA_GOOGLE_DESKTOP_CLIENT_ID=<Windows client ID>
WARAQA_GOOGLE_DESKTOP_CLIENT_SECRET=<Windows client secret>
WARAQA_GOOGLE_ANDROID_CLIENT_ID=<Android client ID>
```

Then restart `pnpm tauri dev` (and rebuild the APK for the phone). In the app: **Settings →
Google Drive sync → Sign in with Google**. The values are baked into the app when it's built, so
a build made without `.env` still runs, but its sign-in says sync isn't set up.

Why a separate file: GitHub scans pushed code for anything that looks like a secret and emails
you about it. For an installed app the client secret isn't truly secret (anyone can read it out
of the `.exe`), but keeping it out of the repository avoids those alerts and lets you change it
without a code change. Keep a copy of `.env` somewhere safe (e.g. your password manager).

**Changing the secret** (for example after it was pushed to GitHub): open the Windows client in
Google Cloud → **Add secret**, put the new one in `.env`, rebuild, check that sign-in works, then
**Disable** and delete the old secret. Devices that are already signed in keep working after a
rebuild with the new secret.

## Signing in

- The browser shows Google's sign-in, then a page saying what Waraqa may do: *see, create and
  delete its own configuration data in your Google Drive*. That's the hidden app folder only;
  Waraqa can't see your other files.
- If Google shows **"Google hasn't verified this app"**, click **Advanced → Go to Waraqa**. It's
  your own app, so that's expected.

## Removing access

- On one device: **Settings → Google Drive sync → Sign out**.
- Everywhere: <https://myaccount.google.com/connections> → Waraqa → **Delete all connections**.
  Every device then has to sign in again.
- The synced data is in Waraqa's hidden folder in your Drive. To delete it: Google Drive on the
  web → ⚙ **Settings → Manage apps → Waraqa → Options → Delete hidden app data**. That only
  deletes the cloud copy; each device still has its own notes and uploads them again.
