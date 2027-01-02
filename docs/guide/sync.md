---
title: Sync between devices
nav_order: 7
---

# Sync between devices
{: .no_toc }

Keep the same notes on your PC and your phone, through your own Google Drive.
{: .fs-6 .fw-300 }

1. TOC
{:toc}

---

## How it works

Memoa keeps your notes in a hidden folder in **your own** Google Drive. There's no Memoa server
and no account to create: each device signs in with the same Google account. Memoa can only see
its own hidden folder, not your other files.

Each device keeps a full copy of your notes, so everything works offline. Changes go up and come
down by themselves whenever there's a connection.

{: .note }
> The first time, Google may warn that it hasn't verified the app: choose **Advanced → Go to
> Memoa**. Everything except sync works without signing in.

## Turn it on

On **each** device:

1. Open **Settings → Google Drive sync** and click **Sign in with Google**.
2. Your browser opens. Choose your Google account and allow access.
3. Come back to Memoa. Your notes start syncing.

![The Google Drive sync section of Settings with the Sign in with Google button](../assets/screenshots/sync-sign-in.jpg)

Settings and note templates your account already has replace the ones on a device that joins it. To
keep a device's own templates, first export a backup there (**Settings → Backup**).

Use the same Google account on every device. To add a new device later, just install Memoa there
and sign in.

## What syncs and what doesn't

| Syncs to your other devices | Stays on this device |
|---|---|
| Note text, title, color, font and size | Where the note sits on the screen, and its size |
| Groups, tags, pins, archive and trash | Whether it's shown or hidden on the desktop |
| Reminders, templates, the lock and the "has placeholders" mark | Rolled up, always on top, opacity |
| Settings like defaults for new notes | Hotkeys, start with Windows |

So you can arrange your notes differently on each computer.

## When it syncs

- A moment after each change you make.
- Every 10 seconds while Memoa is open (change it under **Check for changes every**, from 5
  seconds to 5 minutes; a quiet check is tiny).
- Every 3 seconds for two minutes after an edit on any of your devices, so changes follow each other
  quickly. If you chose to check less than once a minute, that stays as it is.
- When you click back into Memoa after being away.
- Right away with tray menu → **Sync now**. On Android, pull the note list down, or tap the thin
  line under the top bar.
- On Android, as soon as you come back to the app, the screen turns on, or the network returns. A sync
  that was waiting on a connection that died while the phone slept is cut short and started again.

On Android a thin line under the top bar says when a sync takes a moment (**Syncing…**), takes long,
didn't go through, or when the last one was a few minutes ago. It stays hidden while all is well.
- When you **Quit**: the last edits go up first, which can take a few seconds.

The Notes Manager's sidebar shows when it last synced. "N changes waiting to upload" means the
device couldn't reach Google Drive yet; they go up on their own once it can.

A note made on another device opens on your desktop by itself, without taking the keyboard from what
you're doing, if it belongs to the group you're showing. If it's in another group, it opens when you
show that group or when the note is moved to the one you're showing. When another device changes a note while you aren't using Memoa, a notification says
which note and where. Turn that off with **Notify me when another device adds or edits a note**.

## Your devices

**Settings → Google Drive sync** lists every device that syncs with your account and when it last
synced (greyed out after 90 days away). Give this device a name, such as "Office PC", so you can
tell them apart.

## When a note was edited in two places

If you change the same note on two devices before they sync, Memoa keeps both. The note shows a
banner saying on which device and when the other version was written. **Show other version** marks
the lines that differ (**−** only in the current text, **+** only in the other version); pick the one
to keep. The note's version history still has earlier versions.

## Keep a note on one device

In the note's options (`Alt+O`), untick **Sync this note**. The note and its reminder then stay on
this device and never go to Google Drive. If it had already synced, your other devices remove
their copy at their next sync, and nothing they do deletes yours. Tick it again to share it again.

## End-to-end encryption

