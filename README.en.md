<img src="apps/client/src-tauri/icons/128x128.png" alt="" width="64" align="right">

# Memoa

**[한국어](./README.md) · English**

Sticky notes that float on your Windows desktop and sync to your Android phone through your own
Google Drive. No server to run, works without signing in and fully offline, in Korean, English and
Arabic.

> Memoa is an independently maintained open-source fork of [Waraqa](https://github.com/aaltatan/waraqa)
> (MIT). The original project's MIT copyright and permission notice stays in [LICENSE](LICENSE).
>
> Memoa is an independently maintained open-source fork based on Waraqa. It is not an official
> version of, or affiliated with or sponsored by, any other notes product, including SMY Soft's S Memo.

### Screenshots
There are no screenshots yet. When adding them, use **synthetic demo data only** (no real notes,
accounts, email or names), save them in `docs/assets/screenshots/` as `demo-desktop.png` (3 or 4
desktop notes and one open title box), `demo-manager.png` (the Notes Manager with a group tree) and
`demo-android.png` (the Android list), about 1280 px wide, as PNG, then turn on the table hidden in
this README's source.

<!-- Screenshot table: turn it on once the three files above exist.
| Windows desktop | Notes Manager | Android |
|---|---|---|
| ![](docs/assets/screenshots/demo-desktop.png) | ![](docs/assets/screenshots/demo-manager.png) | ![](docs/assets/screenshots/demo-android.png) |
-->

## Get going in 3 minutes

1. **Local first: install and start writing.** The first start doesn't ask you to sign in. Notes
   are saved on your device first, and everything works without an account.
2. **Google Drive sync (optional).** When you want the same notes on another device:
   **Settings → Google Drive sync → Sign in**, then sign in with the same account there.
3. **AI features (optional, off by default).** Turn them on in Settings only if you want them, after
   agreeing to what they do.
   - **Mirror = read:** a plain-text copy of your notes in your Drive for outside AI tools to read.
   - **Request sheet = write:** outside AI tools ask for edits, which are applied **only after you
     approve each one**.

## Features
- **Desktop notes**: every note is its own window, with color, font, transparency, always on top, roll-up and magnetic snapping.
- **Global hotkeys**: Memoa's own set or a set for quick sticky-note work (quick notes, roll-up, grid arrangement), every key changeable.
- **Quick Inbox** (1.1): `Ctrl+Alt+I`, type a line, Enter saves it to your chosen Inbox group. It never reads the clipboard.
- **Grid arrangement with Undo** (1.1): Tray → Open windows → Arrange in a grid. Only the notes shown on the screen under the mouse move, and one click puts them back.
- **Title box** (2.0): right-click a note's title bar for the title itself (Enter saves, Esc cancels, safe while typing Korean) and its colors, right under the title bar. Windows' formatting bar no longer has a color button.
- **Top-right roll-up** (2.0.2): rolling up and unrolling both keep the note's top-right corner still, so a note at the right edge stays there and grows to the left; it is moved inside when it would leave the screen (any monitor, any scaling).
- **Title-only rolled notes** (2.0.2): a rolled-up note's title bar shows the title and no buttons or icons.
- **Vivid colors** (2.0.2): the standard and bright palettes are clearly more saturated, like sticky notes (same color names, white and gray kept, text contrast at WCAG AA 4.5:1 or more).
- **Groups inside groups** (2.0): subgroups that fold and unfold, in the Notes Manager and on Android; existing groups, backups and sync stay compatible.
- **Android**: colored cards, a full-screen editor, a home-screen widget and Share → Memoa.
- **Everywhere**: rich text, checklists, tables with sums, pictures, groups, tags, archive, trash, reminders, version history.

## What changed from Waraqa
- Memoa name and branding (the internal ID `com.waraqa.app`, the `waraqa://note/` links and the backup format stay the same, so backups remain compatible).
- Korean UI and Korean work templates, a hotkey preset for quick sticky-note work, Recent notes (`Ctrl+Alt+O`).
- A slimmer title bar with rename and color, Esc to roll up, new note beside the current one, a table button, external links.
- Android white paper and card stripe, tray commands for all open windows.
- AI features (optional): a `127.0.0.1` endpoint for an AI tool on this PC (off by default, token required), and a Google Drive `Memoa_AI_Bridge` mirror folder and edit request sheet for outside AI tools (**both off by default since 2.1.1**, turned on after a consent step, edits applied after approval, separate from sync).
- Full list: [CHANGELOG.md](CHANGELOG.md). AI features: [docs/ai-interface.md](docs/ai-interface.md) and [docs/ai-request-sheet.md](docs/ai-request-sheet.md); getting ready to rename the repository: [docs/memoa-rebrand-checklist.md](docs/memoa-rebrand-checklist.md).

## Install and update
The installers are on [Releases](https://github.com/cws2512/waraqa/releases/latest), with
`SHA256SUMS.txt` to check your download.

**Windows 10/11**
1. Download `Memoa-2.1.1-Windows.exe` (the number follows the version).
2. Run it. The app isn't code-signed, so **SmartScreen** may warn ("Windows protected your PC"):
   click **More info → Run anyway**. The installer shows the MIT license.
3. Check the file (optional): in PowerShell, `Get-FileHash .\Memoa-2.1.1-Windows.exe -Algorithm SHA256`
   should match `SHA256SUMS.txt`.
4. **Updating**: run the newer installer; notes and settings are kept. There is no auto-update yet.

**Android 7.0+ (API 24)**
1. Download `Memoa-2.1.1-Android.apk` on the phone.
2. The first time, **allow "Install unknown apps"** for the app you open it with (browser or Files).
   Play Protect may warn.
3. **Updating**: install the newer `.apk` over the old one (it must be signed with the same key;
   uninstalling first deletes notes kept on this device only), then open the app once.

> ⚠️ **After updating to 2.1.1**: the AI mirror and the AI edit request sheet are now off by default.
> On a device where you never turned them on yourself, they are now off. To keep using them, turn
> them on in **Settings → Google Drive sync** and agree to what they do.

## Google Drive sync
1. **Settings → Google Drive sync → Sign in**, pick your account and allow access.
2. Sign in with the same account on your other devices.
- Sync uses only Memoa's own hidden app folder (`drive.appdata`). If you turn on the optional AI
  mirror, Memoa also works with the `Memoa_AI_Bridge` folder and the files it made there
  (`drive.file`). It never sees your other Drive files and never asks for your whole Drive.
- Where a note sits on each desktop stays on that device.
- Building your own release needs a Google Cloud project and OAuth clients: [docs/google-drive-setup.md](docs/google-drive-setup.md).

## AI features (optional, off by default)
- **All off by default.** Each turns on only after a consent panel that says what is stored where,
  and you tap **Agree and turn on**.
- **Mirror (read):** a **plain-text copy** of your notes (`notes.json`) in the `Memoa_AI_Bridge`
  folder of your Drive, for outside AI tools you allow. **It isn't encrypted, even with end-to-end
  encryption (E2EE) on.** Turning it off stops uploads at once; files already made stay until you
  remove them in Settings or in Drive.
- **Request sheet (write):** when an outside AI tool adds an edit request to the `Memoa_AI_Requests`
  sheet, it shows under **Waiting for approval** in Settings with a before → after preview, and the
  note changes **only when you tap Apply**. You can turn on "Apply without approval", but moving a
  note to the trash and replacing its whole text still wait for you. Requests not decided within 7
  days expire.
- **AI assistant on this PC** (Windows): on `127.0.0.1` only, with a token.

## Security and privacy
- No server of ours: notes live on your devices and in your own Google Drive. Details: [privacy policy](docs/privacy.md).
- Sign-in tokens are kept in the OS secure store (Windows Credential Manager, Android Keystore).
- Optional end-to-end encryption (XChaCha20-Poly1305, key from your passphrase with Argon2id): the
  sync folder only gets ciphertext (the AI mirror copy is the exception). A forgotten passphrase
  can't be recovered.
- The clipboard is read only when you choose "New note from clipboard". Quick Inbox never reads it.
- No ads, analytics or tracking.
- **Security issues**: report them privately through GitHub (**Security tab → Report a
  vulnerability**), not in public issues: [SECURITY.md](SECURITY.md).
- **Bugs and questions**: [GitHub Issues](https://github.com/cws2512/waraqa/issues). Don't post real
  notes, account details or tokens.

## Documentation and building from source
- The full user guide: [docs/user-guide.md](docs/user-guide.md).
- Set up a PC once with [Developer setup](docs/developer-setup.md), then in `apps/client` run
  `pnpm install` and `pnpm tauri dev`. Checks before committing: `pnpm test; pnpm lint; pnpm typecheck`.
- Installers: [Build the Windows app](docs/install-desktop.md), [Build the Android app](docs/install-android.md); releases: [development workflow](docs/development-workflow.md#releases).
- Every doc, in reading order, and how things are built: [docs/index.md](docs/index.md) and [CLAUDE.md](CLAUDE.md).

## License
MIT. The original [aaltatan/waraqa](https://github.com/aaltatan/waraqa) copyright and permission
notice is in [LICENSE](LICENSE); Memoa's changes are released under the same terms. The bundled
fonts' licenses (JetBrains Mono, MesloLGM Nerd Font) are in
[THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt), and in the app under **Settings → Open-source
licenses**.
