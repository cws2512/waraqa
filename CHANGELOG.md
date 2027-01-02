# Changelog

What changed in each version, newest first: Memoa (this fork, downloads on its
[Releases page](https://github.com/cws2512/waraqa/releases)) on top, the original Waraqa's versions
below ([their releases](https://github.com/aaltatan/waraqa/releases)).

## Memoa 2.1.1

**The first public release of Memoa.** 2.1.0 was never published as a GitHub Release, so this is the
first version with downloads on the [Releases page](https://github.com/cws2512/waraqa/releases):
`Memoa-2.1.1-Windows.exe` and `Memoa-2.1.1-Android.apk`, with `SHA256SUMS.txt` to check them
(PowerShell: `Get-FileHash .\Memoa-2.1.1-Windows.exe -Algorithm SHA256`), `LICENSE.txt` and
`THIRD_PARTY_NOTICES.txt`. Windows may show a SmartScreen warning for this unsigned open-source
app: **More info → Run anyway**.

> ⚠️ **After updating, the AI mirror and the AI edit request sheet are off unless you had turned
> them on yourself.** To keep using them, turn them on again in Settings → Google Drive sync and
> agree to what they do. Edits from the request sheet now wait for your approval.

### Changed

- **AI mirror folder off by default** (it was on in 2.0.4–2.1.0). Ticking it opens a consent panel:
  a plain-text copy (`notes.json`) of the notes in the ordinary Drive folder `Memoa_AI_Bridge` that
  outside AI tools you allow can read; not encrypted even with end-to-end encryption on; turning it
  off doesn't delete files already made. It turns on only after **Agree and turn on**. Saved
  settings aren't rewritten: a device that had it on keeps it.
- **AI edit request sheet off by default on Windows too**, with its own consent panel.
- **Approval before writing:** a valid request no longer changes a note by itself. It waits under
  **Waiting for approval** (at most 20 on a device, kept across restarts) with what it asks, the
  name the AI tool gave (not verified), the note and a before → after preview; **Apply** makes the
  change like your own edit (refused as `conflict` if the note changed since), **Reject** leaves the
  note and writes `user_rejected` in the row. Requests nobody decides within 7 days expire
  (`expired`). **Apply without approval** (off by default, with a warning) applies new notes and
  added text automatically again; moving to the trash and replacing a note's whole text still wait.
- Settings texts for the AI features name no particular assistant.

### Added

- **Settings → Open-source licenses**: the MIT license and the bundled fonts' licenses
  (`THIRD_PARTY_NOTICES.txt`: JetBrains Mono under the SIL Open Font License 1.1, MesloLGM Nerd Font
  under Apache 2.0 with the Bitstream Vera, Arev and Nerd Fonts notices). The Windows installer
  shows the MIT license.
- `SECURITY.md`: how to report a security problem privately (Security tab → Report a
  vulnerability).
- Release automation: a `v*` tag builds both apps and makes a **draft** Release with the files
  above; a person publishes it.

### Fixed and cleaned up

- The Android build no longer falls back to a debug key when the signing secrets are missing: it
  stops with an error, so every APK can update the installed app.
- Removed the winget workflow, which would have submitted the original `aaltatan.Waraqa` package.
- The privacy policy, README (now Korean `README.md` and English `README.en.md`), docs site links
  and install steps describe Memoa, its real file names and the new AI defaults. Memoa isn't
  affiliated with other notes products, including SMY Soft's S Memo.

## Memoa 2.1.0

**Turn on the Google Sheets API once** in Memoa's Google Cloud project (console → APIs & Services →
Library → Google Sheets API → Enable) for the new request sheet. No new sign-in permission: it uses
the same `drive.file` access as the mirror folder.

### Added

- **AI edit request sheet** (Settings → Google Drive sync, under the mirror): AI assistants can now
  ask Memoa to *change* notes, not only read them. The mirror makes a Google Sheet,
  `Memoa_AI_Bridge/Memoa_AI_Requests`, with a `requests` tab (one row per request, columns
  `request_id` … `processed_by`) and a `guide` tab; `README.txt` names it and gives its id. About
  once a minute the device set to act on it (Windows on, Android off by default) checks each new
  row with the same rules as the AI assistant on this PC, applies it with the usual note functions
  (saved, synced, kept in the note's history) and writes the outcome in columns K–N only. Operations:
  `create`, `update`, `append` (adds text below the body and keeps its formatting and pictures) and
  `trash` (the trash only, never a permanent delete). Locked notes are read-only, notes in the trash
  or kept on one device are invisible, an edit based on an old version is refused as `conflict`,
  reused request ids, unknown assistants and malformed rows are refused, text is capped at 40 000
  characters, and there are limits per read and per day (trash: 3 a read, 10 a day). A header row
  that changed stops everything until it's put back. With encrypted sync it waits for the mirror's
  plain-text go-ahead. ([docs/ai-request-sheet.md](docs/ai-request-sheet.md))
- The AI assistant on this PC (127.0.0.1) also takes `append`.

## Memoa 2.0.4

**Sign in to Google again once** (Settings → Google Drive sync → the mirror's **Sign in again to
allow**) if you want the new AI mirror folder: Memoa now also asks for access to the files it makes
itself. Sync keeps working without it.

### Added

- **Mirror my notes to a Google Drive folder** (Settings → Google Drive sync), on by default: a
  read-only copy of the notes as `notes.json` plus a `README.txt` in an ordinary Drive folder named
  `Memoa_AI_Bridge`, so an AI assistant in the cloud can read them when asked. It uses Google's
  `drive.file` permission (only files Memoa made itself, never the rest of the Drive), leaves out the
  trash, notes kept on this device only and pictures, and is separate from sync: unticking it stops
  uploads at once and changes nothing about syncing. When sync is encrypted, nothing goes up until
  you choose to mirror in plain text. Once off, **Remove the folder from Drive** moves it to Drive's
  trash.
- **AI assistant on this PC** (Windows, Settings): an assistant running on this PC can list, search,
  read, add and change notes over `http://127.0.0.1:<port>/v1/request` with a token (Copy token, Make
  a new token). Off by default; only reachable from this PC, refuses web pages, locked notes are
  read-only and "delete" only moves a note to the trash ([docs/ai-interface.md](docs/ai-interface.md)).
- Android: a thin line under the top bar says when a sync takes a while, takes long or failed, or
  when the last one is a few minutes old. Tap it (or pull the list down) to sync now.

### Fixed

- Android could show old notes for minutes after coming back to the app: a sync that was running
  when the phone slept waited out its time limit on a dead connection, and failed attempts while
  waking up stretched the wait further. Coming back (and the network returning) now cuts such a
  round short, forgets the wait and syncs at once; a failed token refresh is tried again after a
  second and a half. If the background sync was running when you opened the app, it now stops at
  its next step instead of holding sync for up to nine minutes.
- Android kept a Google access token as valid for as long as the phone had been asleep, because the
  clock it used stands still during sleep. Expiry now follows the real time.
- Sync could stop for good until the app was restarted if ending a round's turn failed on Android.

### Changed

- The app's version number is now 2.0.4 everywhere (About, installer details, APK).
- The user guide's install steps point at this fork's releases and file names.
- The Android build workflow change that refuses a debug-signed APK is ready to paste:
  [docs/patches/android-apk-no-debug-fallback.md](docs/patches/android-apk-no-debug-fallback.md).

## Memoa 2.0.3 — unreleased

### Changed

- Typing `- `, `* ` or `+ ` at the start of a line no longer turns it into a bullet list: the
  characters stay as plain text. The **Bulleted list** button in the formatting bar and
  `Ctrl+Shift+8` still make a bullet list, and bullet lists already in notes look and work as before.
  `1. ` (numbered list), `[] ` (checklist) and `# ` (heading) still work.

### Fixed

- In the formatting bar, pointing at or clicking the **alignment** button next to **Text color**
  could pick the text color instead (Windows). The text color is now an ordinary button that opens
  the color picker, and the picker's input takes no clicks of its own, so each button answers only
  inside its own box.

## Memoa 2.0.2 — unreleased

### Changed

- Rolling a note up and unrolling it both keep its **top-right corner** still on Windows: it grows to
  the left and shrinks toward its right edge, so a note at the right edge of the screen stays there.
  If growing would take part of it off the screen, it stops at the left edge or moves up above the
  taskbar (any monitor, 100 % to 200 % scaling). Size and place change in one step, without a jump.
- The preset colors are clearly more vivid, like sticky-note paper, in the standard and bright
  palettes (white and gray stay; dark text keeps at least WCAG AA 4.5:1). The Android widget uses the
  same colors.

### Fixed

- A rolled-up note's title bar could still show buttons such as **×** and **+**. It now holds only
  the title: the bar switches before the window shrinks, and stays right even if a step of rolling
  up or unrolling fails or a note was restored rolled up without a saved size.

## Memoa 2.0.1 — unreleased

### Fixed

- A note rolled up at the **right edge** of the screen now unrolls fully inside the screen on
  Windows, also at 125 %, 150 % or 200 % display scaling and when Windows doesn't say which monitor
  the note is on. Rolling it up again takes it back to the right edge.

### Changed

- The title bar is lower (18 px instead of 26 px).
- A rolled-up note is narrower (182 px instead of 260 px) and shows only its title, without buttons.
  Double-click or **Esc** unrolls it; right-click opens the title box.
- A note's border takes a deeper shade of the note's own color instead of a gray line.
- The title box (right-click the title bar) lists every other note command right in the box, in
  place of the **More options…** button.

## Memoa 1.1 — unreleased

### Added

- **Quick Inbox** on Windows: press `Ctrl+Alt+I` anywhere (or tray → **Quick Inbox note**), type one
  line and press `Enter`. It becomes a new note in the group chosen under **Settings → This computer →
  Quick Inbox group**, without opening a window. It never reads the clipboard, works offline, and
  leaves `Enter` and `Esc` to the input method while Korean is being composed. If you already gave
  `Ctrl+Alt+I` to another action, Quick Inbox starts without a key instead of taking it.
- **Arrange in a grid** on Windows: tray → **Open note windows → Arrange in a grid (this screen)**
  lines up the notes shown on the screen under the mouse, inside its free area. Rolled-up, dot, hidden
  and closed notes and other screens stay as they are. **Undo grid arrangement** puts them back.

### Changed

- The README is now in Korean and English, with links to this fork's releases.

## 0.1.25 — 2026-12-31

**On Android, open Waraqa once after updating**, so it can start syncing while it's closed. **On
Windows, tick Start with Windows again** if you use it: this update still turns it off, later ones won't.

### Added

- **Share a picture to Waraqa** on Android: in another app choose **Share → Waraqa**, then pick the
  size and quality. The picture becomes a new note, with any text that came along below it. One
  picture at a time.
- **Android syncs while the app is closed**, about every 15 minutes when it has a network. It sends
  your last edits, brings other devices' changes and updates the home-screen widget. Before, it only
  told you that something had changed.

### Changed

- Windows: double-clicking the tray icon opens the Notes Manager, as one click does, instead of making
  a new note. One click also opens it without the short wait. For a new note, right-click the icon and
  choose **New note**, or press `Ctrl+Alt+N`.

### Fixed

- Typing or pasting right after inserting a picture no longer replaces the picture.
- Windows: updating Waraqa keeps your **Start with Windows** choice, starting with the update after
  this one.
- Android: after you share something to Waraqa, the back button closes what is open instead of leaving
  the app.

## 0.1.24 — 2026-12-31

### Added

- **A key for each table command**, shown next to it in the right-click **Table** menu:
  `Shift+Alt` with an arrow inserts a row or column on that side, `Ctrl+Shift+T` adds a total row,
  `Alt+=` sums the numbers above, `Ctrl+Shift+K` deletes the row, `Shift+Alt+K` the column and
  `Ctrl+Shift+Delete` the table.

## 0.1.23 — 2026-12-30

### Added

- **Table menu** on Windows: right-click a table and open **Table** to insert or delete rows and
  columns, add a total row, or delete the table.
- **Copy cells in a table** with `Ctrl+D` (from the cell above) and `Ctrl+R` (from the cell before),
  as in Excel. Select several cells first to fill them all.

### Fixed

- `Tab` moves to the next table cell again, instead of adding a tab character.
- Windows: a note that stuck to a screen edge or to another note comes free when you drag it slowly.
- Windows: a note's border is easier to grab for resizing.

## 0.1.22 — 2026-12-30

### Changed

- **Edits reach your other devices sooner.** Waraqa uploads half a second after you stop typing, in
  one step, and keeps its connection to Google Drive open between checks. This helps most on slow
  internet. Update all your devices to get the full effect; older versions still sync with this one.
- For two minutes after an edit on any of your devices, Waraqa checks for changes every 3 seconds. If
  you chose to check less than once a minute, that stays as it is.
- A device that was away catches up faster, because it downloads several changes at a time.
- After the internet drops, Waraqa tries again sooner: first after 3 seconds, then less and less often.

## 0.1.21 — 2026-12-28

**Update Waraqa on all your devices before you mark notes with Has placeholders.** If a device you
update later doesn't show the mark, turn it off and on again.

### Added

- **Fill in and copy** (`Alt+C`), for messages, formulas and code you reuse: write the details that
  change as `{{client}}` or `{{city=Damascus}}`, and turn on **Has placeholders** in the note's menu.
  Waraqa then asks for each detail once and copies the finished text, or sends it to WhatsApp (on
  Android, to any app). The note itself doesn't change.
- **Spelling corrections** on Windows: right-click a word with a red underline to pick a correction,
  or **Ignore** it in every note on that computer.
- **Wrap selected text:** select a word and type a quote or bracket to put the pair around it instead
  of replacing it. Choose the characters, or turn it off, in **Settings → Writing**.
- **Add up a table column** with the **Σ** button in the formatting bar.

### Changed

- **Any Google account can sign in** to sync now, and sign-ins no longer expire after 7 days. If you
  signed in before 15 December 2026, sign in once more.
- A device that joins an account takes that account's settings and note templates. To keep the
  device's own templates, export a backup there first.

### Fixed

- A note kept on one device only (**Sync this note** off) is no longer deleted by a change that comes
  from another device.
- Two devices that join an account with the same notes no longer mark every note as edited on both.
- Big uploads and downloads finish on slow internet, also in Android's check while the app is closed.
- Encryption: a change that this device's key can't open no longer stops all later changes from
  arriving, and turning encryption on always replaces the unencrypted snapshot in Google Drive.
- Without internet, signing in says so instead of showing a technical error.
- Android: no more notifications for notes that another device only uploaded again, such as all of
  them when encryption is turned on.
- Android: the back button closes an open dialog first, not the note behind it.

## 0.1.20 — 2026-12-15

**Update Waraqa on all your devices before you add pictures.** Version 0.1.19 and older show a
note with a picture as blank, and typing in it there replaces the note.

### Added

- **Pictures in notes:** the picture button in the formatting bar (on Windows also right-click in
  the text → **Insert image…**), or paste or drop a picture. Choose its size and quality before
  inserting, and drag its corner to resize it. A note holds about 1.5 MB of pictures. Exporting as
  Markdown keeps them.
- **Copy a word in one click:** put backticks around a word, password or command, such as
  `` `my text` ``, then rest the mouse on it (on Android, tap it) and press **Copy**.
- **Double-click a note's border** on Windows to fit it to its text: left or right fits the width,
  top or bottom the height, a corner both.
- **Resize table columns** by dragging the edge between two columns; the width syncs with the note.
- Android: touch and hold the app icon for **New note**, **Find a note** and **Reminders**.

### Fixed

- Android widget: the cards no longer go blank after you swipe past the last note. Swipe down for
  the next note and up for the previous one.

## 0.1.19 — 2026-12-13

### Added

- **Your own order** for notes: choose **My order (drag)** as the sort order, then drag a card onto
  another to put it in that place, or use **Move up** / **Move down** in a card's menu (also on
  Android). The order syncs.
- **Reminders** list, in the Notes Manager's sidebar and Android's **☰** menu: every reminder by
  date, under Overdue, Today, Tomorrow and Later.
- **What changed** in Version history compares an earlier version with the text now, line by line.
  A note edited on two devices at once now marks the lines that differ, too.
- **Links between notes:** type `[[` (or note menu → **Link to a note…**) and pick a note; click the
  link to open it. A note's options list the notes that link to it, under **Linked from**.
- The three **Fit … to text** commands are also in the menu when you right-click a note's text.

### Changed

- **Show / hide all** (`Ctrl+Alt+S`) now also brings back notes you closed with ✕, for the group
  you're showing.
- Android asks to allow notifications after you sign in, not only with the first reminder.

### Fixed

- A note made on another device opens on the Windows desktop without taking the keyboard from what
  you're doing, also after a long time offline or when it's moved into the group you're showing.
- Android: tapping a notification opens its note even when the app was closed, scheduled reminders
  survive a restart of the phone, and reminders finished on another device are cleared.

## 0.1.18 — 2026-12-12

### Added

- **Alignment and line spacing** per paragraph: start, center, end or justify, and spacing 1,
  1.15, 1.5 or 2. On Windows they're in the right-click text menu; the formatting bar's alignment
  button works on both Windows and Android, and Android's bar also has a line-spacing box. They
  sync with the note.
- **Next note** (`Ctrl+Alt+G`): puts the keyboard in the next note on the desktop. It can be
  changed in Settings like the other hotkeys.
- **Send by email** and **Send to WhatsApp** (note menu → Export on Windows): opens your mail app
  or WhatsApp with the note's text filled in.
- **Your own reminder sound:** Settings → Reminder sound → **Sound file (.wav)…** on Windows.
- **16 more note colors**, deeper shades, in the color panel. Rest the mouse on a color to
  preview it on the note before you pick it.
- **Accent color** in Settings: the main buttons and the ring around selected notes can be a
  color instead of black and white.
- **Show the note title** setting: turn it off to show a note's title only when the mouse is over
  it.
- **Fit width to text** (`Alt+Shift+W`) and **Fit width and height to text** (`Alt+Shift+Z`),
  next to Fit height.
- Icons beside the commands in a note's menu, the right-click text menu and the tray menu.

### Changed

- **Rename** and **Note info** open in the middle of the screen instead of inside the note.
- Notes that open together (at start-up, or Show all) no longer take the keyboard from the app
  you're in, and each note window loads a little less code.

## 0.1.17 — 2026-12-10

### Added

- **Merge notes:** select two or more notes (Windows or Android), then **Merge into one note**. The
  first keeps its text and gets each other note's title and text below a line; the others go to
  the trash. **Undo** splits them again.
- **List view** in the Notes Manager: the button after the sort order shows one compact row per
  note instead of cards.
- **Minimize to a dot** (`Alt+M`): a note shrinks to a small round dot of its color; double-click
  it to open the note again.
- **Locate in Notes Manager** (note menu → Window): opens the manager at the note's card.
- **Note info** (`Alt+I`, also on Android): created and edited dates, words and characters, group,
  and the device its last synced change came from.
- **Paper:** dots, lines or a grid behind a note's text (note menu → Paper). It syncs.
- **Note colors** in Settings: Standard, Pastel (softer) or Bright (stronger), in light mode.
- Right-click in a note's text: **Change case** (UPPERCASE, lowercase, Title Case) and **Insert
  symbol** (✓ ✗ → ★ ☐ ☑ and common emoji).
- **Copy as Markdown** (`Alt+Shift+C`) on Windows, and **Share…** on Android, which sends a note's
  text to any app.
- Right-click Waraqa's taskbar icon for **New note** and **Find a note**.
- Settings → This computer: **Reminder sound** (Reminder, Windows default, Alarm, Ringing or
  Silent), **Shadow under notes**, and whether the pin and roll-up buttons show only on hover.

### Changed

- Ticking a checklist item also ticks the items indented under it (unticking unticks them).
- Reminders on Windows now play a sound; before, their notifications were silent. Choose
  **Silent** in Settings to keep them quiet.

## 0.1.16 — 2026-12-09

### Added

- Select several notes at once in the Windows Notes Manager: Ctrl+click, Shift+click for a range,
  or Ctrl+A; Esc clears. The bar above the cards (or a right-click on a selected card) pins,
  moves, archives or trashes them all, like on Android.
- **Lock** a note (Alt+L) so it can't be edited by accident. A lock shows in the title bar, and
  the lock follows the note to your other devices. On Android it's in the note's menu.
- **Insert date and time** (Alt+Shift+D), also on Android.
- **Hide others** (Alt+F3) hides every note on the desktop except this one.
- **Fit to content** (Alt+Shift+F) sets a note's height to fit its text.
- Right-click inside a note's text for cut, copy, paste, **paste as plain text**, select all,
  insert date, **search the web** for the selected words, and bold, italic, underline,
  strikethrough, highlight and clear formatting.
- Double-click the tray icon to make a new note.
- Snooze a reminder for 5, 10 or 30 minutes, 1 hour, or until tomorrow morning.
- Settings → This computer → **Formatting bar**: show it when the note is focused (as before),
  always, or never.

### Changed

- The note menu (**⋯**) is grouped, with submenus for Color, Font, Size, Window, Checklist and
  Export, and shows each command's shortcut.
- Notes look calmer: the pin and roll-up buttons show only when the mouse is over the note (or
  while they're on), and each note has a soft shadow.

## 0.1.15 — 2026-12-09

### Added

- Select several notes at once on Android: touch and hold a card, then tap more cards (or
  **Select all**). **⋮** in the top bar pins them, moves them to a group, archives them or moves
  them to the trash; in the Trash it restores them or deletes them forever. **Undo** brings back
  the whole batch.

### Changed

- On Android a note's menu (Open, Pin, Duplicate, Archive, Move to trash) now opens from the
  **⋮** button on its card, since touch and hold now selects.

## 0.1.14 — 2026-12-08

### Changed

- The Android home-screen widget is a stack of cards again: swipe the top card up or down to go
  through your notes. The group badge, **+** and the note number (such as 3 / 12) stay; the
  tilted paper and the **‹ ›** edges are gone. Widgets can't be swiped sideways, because the
  home screen uses that to change pages.

### Fixed

- Tapping a note on the widget opens it for editing, instead of only opening the app.
- Sharing text to Waraqa, or tapping the widget, while the app isn't running now opens the note
  instead of leaving you on the list.

## 0.1.13 — 2026-12-08

### Changed

- The Android home-screen widget shows one note at a time on a full sheet of paper, lying on the
  next note's paper (tilted underneath, in that note's color).
- Tap the **‹** or **›** edge of the paper to go to the previous or next note: the top sheet
  slides off the pile and the paper underneath rises into its place. Tap the middle to open the
  note.
- The widget shows which note you're on (such as 3 / 12) and a badge with the group's name (or
  **All notes**).

### Fixed

- The widget remembers which note it was showing after the phone restarts.
- After an app update, the widget's buttons work again as soon as you've opened the app once.

## 0.1.12 — 2026-12-08

### Changed

- A new look for the Android home-screen widget: your notes sit on a pair of slightly tilted dark
  green boards, like a note pinned to a mount.

## 0.1.11 — 2026-12-08

### Fixed

- The Android app crashed as soon as it opened in 0.1.10.

## 0.1.10 — 2026-12-08

### Added

- Keep a note on one device only: untick **Sync this note** in the note's menu. It then never
  goes to Google Drive, and your other devices remove their copy.
- A note created on another device opens on your desktop by itself, if it belongs to the group
  you're showing.
- Notifications on Windows and Android when another device adds or edits a note while you aren't
  using Waraqa. On Android they come even when the app is closed (it checks about every 15
  minutes). Turn them off in Settings → Google Drive sync.
- **Check for changes every**: choose how often to look for other devices' changes, from 5
  seconds to 5 minutes (the default is now 10 seconds instead of 30).

### Changed

- A sync check with nothing new is now a single tiny request, so checking often costs little
  data or battery.
- The Android widget catches up more reliably after you leave the app.

## 0.1.9 — 2026-12-07

### Added

- Undo and redo buttons in a note's formatting bar.
- Undo for note changes (color, font, group, pin, title, trash, archive, new and duplicate) with
  Ctrl+Z and Ctrl+Y when the cursor isn't in the text.
- An "Undo" notice after moving a note to the trash or the archive, in the Notes Manager and on
  Android.

### Changed

- Faster with many notes: typing no longer makes the Notes Manager and the Android list reload
  every note, search only re-reads changed notes, and an idle sync round no longer reads all
  your notes.
- A change synced from another device reloads only the note windows it affects.

### Fixed

- A note body arriving from sync no longer ends up in the editor's undo history.

## 0.1.8 — 2026-12-06

### Added

- Android: a home-screen widget that shows the open group's notes as a stack you can swipe, with
  a + button for a new note.
- Android: touch and hold a note card to open its menu.

### Changed

- Clearer empty states, bigger touch targets on phones, and slimmer scrollbars.
- Windows: the font and size pickers in a note's toolbar are now plain text buttons like the rest
  of the row.

### Fixed

- Checkboxes and dropdowns look the same on Windows and Android.

## 0.1.7 — 2026-12-06

### Added

- Sync runs when a window gets focus, when Android leaves the app, before quitting, and when the
  device is back online.
- Android: pull the note list down to sync now.
- A conflict notice says which device the other version came from, and when.

### Changed

- A quiet sync round is a single request to Google Drive.
- Calmer sync status line with short error messages.
- Old deletes are left out of snapshots.

### Fixed

- Changes are never dropped after an upload whose reply was lost.
- A note edited while a sync round runs is no longer overwritten.
- An edit made after a permanent delete on another device brings the note back.
- No more false conflicts after several edits in a row.
- Everything uploads again if the app's Drive folder was deleted.
- Changes get Google's time when the device clock is wrong.
- Stalled requests time out, dropped reads are retried, and the app says when it is offline.
- A damaged batch or an unknown entity type no longer blocks sync.

## 0.1.6 — 2026-12-06

### Fixed

- Bullets, numbers and checkboxes sit on the right for Arabic list items.

## 0.1.5 — 2026-12-06

### Added

- Command palette (`Ctrl+Alt+K`) with seven search methods.
- Editor: find and replace, VS Code-style keys, code blocks with syntax colors, note commands.
- Quick capture: a new note from the clipboard (`Ctrl+Alt+V`).
- Import notes from Google Keep and Windows Sticky Notes.
- Daily automatic backups, keeping the last 7.
- Settings: devices list, device name and pending uploads.
- Checklists: progress badge, uncheck all, move checked items to the bottom.
- Android: share text from other apps into a new note.
- Windows: note edges snap while resizing.

### Changed

- Windows: notes reopen faster on startup.

### Fixed

- Files over 4 MB upload to Google Drive.
- Importing a backup keeps the current settings.
- Sync resumes after signing in again and catches up after log clean-up.

## 0.1.4 — 2026-12-04

### Added

- Tables in notes, bundled fonts, and right-click menus in the Notes Manager.
- Each release is submitted to winget.

## 0.1.3 — 2026-12-04

### Added

- Windows: notes snap to screen edges and to each other while dragged.

### Fixed

- Notes with empty text pieces load correctly.

## 0.1.2 — 2026-12-04

### Added

- Windows: the sidebar picks the group shown on the desktop, and notes can be dragged onto
  groups.

### Fixed

- Windows: the app rebuilds when its icons change.

## 0.1.1 — 2026-12-04

### Added

- Icons on every button, and a confirm dialog before permanent deletes.
- Custom app icon.

### Fixed

- Windows: the show/hide hotkey shows every note, or opens the Notes Manager, when no note is on
  the desktop.

## 0.1.0 — 2026-12-04

First release: floating notes on the Windows desktop, the Android app, sync through Google Drive,
reminders, tags, search, backup, version history, end-to-end encryption, dark mode and templates.
