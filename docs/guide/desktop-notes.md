---
title: Notes on the desktop
nav_order: 3
---

# Notes on the desktop
{: .no_toc }

On Windows every note is its own small window that floats on the desktop.
{: .fs-6 .fw-300 }

1. TOC
{:toc}

---

## Make a note

Any of these makes a new note on the desktop:

- `Ctrl+Alt+N`, from anywhere in Windows.
- **+ New note** in the Notes Manager (`Ctrl+N` there). If a group is open, the note goes into it.
- Right-click the tray icon → **New note**.
- **New note from the clipboard:** copy some text (`Ctrl+C`), then press `Ctrl+Alt+V` (or tray menu
  → **New note from clipboard**). The text becomes a new note.

## Quick Inbox

Press `Ctrl+Alt+I` anywhere in Windows (or tray menu → **Quick Inbox note**): a small box opens in the
middle of the screen. Type one line and press `Enter`: it's saved as a new note in your **Quick Inbox
group** (Settings → This computer) and the box closes, without opening the note, so you can carry on
with what you were doing. `Esc` closes the box without saving.

- While you type Korean, the first `Enter` only finishes the syllable; the next one saves.
- The box never reads the clipboard. To paste, press `Ctrl+V` in the box yourself.
- It works offline: the note syncs once the computer is online again.
- Clicking away from an empty box closes it; a box with text in it stays open.

## Move, resize and line up

- **Move** a note by dragging its title bar.
- **Resize** it by dragging any edge or corner.
- While you drag, a note **snaps** to the screen edges and lines up beside, above or below other
  notes when it comes close. Keep dragging to pull it free.
