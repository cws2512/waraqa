import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { z } from "zod";
import { execute, select } from "../../db";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { createNote, fromText, listNotes, updateNote } from "../notes/notes";
import { saveDevice, useSettings, type Template } from "../settings/settings";
import { fromTemplate } from "../notes/templates";
import { recordNew } from "../notes/undo";
import { getWindow, setWindow, WindowRow } from "./noteWindows";
import {
  ADJACENT_GAP,
  adjacent,
  FALLBACK_OFFSET,
  gridLayout,
  NEW_NOTE_SIZE,
  type NoteRect,
  type Rect,
} from "./placement";

/** Shows the note on this desktop (creating its window if needed) and remembers it as visible. */
export async function openNote(id: string) {
  await setWindow(id, { visible: true });

  await openWindow(id, await getWindow(id));
}

/** `focus: false` when the user didn't open this note itself: a new window shows without taking focus. */
function openWindow(id: string, w: WindowRow | null, focus = true) {
  const geometry =
    w && w.x !== null && w.y !== null && w.width !== null && w.height !== null
      ? { x: w.x, y: w.y, width: w.width, height: w.height, always_on_top: w.always_on_top, rolled_up: w.rolled_up, minimized: w.minimized }
      : null;

  return invoke("open_note", { id, geometry, focus });
}

function visibleGroup() {
  return useSettings.getState().device.visibleGroup;
}

/** Notes another device created that haven't been on this desktop yet (see openCreated). */
const waiting = new Set<string>();

/** Opens every note marked visible on this device, limited to the group shown on the desktop. */
export async function restoreVisible() {
  // One query for all windows (already marked visible), then request them all at once instead of one by one.
  const rows = await select(
    WindowRow,
    `SELECT w.* FROM notes n JOIN note_windows w ON w.note_id = n.id
     WHERE w.visible = 1 AND n.trashed_at IS NULL AND n.archived_at IS NULL AND ($1 IS NULL OR n.group_id = $1)
     ORDER BY n.created_at`,
    [visibleGroup()],
  );

  rows.forEach((w) => waiting.delete(w.note_id));

  await Promise.all(rows.map((w) => openWindow(w.note_id, w, false)));
}

/**
 * Shows notes another device just created, newest on top. One outside the group shown waits: a note is
 * often put in its group after it first synced. So call this after every synced note change.
 */
export async function openCreated(created: string[]) {
  for (const id of created) {
    waiting.add(id);

    // Marked visible (the column's default) even while it waits, so showing its group or a restart opens it.
    await execute("INSERT OR IGNORE INTO note_windows (note_id, updated_at) VALUES ($1, $2)", [id, Date.now()]);
  }

  if (waiting.size === 0) {
    return;
  }

  const ids = [...waiting];

  const placeholders = ids.map((_, i) => `$${i + 2}`).join(", ");

  const rows = await select(
    WindowRow,
    `SELECT w.* FROM notes n JOIN note_windows w ON w.note_id = n.id
     WHERE n.id IN (${placeholders}) AND w.visible = 1
     AND n.trashed_at IS NULL AND n.archived_at IS NULL AND ($1 IS NULL OR n.group_id = $1)
     ORDER BY n.created_at`,
    [visibleGroup(), ...ids],
  );

  for (const w of rows) {
    // False when another call (or restoreVisible) opened it meanwhile.
    if (waiting.delete(w.note_id)) {
      await openWindow(w.note_id, w, false);
    }
  }
}

/** Marks every note (in the shown group) visible and opens them all. */
export async function showAll() {
  const active =
    "SELECT id FROM notes WHERE trashed_at IS NULL AND archived_at IS NULL AND ($1 IS NULL OR group_id = $1)";

  await execute(`INSERT OR IGNORE INTO note_windows (note_id, updated_at) SELECT id, $2 FROM (${active})`, [
    visibleGroup(),
    Date.now(),
  ]);

  await execute(`UPDATE note_windows SET visible = 1 WHERE note_id IN (${active})`, [visibleGroup()]);

  await restoreVisible();
}

