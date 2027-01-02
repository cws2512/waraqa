# Patch: Android APK build without the debug-key fallback

> **Applied in Memoa 2.1.1:** `.github/workflows/android-apk.yml` now has this change (with the
> default label `2.1.1` and a `workflow_call` trigger for `release.yml`). This page stays as the
> record of why; there is nothing left to paste.

Memoa 2.0.4, item 2 of instruction 20270102-001. **This PR doesn't change
`.github/workflows/android-apk.yml`** (the GitHub App may not edit workflows, and workflow changes
are the owner's to make). This page holds the exact change, ready to paste.

## Why

Today, when the secrets `ANDROID_KEYSTORE_BASE64` or `ANDROID_KEYSTORE_PASSWORD` are missing, the
workflow quietly makes a throwaway debug key and builds a debug APK. That APK:

- can't be installed over the real app: Android refuses an update signed with another key, so the
  user would have to uninstall first, which deletes notes kept *on this device only* and the local
  history;
- signs in with a different SHA-1, which the Google Android OAuth client doesn't know, so sign-in fails.

After the change, a missing secret **stops the build with a clear error** (exit 1), and the APK is
always release-signed. The workflow's default `memoa_version` is also moved to `2.0.4`.

## How to apply (GitHub website, about 2 minutes)

1. Open `https://github.com/cws2512/waraqa/blob/main/.github/workflows/android-apk.yml`.
2. Click the pencil (**Edit this file**), select everything (`Ctrl+A`) and delete it.
3. Paste the whole file below, then **Commit changes…** → commit directly to `main` (or a branch and
   a pull request, if you prefer to review it there).
4. Check once: **Settings → Secrets and variables → Actions** lists `ANDROID_KEYSTORE_BASE64`,
   `ANDROID_KEYSTORE_PASSWORD` (and, if your key alias isn't `upload`, `ANDROID_KEYSTORE_ALIAS`).

The Windows installer workflow (`windows-installer.yml`) has the same default label: change its
`default: "2.0.2"` to `"2.0.4"` if you want builds without a typed version to be named 2.0.4. Until
then, type `2.0.4` in the **memoa_version** box when you start a build by hand.

## The change

```diff
--- a/.github/workflows/android-apk.yml
+++ b/.github/workflows/android-apk.yml
@@ -6,7 +6,7 @@
       memoa_version:
         description: "Memoa version label for output filename"
         required: false
-        default: "2.0.2"
+        default: "2.0.4"
         type: string
 
 permissions:
@@ -50,33 +50,30 @@
         with:
           workspaces: apps/client/src-tauri
 
-      - name: Configure signing keystore (release if secret set, else debug)
+      # Release signing only. Without the keystore secrets the build stops here: an APK signed with a
+      # throwaway debug key can't update the installed app (Android refuses another signature), and
+      # users who installed it would have to uninstall, losing notes kept on this device only.
+      - name: Configure signing keystore (release only, no debug fallback)
         id: sign
         env:
           KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
           KEYSTORE_PASS: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
           KEYSTORE_ALIAS: ${{ secrets.ANDROID_KEYSTORE_ALIAS }}
         run: |
-          if [ -n "$KEYSTORE_B64" ] && [ -n "$KEYSTORE_PASS" ]; then
-            echo "$KEYSTORE_B64" | base64 -d > "$HOME/waraqa-upload.jks"
-            ALIAS="${KEYSTORE_ALIAS:-upload}"
-            cat > apps/client/src-tauri/gen/android/keystore.properties <<EOF
+          if [ -z "$KEYSTORE_B64" ] || [ -z "$KEYSTORE_PASS" ]; then
+            echo "::error::Release keystore secrets are missing (ANDROID_KEYSTORE_BASE64 and/or ANDROID_KEYSTORE_PASSWORD). Stopping instead of signing with a debug key."
+            exit 1
+          fi
+          echo "$KEYSTORE_B64" | base64 -d > "$HOME/waraqa-upload.jks"
+          ALIAS="${KEYSTORE_ALIAS:-upload}"
+          cat > apps/client/src-tauri/gen/android/keystore.properties <<EOF
           password=$KEYSTORE_PASS
           keyAlias=$ALIAS
           storeFile=$HOME/waraqa-upload.jks
           EOF
-            echo "mode=release" >> "$GITHUB_OUTPUT"
-            echo "=== RELEASE KEYSTORE SHA-1 ==="
-            keytool -list -v -keystore "$HOME/waraqa-upload.jks" -alias "$ALIAS" -storepass "$KEYSTORE_PASS" | grep "SHA1:" || true
-          else
-            mkdir -p "$HOME/.android"
-            if [ ! -f "$HOME/.android/debug.keystore" ]; then
-              keytool -genkey -v -keystore "$HOME/.android/debug.keystore" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
-            fi
-            echo "mode=debug" >> "$GITHUB_OUTPUT"
-            echo "=== DEBUG KEYSTORE SHA-1 ==="
-            keytool -list -v -keystore "$HOME/.android/debug.keystore" -alias androiddebugkey -storepass android | grep "SHA1:" || true
-          fi
+          echo "mode=release" >> "$GITHUB_OUTPUT"
+          echo "=== RELEASE KEYSTORE SHA-1 ==="
+          keytool -list -v -keystore "$HOME/waraqa-upload.jks" -alias "$ALIAS" -storepass "$KEYSTORE_PASS" | grep "SHA1:" || true
 
       - run: pnpm install --frozen-lockfile
         working-directory: apps/client
@@ -87,12 +84,7 @@
           WARAQA_GOOGLE_DESKTOP_CLIENT_ID: ${{ secrets.WARAQA_GOOGLE_DESKTOP_CLIENT_ID }}
           WARAQA_GOOGLE_DESKTOP_CLIENT_SECRET: ${{ secrets.WARAQA_GOOGLE_DESKTOP_CLIENT_SECRET }}
           WARAQA_GOOGLE_ANDROID_CLIENT_ID: ${{ secrets.WARAQA_GOOGLE_ANDROID_CLIENT_ID }}
-        run: |
-          if [ "${{ steps.sign.outputs.mode }}" = "release" ]; then
-            pnpm tauri android build --apk --target aarch64
-          else
-            pnpm tauri android build --apk --target aarch64 --debug
-          fi
+        run: pnpm tauri android build --apk --target aarch64
 
       # Names the APK and the artifact after the Memoa version: the workflow_dispatch input
       # when given, otherwise the tag without its leading "v", otherwise the default.
@@ -110,11 +102,11 @@
             VER="${REF_NAME#v}"
           fi
           if [ -z "$VER" ]; then
-            VER="2.0.2"
+            VER="2.0.4"
           fi
           VER="$(printf '%s' "$VER" | tr -cd 'A-Za-z0-9._-')"
           if [ -z "$VER" ]; then
-            VER="2.0.2"
+            VER="2.0.4"
           fi
           APK_DIR="apps/client/src-tauri/gen/android/app/build/outputs/apk"
           APK="$(find "$APK_DIR" -type f -name '*.apk' | grep -E "/(${SIGN_MODE:-release})/" | sort | head -n 1 || true)"
```

## The whole file after the change

```yaml
name: Android APK

on:
  workflow_dispatch:
    inputs:
      memoa_version:
        description: "Memoa version label for output filename"
        required: false
        default: "2.0.4"
        type: string

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 12

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
          cache-dependency-path: apps/client/pnpm-lock.yaml

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      
      - name: Install Android SDK & NDK
        run: |
          export PATH="$(ls -d "$ANDROID_HOME"/cmdline-tools/*/bin | sort -V | tail -n 1):$PATH"
          yes | sdkmanager --licenses >/dev/null 2>&1 || true
          sdkmanager "platforms;android-37" "build-tools;36.0.0" "ndk;28.2.13676358" "platform-tools" || sdkmanager "platforms;android-36" "build-tools;36.0.0" "ndk;28.2.13676358" "platform-tools"
          NDK_VER=$(ls "$ANDROID_HOME/ndk" | sort -V | tail -n 1)
          echo "NDK_HOME=$ANDROID_HOME/ndk/$NDK_VER" >> "$GITHUB_ENV"

      - uses: dtolnay/rust-toolchain@stable
        with:
          targets: aarch64-linux-android

      - uses: swatinem/rust-cache@v2
        with:
          workspaces: apps/client/src-tauri

      # Release signing only. Without the keystore secrets the build stops here: an APK signed with a
      # throwaway debug key can't update the installed app (Android refuses another signature), and
      # users who installed it would have to uninstall, losing notes kept on this device only.
      - name: Configure signing keystore (release only, no debug fallback)
        id: sign
        env:
          KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          KEYSTORE_PASS: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          KEYSTORE_ALIAS: ${{ secrets.ANDROID_KEYSTORE_ALIAS }}
        run: |
          if [ -z "$KEYSTORE_B64" ] || [ -z "$KEYSTORE_PASS" ]; then
            echo "::error::Release keystore secrets are missing (ANDROID_KEYSTORE_BASE64 and/or ANDROID_KEYSTORE_PASSWORD). Stopping instead of signing with a debug key."
            exit 1
          fi
          echo "$KEYSTORE_B64" | base64 -d > "$HOME/waraqa-upload.jks"
          ALIAS="${KEYSTORE_ALIAS:-upload}"
          cat > apps/client/src-tauri/gen/android/keystore.properties <<EOF
          password=$KEYSTORE_PASS
          keyAlias=$ALIAS
          storeFile=$HOME/waraqa-upload.jks
          EOF
          echo "mode=release" >> "$GITHUB_OUTPUT"
          echo "=== RELEASE KEYSTORE SHA-1 ==="
          keytool -list -v -keystore "$HOME/waraqa-upload.jks" -alias "$ALIAS" -storepass "$KEYSTORE_PASS" | grep "SHA1:" || true

      - run: pnpm install --frozen-lockfile
        working-directory: apps/client

      - name: Build Android APK (aarch64)
        working-directory: apps/client
        env:
          WARAQA_GOOGLE_DESKTOP_CLIENT_ID: ${{ secrets.WARAQA_GOOGLE_DESKTOP_CLIENT_ID }}
          WARAQA_GOOGLE_DESKTOP_CLIENT_SECRET: ${{ secrets.WARAQA_GOOGLE_DESKTOP_CLIENT_SECRET }}
          WARAQA_GOOGLE_ANDROID_CLIENT_ID: ${{ secrets.WARAQA_GOOGLE_ANDROID_CLIENT_ID }}
        run: pnpm tauri android build --apk --target aarch64

      # Names the APK and the artifact after the Memoa version: the workflow_dispatch input
      # when given, otherwise the tag without its leading "v", otherwise the default.
      - name: Name the APK with the Memoa version
        id: name
        shell: bash
        env:
          INPUT_VERSION: ${{ github.event.inputs.memoa_version }}
          REF_TYPE: ${{ github.ref_type }}
          REF_NAME: ${{ github.ref_name }}
          SIGN_MODE: ${{ steps.sign.outputs.mode }}
        run: |
          VER="${INPUT_VERSION:-}"
          if [ -z "$VER" ] && [ "$REF_TYPE" = "tag" ]; then
            VER="${REF_NAME#v}"
          fi
          if [ -z "$VER" ]; then
            VER="2.0.4"
          fi
          VER="$(printf '%s' "$VER" | tr -cd 'A-Za-z0-9._-')"
          if [ -z "$VER" ]; then
            VER="2.0.4"
          fi
          APK_DIR="apps/client/src-tauri/gen/android/app/build/outputs/apk"
          APK="$(find "$APK_DIR" -type f -name '*.apk' | grep -E "/(${SIGN_MODE:-release})/" | sort | head -n 1 || true)"
          if [ -z "$APK" ]; then
            APK="$(find "$APK_DIR" -type f -name '*.apk' | sort | head -n 1 || true)"
          fi
          if [ -z "$APK" ]; then
            echo "No APK was found under $APK_DIR" >&2
            exit 1
          fi
          mkdir -p dist-artifact
          cp "$APK" "dist-artifact/Memoa-${VER}-Android.apk"
          echo "ver=$VER" >> "$GITHUB_OUTPUT"

      - uses: actions/upload-artifact@v4
        with:
          name: Memoa-${{ steps.name.outputs.ver }}-Android
          path: dist-artifact/Memoa-*.apk
```
