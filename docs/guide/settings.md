---
title: Settings and hotkeys
nav_order: 10
---

# Settings and hotkeys
{: .no_toc }

Language, theme, defaults for new notes, and the keys that work from anywhere.
{: .fs-6 .fw-300 }

1. TOC
{:toc}

---

Open **Settings** at the bottom of the Notes Manager's sidebar, or from the tray menu.

![The Settings page: language, theme, rounded corners, new note color and font, start with Windows](../assets/screenshots/settings.jpg)

## General

- **Language:** English or العربية. In Arabic the whole app turns right to left.
- **Theme:** same as Windows, light or dark. Note colors get darker shades in dark mode.
- **Note colors:** Standard, Pastel (softer) or Bright (stronger) shades of the same colors, for
  every note in light mode. It syncs to your other devices; the Android widget keeps the standard
  shades.
- **Accent color:** the color of the app's main buttons (Save, Sign in, the phone's **+**) and of
  the ring around selected notes. Black and white (the default), blue, teal, green, purple, pink
  or orange. It syncs to your other devices.
- **Rounded note corners:** untick for square notes.

![The Notes Manager in Arabic, with the sidebar on the right](../assets/screenshots/manager-arabic.jpg)

## New notes

The color, font and size that new notes start with. Each note can still be changed on its own.

## Writing

**Wrap selected text when I type a quote or bracket** (on by default): select a word and type `(`
to get `(word)` instead of losing the word. The list starts with `' '`, `" "`, `` ` ` ``, `( )`,
`[ ]`, `{ }` and `< >`. Press ✕ on a pair to remove it. To add one, type its opening and closing
characters, such as `«»`, or one character for both sides, such as `*`, and press **Add**. Untick
the box to turn it all off; typing then replaces the selected text. It syncs to your other devices.

## This computer

These are kept on this computer only:

- **Start with Windows:** opens Memoa (in the tray) when you sign in to Windows, so your notes
  and reminders are always there.
- **Make notes more transparent when not focused:** notes fade a little until you click them.
- **Formatting bar under notes:** while typing in the note (the default), always, or never.
- **Shadow under notes:** on (the default) or off.
- **Show the pin and roll-up buttons only when the mouse is over a note:** on (the default), or
  off to always show them.
- **Always show the note title:** on (the default), or off to show a note's title only while the
  mouse is over it, for a cleaner look. A rolled-up note always shows its title.
- **Quick Inbox group:** the group that **Quick Inbox** (`Ctrl+Alt+I`) saves into. Pick it from your
  groups; **No group** (the default) saves without a group. If the group is deleted later, Quick
  Inbox saves with no group until you pick another.
- **Reminder sound:** Reminder (the default), Windows default, Alarm, Ringing, Silent, or **Sound file (.wav)…**, which asks for a WAV file of your own (other formats such as MP3 don't play; convert them to WAV first). Click the file name to pick another. If the file is moved or deleted, the reminder shows without a sound.

## Google Drive sync, tags, templates and backup

- **Google Drive sync:** sign in, devices, how often to check, notifications, encryption and the
  **AI mirror folder** (on by default). See [Sync](sync.md).
- **AI assistant on this PC** (Windows, off by default): lets an AI program running on this PC read
  and change notes through `http://127.0.0.1:<port>/v1/request`. Tick it, then **Copy** the address
  and **Copy token** into the assistant. **Make a new token** stops the old one at once. Only this PC
  can connect, web pages are refused, locked notes stay read-only, and deleting only moves a note to
  the trash. Details: [AI interface](../ai-interface.md).
- The bottom of Settings shows the app's version.
- **Tags:** rename or delete tags.
- **Templates:** delete templates. See [Backup and history](backup.md#export-print-and-templates).
- **Backup:** export, import and automatic backups. See [Backup and history](backup.md).

## Global hotkeys

These keys work from anywhere in Windows, even when Memoa isn't in front.

| Keys | What it does |
|---|---|
| `Ctrl+Alt+N` | New note |
| `Ctrl+Alt+S` | Show / hide all notes |
| `Ctrl+Alt+F` | Bring all notes to front |
| `Ctrl+Alt+G` | Go to the next note |
| `Ctrl+Alt+M` | Open the Notes Manager |
| `Ctrl+Alt+K` | Find a note |
| `Ctrl+Alt+V` | New note from the clipboard |
| `Ctrl+Alt+O` | Open recent notes |
| `Ctrl+Alt+I` | Quick Inbox: type one line into the Inbox group |

To change one, click its box in **Settings → Global hotkeys** and press the new key combination.
`Backspace` clears it. If another program already uses a combination, Memoa says so; pick a
different one. When an update adds a new hotkey whose key you already gave another action, the new
one starts empty, so nothing you chose changes.

## Keys in the Notes Manager

| Keys | What it does |
|---|---|
| `Ctrl+N` | New note in the open group |
| `Ctrl+F` | Jump to the search box |
| `Ctrl+K` | Find a note |
| `Ctrl+A` | Select all cards shown |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Esc` | End a selection |

The keys inside a note are listed in [Writing in a note](writing.md#keys-for-faster-editing) and
[the note menu](desktop-notes.md#the-note-menu).