- **Fit height to text** (`Alt+Shift+F`, also in **☰ → Window** and the text's right-click menu) makes the note exactly as tall as its
  text. **Fit width to text** (`Alt+Shift+W`) makes it as wide as its longest line (at most 60%
  of the screen), and **Fit width and height to text** (`Alt+Shift+Z`) does both.
- Or **double-click a border**: the left or right one fits the width to the text, the top or bottom
  one fits the height, and a corner fits both.

Where a note sits is remembered on each computer separately. Moving a note at the office doesn't
move it at home.

## Roll up

**Double-click** the title bar to roll the note up to just its title, and double-click again to
unroll it. The **⌃** button does the same (hold the mouse over the note to see it), and so does
**Esc**.

A rolled-up note is a slim strip with nothing but its title: no buttons, so it takes little room.
To unroll it, double-click it or press **Esc**; right-click it for the title box with every other
command.

Rolling up and unrolling both turn about the note's **top-right corner**: that corner stays where
it is, so an unrolled note grows to the left and down, and rolling it up shrinks it toward that
corner. A note at the **right edge** of the screen therefore stays on that edge either way. When
growing to the left or down would take part of the note off the screen, it stops at the screen's
left edge or moves up above the taskbar instead, on any monitor and at any display scaling (such as
125 % or 150 %). If unrolling had to move it like that, rolling it up again takes it back to where it
was rolled up, unless you dragged it in between.

## Title and color

**Right-click the title bar**: a small box opens right under it.

- Type the new title and press **Enter** to save it. **Esc**, or a click anywhere else, closes the
  box without saving. While you type Korean (or another language with an input method), Enter and
  Esc first finish the letter you're writing.
- Click a **color** to use it at once; the current color has a tick. Hover a color to preview it.
  The rainbow circle picks any color.
- **Text color**: **Auto** (dark or light, whichever reads best) or a color of your own.
- Under the colors, **every other note command** is listed right in the box: Find, Rename, Options,
  Pin, Lock, Window, Duplicate, Export, Archive, Move to trash and the rest. One click runs it. A
  group such as **Font** or **Export** opens in place when you click it. If the note is short, the
  box scrolls.

`F2` opens the same box. On Windows the formatting bar at the bottom no longer has a color button:
colors live in this box. `Ctrl+Z` undoes a color change like any other change.

![A rolled-up note showing only its title bar](../assets/screenshots/rolled-up.jpg)

## Close, hide and show again

- **✕** takes a note off the desktop. It is **not** deleted: open it again from the Notes Manager
  (right-click its card → **Show on desktop**).
- `Ctrl+Alt+S` hides every note while you're working in one. Otherwise it puts every note of the
  group you're showing on the desktop, in front, including ones you closed with **✕**.
- `Ctrl+Alt+F` brings all notes in front of other windows.
- `Ctrl+Alt+G` moves to the next note on the desktop (press it again for the one after), so you can
  go through your notes without the mouse.
- **Hide other notes** (`Alt+F3`) leaves only this note on the desktop.
- **Minimize to a dot** (`Alt+M`, in **☰ → Window**) shrinks the note to a small round dot of its
  color. Drag the dot to move it; double-click it to open the note again.
- **Locate in Notes Manager** (in **☰ → Window**) opens the manager at this note's card.
- Tray menu → **Cascade** stacks all notes neatly from the top-left corner.
- Tray menu → **Open note windows → Arrange in a grid (this screen)** lines up the notes shown on the
  screen under the mouse in a tidy grid inside the screen's free area (the taskbar stays clear). Each
  note keeps its size unless it's too big for its place. Rolled-up notes, dots, hidden and closed
  notes and notes on other screens stay where they are. If some notes don't fit, they stay put and
  Memoa says how many.
- **Undo grid arrangement** in the same menu puts those notes back where they were before the last
  arrangement, even after a restart or after you moved them by hand. A note you closed in between
  goes back to its old place the next time it opens. Only the last arrangement can be undone.
- Right-click Memoa's icon on the **taskbar** for **New note** and **Find a note**.

{: .tip }
With many notes, use [groups](notes-manager.md#groups): the desktop shows one group at a time.

## The note menu

Click **☰** in the title bar (right-clicking the title bar opens the [title box](#title-and-color),
which lists the same commands). Every command also has a shortcut that
works while the note is focused.

![The note menu with Find, Rename, Group tags reminder, Lock, Color, Font, Window, Export, Archive and Move to trash](../assets/screenshots/note-menu.jpg)

| Command | Shortcut | What it does |
|---|---|---|
| Find / Replace | `Ctrl+F` / `Ctrl+H` | Search in this note, and replace. |
| Insert date and time | `Alt+Shift+D` | Types today's date and time at the cursor. |
| Link to a note… | type `[[` | Links to another note (see [Writing in a note](writing.md#links-between-notes)). |
| Rename | `F2` | Gives the note a title, in a small window in the middle of the screen. |
| Group, tags, reminder… | `Alt+O` | Opacity, group, tags, sync, reminder and version history. |
| Pin to top of the list | `Alt+Shift+P` | Keeps the note first in the Notes Manager. |
| Lock (read-only) | `Alt+L` | Stops accidental changes (see below). |
| Has placeholders | | Marks a note whose text has details to fill in (see [Fill in and copy](writing.md#fill-in-and-copy)). |
| Fill in and copy… | `Alt+C` | In a marked note: asks for each detail, then copies the finished text. |
| Checklist ▸ | `Alt+Shift+L` | Turns the note into a checklist and back; untick all; move ticked items down. |
| Color ▸, Font ▸, Size ▸, Paper ▸ | | The note's look; Paper puts dots, lines or a grid behind the text. |
| Window ▸ | `Alt+T`, `Alt+M`, `Alt+Shift+F`, `Alt+Shift+W`, `Alt+Shift+Z` | Always on top, roll up, fit height, width or both to the text, minimize to a dot, hide other notes, locate in the Notes Manager. |
| Duplicate | `Alt+D` | Makes a copy. |
| Save as template | `Alt+Shift+S` | Use this note as a starting point for new ones. |
| Note info | `Alt+I` | Created and edited dates, words and characters, group, last synced device. |
| Export ▸ | `Alt+Shift+M`, `Alt+Shift+T`, `Alt+Shift+C`, `Alt+P` | Save as Markdown or text, copy as Markdown, print, or send the text by email or WhatsApp (opens your mail app or WhatsApp with the text filled in; very long notes are cut). |
| Archive | `Alt+Shift+A` | Takes the note off the desktop and out of the list, without deleting it. |
| Move to trash | `Alt+Shift+Delete` | Moves it to the trash, where you can restore it. |

## Color, font and size

Each note has its own color, text color, font and size:

- In the formatting bar, click the **color dot** for the note color (yellow, green, blue, pink,
  purple, orange, gray, white, 16 stronger and deeper shades, or any custom color) and a text color. The text color is picked
  for you so it stays readable; you can change it. On Windows, resting the mouse on a color
  shows it on the note before you click; moving away puts the note's own color back.
- The font and size boxes sit next to it.
- Or use **☰ → Color ▸ / Font ▸ / Size ▸**.

New notes use the defaults from [Settings](settings.md). Two fonts come with the app, **JetBrains
Mono** (the default) and **MesloLGM Nerd Font**, so notes look the same on your phone.

## Always on top and opacity

- **Always on top** (`Alt+T`, or the **pin** button in the title bar) keeps the note above other
  windows.
- **Opacity**: **☰ → Group, tags, reminder…** has a slider to make the note see-through. Settings
  can also make notes fade a little whenever they're not in use.

Both are kept per computer, like the note's position.

## The note's options

**☰ → Group, tags, reminder…** (`Alt+O`) opens the note's options inside the note.
**Back to note** returns to the text.

![The note options: opacity, group, tags, sync this note, reminder and version history](../assets/screenshots/note-options.jpg)

- **Opacity:** how see-through the note is on this computer.
- **Group:** which [group](notes-manager.md#groups) it's in.
- **Tags:** type a name and press `Enter` to add one; click a tag to take it off.
- **Sync this note:** untick to keep the note on this device only (see [Sync](sync.md#keep-a-note-on-one-device)).
- **Reminder:** see [Reminders](reminders.md).
- **Version history:** earlier versions of the text (see [Backup and history](backup.md#version-history)).

## Lock a note

**Lock** (`Alt+L`) makes a note read-only so nothing changes by accident: typing and formatting are
off, and a 🔒 shows in the title bar. Click the 🔒 to unlock. The lock also applies on your other
devices.