export function hideAll() {
  return invoke("hide_notes");
}

/** "Show all" for the windows open right now: shows the hidden ones again, never opens a closed note. */
export function showOpenNotes() {
  return invoke("show_notes");
}

/** The event a note window gets from the tray's batch commands for the open windows (NoteWindow.tsx). */
export const WINDOW_BATCH = "note:batch";

export const BatchAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rollUp") }),
  z.object({ action: z.literal("expand") }),
  z.object({ action: z.literal("alwaysOnTop"), value: z.boolean() }),
]);

export type BatchAction = z.infer<typeof BatchAction>;

/** Rolls up every note window open right now; each keeps its expanded size for expanding again. */
export function rollUpAll() {
  return emit(WINDOW_BATCH, { action: "rollUp" } satisfies BatchAction);
}

/** Expands every rolled-up note window open right now back to its own size. */
export function expandAll() {
  return emit(WINDOW_BATCH, { action: "expand" } satisfies BatchAction);
}

/**
 * Turns always-on-top on for every open note window when any of them is off, otherwise off for all.
 * Window state only: the notes themselves (and sync) are not touched.
 */
export async function toggleAlwaysOnTopAll() {
  const rows = await select(
    WindowRow,
    `SELECT w.* FROM notes n JOIN note_windows w ON w.note_id = n.id
     WHERE w.visible = 1 AND n.trashed_at IS NULL AND n.archived_at IS NULL AND ($1 IS NULL OR n.group_id = $1)`,
    [visibleGroup()],
  );

  if (rows.length === 0) {
    return;
  }

  const value = !rows.every((r) => r.always_on_top);

  await emit(WINDOW_BATCH, { action: "alwaysOnTop", value } satisfies BatchAction);
}

/** Hides every note on the desktop except this one. */
/** Note menu → Locate in Notes Manager: the manager shows the note's card (app/manager/controller.ts). */
export function locateNote(id: string) {
  return emit(LOCATE, id);
}

export const LOCATE = "manager:locate";

export function hideOthers(id: string) {
  return invoke("hide_notes", { except: id });
}

/** Opens a web search for the text in the browser. */
export function searchWeb(text: string) {
  return invoke("search_web", { text });
}

/** Windows' spelling suggestions for a word; null if it's correct. */
export async function spellSuggest(word: string) {
  return z.array(z.string()).nullable().parse(await invoke("spell_suggest", { word }));
}

/**
 * The show/hide-all hotkey: hides the notes when one of them has focus, otherwise puts every note (in
 * the shown group) on the desktop, in front: covered, hidden and closed ones alike.
 */
export async function toggleAll() {
  if (await invoke<boolean>("note_focused")) {
    await hideAll();

    return;
  }

  await showAll();
}

export function bringToFront() {
  return invoke("bring_notes_to_front");
}

/** Focuses the next note on the desktop, so you can go through them from the keyboard. */
export function focusNextNote() {
  return invoke("focus_next_note");
}

export function cascade() {
  return invoke("cascade_notes");
}

const RectShape = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });

/** What windows.rs grid_targets reports: the monitor under the mouse and the notes shown on it. */
const GridScope = z
  .object({
    monitor: z.string(),
    area: RectShape,
    scale: z.number(),
    notes: z.array(RectShape.extend({ id: z.string() })),
  })
  .nullable();

/** The smallest a note can be, in logical px; matches MIN_W / MIN_H in windows.rs. */
const MIN_NOTE = { width: 160, height: 120 };

/** Rolled-up and dot notes stay as they are in a grid arrangement (their flags are only in the database). */
async function foldedNotes(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) {
    return new Set();
  }

  const rows = await select(
    WindowRow,
    `SELECT * FROM note_windows WHERE note_id IN (${ids.map((_, i) => `$${i + 1}`).join(", ")})`,
    ids,
  );

  return new Set(rows.filter((r) => r.rolled_up || r.minimized).map((r) => r.note_id));
}