For extra privacy, **Settings → Google Drive sync → End-to-end encryption** scrambles your notes
with a passphrase before they leave the device, so Google only stores text nobody can read.

1. Choose a passphrase on one device.
2. On each other device, type the same passphrase once. Until then that device says "locked" and
   doesn't sync.

{: .warning }
A forgotten passphrase can't be recovered by anyone. Write it down somewhere safe. Google can still
see how many notes you have, their sizes and when they changed, but not what they say. Copies
uploaded before you turned encryption on are cleared over time, as the usual clean-up runs.

## Sign out

**Settings → Google Drive sync → Sign out** stops syncing on this device. Your notes stay on the
device. You can also remove Memoa's access in your Google account settings, under third-party
apps.

## Mirror notes to a Drive folder for an AI

**Settings → Google Drive sync → Mirror my notes to a Google Drive folder** is **off by default**
(since Memoa 2.1.1). When you tick it, Memoa first says what it does, and it turns on only after you
tap **Agree and turn on**. Then Memoa keeps a plain-text copy of your notes in an ordinary folder of
your Drive, `Memoa_AI_Bridge`, so an AI tool in the cloud that you let into your Drive can read them
when you ask:

- `notes.json`: each note's title, text, color, group (with the folders above it), pinned, locked,
  archived and dates, and the list of groups. Notes in the trash, notes kept on one device only and
  pictures are left out.
- `README.txt`: what the folder is. Edits there aren't read back into Memoa and get overwritten.

It's separate from sync, which keeps using Memoa's hidden folder: **untick the box and nothing more
goes up**, and syncing carries on as before. Files already made aren't deleted by themselves: once
it's off, **Remove the folder from Drive** moves the folder to Drive's trash (or delete it in Drive).
The setting is the same on all your devices.

{: .note }
**Updating from Memoa 2.0.4–2.1.0:** if you had turned the mirror on yourself, it stays on. If you
never touched the setting, it was on only because that was the old default, and it's now off: tick
it again (and agree) to keep using it.

- **First time turning it on:** Google has to allow the folder once. If the setting says so, tap
  **Sign in again to allow** and allow access to "the specific Google Drive files you use with this
  app". That permission covers only files Memoa made, never the rest of your Drive.
- **With end-to-end encryption on**, the mirror would put your notes in Drive as plain text. Memoa
  uploads nothing until you choose **Mirror in plain text anyway**.
- It updates a little after changes, at most once a minute.

### Let an AI change notes: the request sheet (Memoa 2.1)

The mirror folder also holds a Google Sheet, `Memoa_AI_Requests`. An AI tool adds one row per change
it wants (add a note, change one, add text below one, or move one to the trash). **By default
nothing changes until you approve it.**

- **Settings → Google Drive sync → AI edit request sheet** says whether *this* device reads the
  rows. It's **off by default on Windows and Android** (since Memoa 2.1.1); ticking it shows what
  you agree to, and it turns on after **Agree and turn on**. It needs the mirror to be on. Keep it
  on one device only.
- **Waiting for approval: N** lists each request that this device read: what it asks (for example
  "Change a note"), the name the AI tool gave (not verified), the note, and what changes, before
  and after. **Apply** makes the change like your own edit; **Reject** leaves the note as it is.
  Either way the sheet's row says what happened. Requests nobody decides within 7 days expire. The
  list stays after you close Memoa.
- **Apply without approval** (off by default) applies new notes and text added below a note about a
  minute after they're asked for. Moving a note to the trash and replacing a note's whole text
  still wait for you.
- Locked notes stay read-only, "delete" only moves a note to the trash, and an edit based on an old
  version of a note is refused, also when you approve it after the note changed. Every change is
  in the note's history, like your own edits.
- Once, in Memoa's Google Cloud project: **APIs & Services → Library → Google Sheets API → Enable**.
- Don't change the sheet's first row: if it changes, Memoa stops applying requests until it's back.

