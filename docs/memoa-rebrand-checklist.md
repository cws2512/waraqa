# Memoa rebrand checklist (cws2512/waraqa → cws2512/memoa)

What Memoa 2.0 already did in the code, and what still needs a person, in the order to do it.
Nothing here changes how existing installs, backups or sync work.

## Never change (compatibility)

| Kept as is | Why |
|---|---|
| `com.waraqa.app` (Tauri `identifier`, Android package) | A new one is a different app: Android wouldn't update over it, and Windows data folders would move |
| OAuth redirects (`com.waraqa.app:/oauth2redirect`, the Windows loopback) and the Google OAuth clients | Sign-in breaks otherwise |
| `waraqa://note/` links | Links already pasted into notes keep working |
| `productName: "Waraqa"` | The Windows install folder, the `.exe` and the installer's name (`Waraqa_x.y.z_x64-setup.exe`) follow it; changing it makes a second app beside the first |
| Keyring entry names (`Waraqa Google`, …) | Existing sign-ins and the encryption key are found by these names |
| Backup format (`app: "waraqa"`, `version: 1`) and the `waraqa-YYYY-MM-DD.json` daily backups | Older backups still import, and older versions read new ones |
| Data paths (`%APPDATA%`, `%LOCALAPPDATA%` folders, `notes.db`) | Users' notes live there |
| `LICENSE` and its MIT notice for aaltatan/waraqa | Required by the license |
| The Android release signing key | Updates only install over an APK signed with the same key |

## Done in Memoa 2.0

- What users see is called Memoa: window titles, the tray, the Android app label, the UI text (en, ko, ar), the README and the user guide pages (`docs/guide/`, `docs/user-guide.md`).
- New app icon (`apps/client/src-tauri/icons/app-icon.svg`, a warm yellow memo on orange), with every Windows size and the Android launcher icons made from it (`pnpm tauri icon`).
- README (Korean and English) explains how to add screenshots made with demo data only.

## Done in Memoa 2.0.4

- One version number everywhere: `package.json`, `tauri.conf.json` and `Cargo.toml` say `2.0.4`, so
  the About screen, the installer's details and the build artifacts agree (the installer file keeps
  the `Waraqa_` name, see above). On Android the version code goes up with it (2.0.4 → 2000004), so
  the new APK installs over the old one as usual.
- The user guide's install steps point at this fork's releases (`cws2512/waraqa`), name the Android
  file as the build names it (`Memoa-<version>-Android.apk`), and no longer offer the original app's
  winget command as Memoa's.
- The Android release-signing change (item 7 below) is written out, ready to paste:
  [patches/android-apk-no-debug-fallback.md](patches/android-apk-no-debug-fallback.md).
- `CHANGELOG.md` has a Memoa section on top; the original project's versions stay below it.

## Done in Memoa 2.1.1

- Version 2.1.1 in `package.json`, `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`.
- The docs website pages (`docs/_config.yml`, `docs/index.md`, `docs/privacy.md`) describe Memoa and
  link this fork (`cws2512/waraqa` Releases and Issues; the site's own links assume GitHub Pages at
  `https://cws2512.github.io/waraqa/`).
- The `winget.yml` workflow (which submitted `aaltatan.Waraqa`) is removed.
- The Android workflow signs release builds only (the patch below is applied).
- `README.md` (Korean) and `README.en.md` (English), `SECURITY.md`, `THIRD_PARTY_NOTICES.txt`, and a
  `v*` tag → draft Release workflow (`release.yml`).
- The FAQ's bug-report link points at this fork's Issues.

## Still to do by hand

1. **Rename the GitHub repository** (Settings → General → Repository name → `memoa`). GitHub redirects the old address, but update links anyway:
   - README links to `cws2512/waraqa/releases`.
   - Git remotes on each PC: `git remote set-url origin https://github.com/cws2512/memoa.git`.
   - Any notes of your own (outside this repository) that name `cws2512/waraqa`.
2. **Repository secrets move with the rename**, but check they are still there: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEYSTORE_ALIAS`, `WARAQA_GOOGLE_*`. Their names can stay (the workflows use them).
3. **Google Cloud OAuth consent screen:** the app name shown at sign-in and in Google account → Third-party apps is set there; change it to Memoa if wanted (no new verification is needed for a name change in most cases, but Google may review it). Don't change the client IDs.
4. **The docs website:** the pages were rewritten for Memoa in 2.1.1. Still by hand: turn on GitHub
   Pages for the fork (Settings → Pages → main branch, `/docs`), then put
   `https://cws2512.github.io/waraqa/privacy.html` in the OAuth consent screen's privacy policy link
   (the URL there must match the published page).
5. **winget:** `winget install aaltatan.Waraqa` installs the original app, not Memoa. The workflow
   that submitted to `aaltatan.Waraqa` was removed in 2.1.1; a Memoa listing would need its own
   package id (for example `cws2512.Memoa`).
6. **Code signing (SignPath)** is set up for the original project's slug (`windows-installer.yml`); Memoa needs its own application there, or ship unsigned as now.
7. ~~**Android release signing**~~ (done in 2.1.1: the workflow from
   [patches/android-apk-no-debug-fallback.md](patches/android-apk-no-debug-fallback.md) is applied).
   Still check that the keystore secrets are set, or every Android build stops.
8. **Screenshots:** take them with demo data and turn on the README table.
9. ~~CHANGELOG.md Memoa section~~ (done in 2.0.4).
10. **Bug reports and security reports:** the links now point at this fork (2.1.1). Turn on
    **Issues** (Settings → General → Features → Issues) and **Private vulnerability reporting**
    (Settings → Code security → Private vulnerability reporting → Enable), which `SECURITY.md` relies on.
11. **Google Cloud, for the AI mirror folder (2.0.4):** add the `drive.file` scope to the OAuth
    consent screen's data access list (see [google-drive-setup.md](google-drive-setup.md)).