/**
 * Tray → Open note windows → Arrange in a grid: the note windows shown on the monitor under the
 * mouse, except rolled-up and dot ones, go into a grid inside its work area. Closed, hidden and
 * other monitors' notes are left alone. Where the moved notes stood is saved first (this device
 * only), so Undo always has it. Returns how many moved and how many didn't fit.
 */
export async function arrangeGrid(): Promise<{ moved: number; left: number }> {
  const scope = GridScope.parse(await invoke("grid_targets"));

  if (!scope) {
    return { moved: 0, left: 0 };
  }

  const folded = await foldedNotes(scope.notes.map((n) => n.id));

  const notes: NoteRect[] = scope.notes.filter((n) => !folded.has(n.id));

  if (notes.length === 0) {
    return { moved: 0, left: 0 };
  }

  const s = scope.scale;

  const { placed, left } = gridLayout(notes, scope.area, Math.round(ADJACENT_GAP * s), {
    width: Math.round(MIN_NOTE.width * s),
    height: Math.round(MIN_NOTE.height * s),
  });

  const moving = new Set(placed.map((p) => p.id));

  await saveDevice({
    gridUndo: {
      at: Date.now(),
      monitor: scope.monitor,
      rects: notes.filter((n) => moving.has(n.id)).map(({ id, x, y, width, height }) => ({ id, x, y, width, height })),
    },
  });

  await invoke("place_notes", { places: placed.map((p) => ({ ...p, moveOnly: false })) });

  return { moved: placed.length, left: left.length };
}

/**
 * Tray → Undo grid arrangement: the notes go back to where they stood before the last arrangement,
 * even if they were moved by hand since. Open ones move; closed or hidden ones get their saved spot
 * back (they open there next time). A note rolled up since only moves, so it stays rolled up.
 */
export async function undoGrid() {
  const snapshot = useSettings.getState().device.gridUndo;

  if (!snapshot) {
    return;
  }

  const folded = await foldedNotes(snapshot.rects.map((r) => r.id));

  const skipped = z
    .array(z.string())
    .parse(await invoke("place_notes", { places: snapshot.rects.map((r) => ({ ...r, moveOnly: folded.has(r.id) })) }));

  for (const r of snapshot.rects.filter((r) => skipped.includes(r.id))) {
    await setWindow(r.id, { x: r.x, y: r.y, width: r.width, height: r.height });
  }

  await saveDevice({ gridUndo: null });
}

/** Shows one group's notes on the desktop (null = all notes). */
export async function showGroup(groupId: string | null) {
  await saveDevice({ visibleGroup: groupId });

  const hidden = (await listNotes()).filter((n) => groupId !== null && n.group_id !== groupId);

  await invoke("close_notes", { ids: hidden.map((n) => n.id) });

  await restoreVisible();
}

/** Creates a note in `groupId` (default: the group shown on the desktop), optionally from a template, and opens it. */
export async function newNote(
  groupId: string | null = useSettings.getState().device.visibleGroup,
  template?: Template,
  body?: ReturnType<typeof fromText>,
  /** Where to put its window (physical px); without it, where the OS puts a new window. */
  placement?: Rect,
) {
  const { prefs } = useSettings.getState();

  const id = await createNote({
    color: prefs.noteColor,
    font_family: prefs.noteFontFamily,
    font_size: prefs.noteFontSize,
    group_id: groupId,
    ...(template && fromTemplate(template)),
    ...body,
  });

  recordNew(id);

  if (placement) {
    await setWindow(id, { visible: true });

    // A window opened right now at a chosen spot: no saved geometry to restore.
    await invoke("open_note", {
      id,
      geometry: { ...placement, always_on_top: false, rolled_up: false, minimized: false },
      focus: true,
    });

    return;
  }

  await openNote(id);
}

/**
 * Creates a new note and opens it next to the note window at `anchor` (the + button): in the first
 * free spot to its right, below, left, then above, 12 px away, inside the screen work area `area`.
 * Anything else open on the desktop (`occupied`) is kept clear of. Physical px.
 */
export async function newNoteNextTo(anchor: Rect, area: Rect, scale: number) {
  const rows = await select(
    WindowRow,
    `SELECT w.* FROM notes n JOIN note_windows w ON w.note_id = n.id
     WHERE w.visible = 1 AND w.x IS NOT NULL AND w.y IS NOT NULL AND w.width IS NOT NULL AND w.height IS NOT NULL
     AND n.trashed_at IS NULL AND n.archived_at IS NULL`,
    [],
  );

  const occupied: Rect[] = rows.map((w) => ({ x: w.x ?? 0, y: w.y ?? 0, width: w.width ?? 0, height: w.height ?? 0 }));

  const size = {
    width: Math.round(NEW_NOTE_SIZE.width * scale),
    height: Math.round(NEW_NOTE_SIZE.height * scale),
  };

  const spot = adjacent(
    anchor,
    size,
    occupied,
    area,
    Math.round(ADJACENT_GAP * scale),
    Math.round(FALLBACK_OFFSET * scale),
  );

  await newNote(undefined, undefined, undefined, spot);
}

/** Quick capture: a new note holding the clipboard's text. Does nothing when it holds no text. */
export async function captureClipboard() {
  // readText fails when the clipboard holds an image or nothing at all.
  const text = await readText().catch(() => "");

  if (text.trim()) {
    await newNote(undefined, undefined, fromText(text));
  }
}

export async function trashNote(id: string) {
  await updateNote(id, { trashed_at: Date.now() });

  await invoke("close_notes", { ids: [id] });
}

/** Closes these notes' windows (the notes stay). */
export const closeNotes = (ids: string[]) => invoke("close_notes", { ids });

/** Archived notes leave the desktop; they're kept in the Notes Manager's Archive. */
export async function archiveNote(id: string) {
  await updateNote(id, { archived_at: Date.now() });

  await invoke("close_notes", { ids: [id] });
}

/** The event a rename window sends with the new title, and the color when the palette chose one. */
export const RENAME = "note:rename";

export const Renamed = z.object({ id: z.string(), title: z.string(), color: z.string().optional() });

/** The event a note window gets when one of its borders is double-clicked (src-tauri/src/snap.rs). */
export const FIT = "note:fit";

/** Whether to fit the width, and the height, to the text. */
export const Fit = z.tuple([z.boolean(), z.boolean()]);

/** Rename (F2, or right-click on the title bar) in a small window centered on the screen (windows.rs open_rename). */
export function openRename(id: string, windowTitle: string) {
  return invoke("open_rename", { id, windowTitle });
}

/** Fill in and copy: a window that asks for the placeholders in `text` (windows.rs open_fill). */
export function openFill(id: string, windowTitle: string, text: string) {
  return invoke("open_fill", { id, windowTitle, text });
}

const Corner = z.tuple([z.number(), z.number()]);

const Expanded = z.object({ rolled: Corner, expanded: Corner });

/**
 * Expands this rolled-up note window to `size` (logical px, without the shadow margin) about its
 * top-right corner (Memoa 2.0.2) and inside its monitor's work area, size and place in one step on
 * the window's own thread (windows.rs expand_note_inside, Memoa 2.0.1). Gives where the note sat
 * rolled up and where it went (physical px, without the margin).
 */
export async function expandNoteInside(size: { width: number; height: number }) {
  const r = Expanded.parse(await invoke("expand_note_inside", { width: size.width, height: size.height }));

  return { rolled: { x: r.rolled[0], y: r.rolled[1] }, expanded: { x: r.expanded[0], y: r.expanded[1] } };
}

/**
 * Rolls this note window up to its title bar with the note's top-left corner at `at` (physical px,
 * without the shadow margin), size and place in one step (windows.rs roll_up_note_at, Memoa 2.0.2).
 */
export async function rollUpNoteAt(at: { x: number; y: number }) {
  await invoke("roll_up_note_at", { x: Math.round(at.x), y: Math.round(at.y) });
}
