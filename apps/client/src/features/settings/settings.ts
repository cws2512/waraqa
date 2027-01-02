import { useCallback } from "react";
import { z } from "zod";
import { create } from "zustand";
import { execute, select } from "../../db";
import { applyDocumentLang, translate, type Key, type Vars } from "../../i18n";
import { notifyChange } from "../../lib/events";
import { AI_DEFAULTS, AiInterfaceSettings } from "../ai/protocol";
import { PendingRequest } from "../ai/requestPending";
import { EMPTY_LEDGER, Ledger } from "../ai/requestSheet";
import { PALETTE_SET_NAMES } from "../notes/colors";
import { SORTS } from "../search/filter";
import { SEARCH_METHODS } from "../search/methods";

/** App accent colors (Settings → Accent color); gray is the default black/white look. Each is dark enough for white text in light and dark mode. */
export const ACCENTS = {
  gray: null,
  blue: "#2563eb",
  teal: "#0d9488",
  green: "#16a34a",
  purple: "#7c3aed",
  pink: "#db2777",
  orange: "#ea580c",
} as const;

export const ACCENT_NAMES = Object.keys(ACCENTS) as (keyof typeof ACCENTS)[];

// `.catch` gives every field a default, so a missing or damaged row still parses.

/** A note to start new notes from (Note menu → Save as template). */
const Template = z.object({
  id: z.string(),
  name: z.string(),
  content: z.string(),
  contentText: z.string(),
  color: z.string(),
  fontFamily: z.string(),
  fontSize: z.number(),
});

export type Template = z.infer<typeof Template>;

/** Default keyboard shortcuts that insert a symbol at the cursor (editor/symbolShortcuts.ts). */
export const DEFAULT_SYMBOL_SHORTCUTS: { key: string; text: string }[] = [
  { key: "Ctrl+Enter", text: "□ " },
  { key: "Ctrl+Shift+Enter", text: "☑ " },
  { key: "Alt+ArrowRight", text: "→ " },
  { key: "Alt+ArrowLeft", text: "← " },
  { key: "Alt+.", text: "· " },
  { key: "Alt+8", text: "※ " },
  { key: "Alt+S", text: "★ " },
];

/** Synced preferences. */
export const Prefs = z.object({
  language: z.enum(["en", "ar", "ko"]).catch("ko"),
  theme: z.enum(["system", "light", "dark"]).catch("system"),
  noteColor: z.string().catch("yellow"),
  noteFontFamily: z.string().catch("JetBrains Mono"),
  noteFontSize: z.number().catch(14),
  /** Rounded corners on desktop note windows. */
  roundedNotes: z.boolean().catch(true),
  /** Which set of the preset note colors to use in light mode (features/notes/colors.ts). */
  palette: z.enum(PALETTE_SET_NAMES).catch("standard"),
  /** The app's accent color: primary buttons and selection rings (index.css). */
  accent: z.enum(ACCENT_NAMES as [keyof typeof ACCENTS, ...(keyof typeof ACCENTS)[]]).catch("gray"),
  /** Typing one of `wrapPairs` over selected text puts it around the text instead of replacing it. */
  wrapSelection: z.boolean().catch(true),
  /** Two characters each: the one typed (goes before the text) and the one that goes after it. */
  wrapPairs: z.array(z.string().refine((p) => [...p].length === 2)).catch(["''", '""', "``", "()", "[]", "{}", "<>"]),
  /** Keyboard combos that insert a symbol while typing in a note; see editor/symbolShortcuts.ts. */
  symbolShortcuts: z
    .array(z.object({ key: z.string(), text: z.string() }))
    .catch(() => DEFAULT_SYMBOL_SHORTCUTS.map((s) => ({ ...s }))),
  // shortcut: one synced field for the whole list, so templates added on two devices at the same
  // time keep only one device's list; give templates their own entity if that starts to matter.
  templates: z.array(Template).catch([]),
  /** IDs of the built-in templates already offered (features/notes/seedTemplates.ts): synced, so a seed the user deleted is never added back, on any device. */
  seededTemplates: z.array(z.string()).catch([]),
  /**
   * Mirror the notes to an ordinary Google Drive folder (Memoa_AI_Bridge) for an outside AI to read
   * (features/ai/mirror.ts). Off by default; opt-in (Memoa 2.1.1: turning it on takes a consent step
   * in Settings, MirrorSection.tsx); unticking it stops uploads at once. No migration writes true, so
   * a device that never saved a value follows this default. Synced, so turning it off on one device
   * turns it off on all.
   */
  aiMirror: z.boolean().catch(false),
  /** With encryption on, the user read that the mirror is plain text and chose to go on anyway. */
  aiMirrorPlaintextOk: z.boolean().catch(false),
});

export type Prefs = z.infer<typeof Prefs>;

const Hotkeys = z.object({
  newNote: z.string().catch("Ctrl+Alt+N"),
  toggleAll: z.string().catch("Ctrl+Alt+S"),
  bringToFront: z.string().catch("Ctrl+Alt+F"),
  nextNote: z.string().catch("Ctrl+Alt+G"),
  manager: z.string().catch("Ctrl+Alt+M"),
  search: z.string().catch("Ctrl+Alt+K"),
  quickCapture: z.string().catch("Ctrl+Alt+V"),
  recentNotes: z.string().catch("Ctrl+Alt+O"),
  /** Quick Inbox: a one-line box that saves straight into the Inbox group (features/inbox). */
  quickInbox: z.string().catch("Ctrl+Alt+I"),
});

export type HotkeyAction = keyof z.infer<typeof Hotkeys>;

/** Action → accelerator, for every action. */
export type HotkeyMap = z.infer<typeof Hotkeys>;

/** Every hotkey, in the order Settings lists them. */
export const HOTKEY_ACTIONS = Hotkeys.keyof().options;

/** Waraqa's own shortcuts: Ctrl+Alt+N/S/F/G/M/K/V, O for Recent notes and I for Quick Inbox. */
export const DEFAULT_HOTKEYS: HotkeyMap = Hotkeys.parse({});

/** Which shortcut preset Settings applied last; "custom" once a key is changed by hand. */
export const HOTKEY_PRESETS = ["custom", "waraqa", "smemo"] as const;

export type HotkeyPreset = (typeof HOTKEY_PRESETS)[number];

/**
 * SMemo (에스메모) style: the PC shortcuts SMemo users know — Ctrl+Alt+N new note, Ctrl+Alt+Home
 * show/hide all, Ctrl+Alt+F search, Ctrl+Alt+V clipboard capture, Ctrl+Alt+O recent notes,
 * Ctrl+Alt+M sidebar (manager). Ctrl+Alt+T for "bring all to front" is Waraqa's stand-in:
 * SMemo gives Ctrl+Alt+F to search, which is that action's Waraqa default.
 */
export const SMEMO_HOTKEYS: HotkeyMap = {
  newNote: "Ctrl+Alt+N",
  toggleAll: "Ctrl+Alt+Home",
  bringToFront: "Ctrl+Alt+T",
  nextNote: "Ctrl+Alt+G",
  manager: "Ctrl+Alt+M",
  search: "Ctrl+Alt+F",
  quickCapture: "Ctrl+Alt+V",
  recentNotes: "Ctrl+Alt+O",
  // Not one of SMemo's keys: the same as Memoa's own, free in both presets.
  quickInbox: "Ctrl+Alt+I",
};

/**
 * A hotkey added in an update must not take a key the user already gave another action: if the
 * new action's default is in use, it starts unassigned (the user can pick one in Settings).
 */
export function dedupeNewHotkey(map: HotkeyMap, action: HotkeyAction): HotkeyMap {
  const key = map[action];

  const taken = HOTKEY_ACTIONS.some((other) => other !== action && map[other] === key);

  return key && taken ? { ...map, [action]: "" } : map;
}

/** Actions added after the first release of the hotkey settings (checked by withNewHotkeys). */
const NEW_HOTKEYS: HotkeyAction[] = ["quickInbox"];

/**
 * Hotkeys that are new in this version and missing from the saved map get their default only when
 * no other action already uses that key. Once saved, the user's own choice is never changed here.
 */
export function withNewHotkeys(saved: unknown, map: HotkeyMap): HotkeyMap {
  const stored = z.record(z.string(), z.unknown()).safeParse(saved);

  const known = stored.success ? stored.data : {};

  return NEW_HOTKEYS.reduce((m, action) => (action in known ? m : dedupeNewHotkey(m, action)), map);
}

/** Two hotkey maps are the same when every action has the same accelerator. */
export function sameHotkeys(a: HotkeyMap, b: HotkeyMap): boolean {
  return HOTKEY_ACTIONS.every((action) => a[action] === b[action]);
}

/**
 * The hotkeys a preset sets, starting from the current ones. Waraqa defaults replace them all.
 * The SMemo style has no shortcut for "bring all to front" or "next note": a key the user chose
 * for those is kept as it is (a key another action of the preset uses is not).
 */
export function presetHotkeys(preset: Exclude<HotkeyPreset, "custom">, current: HotkeyMap): HotkeyMap {
  if (preset === "waraqa") {
    return { ...DEFAULT_HOTKEYS };
  }

  const next: HotkeyMap = { ...SMEMO_HOTKEYS };

  for (const action of ["bringToFront", "nextNote"] as const) {
    const mine = current[action];

    if (mine && mine !== DEFAULT_HOTKEYS[action] && !Object.values(SMEMO_HOTKEYS).includes(mine)) {
      next[action] = mine;
    }
  }

  return next;
}

/** Device-local, never synced. */
export const DeviceSettings = z.object({
  hotkeys: Hotkeys.catch(() => Hotkeys.parse({})),
  /** Which shortcut preset was applied last; "custom" after a key is changed by hand. */
  hotkeyPreset: z.enum(HOTKEY_PRESETS).catch("custom"),
  /** The hotkeys from before a preset was applied ("Restore previous settings"); null when there are none. */
  hotkeyBackup: Hotkeys.nullable().catch(null),
  /** Group shown on the desktop; null = all notes. */
  visibleGroup: z.string().nullable().catch(null),
  /** Quick Inbox saves into this group (by ID, never by name); null or a deleted group = no group. */
  inboxGroupId: z.string().nullable().catch(null),
  /** Where the notes stood before the last grid arrangement, for Undo (note rects, physical px, this device only). */
  gridUndo: z
    .object({
      at: z.number(),
      monitor: z.string(),
      rects: z.array(z.object({ id: z.string(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })),
    })
    .nullable()
    .catch(null),
  fadeUnfocused: z.boolean().catch(false),
  /** A soft shadow under desktop notes (the window keeps its margin for it either way). */
  noteShadow: z.boolean().catch(true),
  /** Pin and roll-up show only while the mouse is over a note; false shows them always. */
  hoverButtons: z.boolean().catch(true),
  /** The note's title shows in its title bar always; false shows it only while the mouse is over the note. */
  showTitle: z.boolean().catch(true),
  /** When a desktop note shows its formatting bar (everything in it is also in the right-click menu). */
  formatBar: z.enum(["focus", "always", "never"]).catch("focus"),
  /** The Windows notification sound for reminders (Settings → This computer); Silent plays none. */
  reminderSound: z.enum(["Reminder", "Default", "Alarm", "Call", "Silent", "File"]).catch("Reminder"),
  /** The .wav file played when reminderSound is File (src-tauri/src/reminders.rs). */
  reminderSoundFile: z.string().catch(""),
  /** The Notes Manager shows cards, or one row per note. */
  managerLayout: z.enum(["grid", "list"]).catch("grid"),
  /** Order of note lists (pinned notes always come first). */
  sortBy: z.enum(SORTS).catch("updated"),
  /** The Google account this device syncs with (the tokens themselves are in Credential Manager). */
  account: z.object({ id: z.string(), name: z.string() }).nullable().catch(null),
  /** Shown to the other devices (Settings → Google Drive sync); empty = "Windows" or "Android". */
  deviceName: z.string().catch(""),
  /** A daily backup into the app's data folder (features/backup); the last one, epoch ms. */
  autoBackup: z.boolean().catch(true),
  lastBackupAt: z.number().catch(0),
  /** How the note finder (command palette) matches; see features/search/methods.ts. */
  searchMethod: z.enum(SEARCH_METHODS).catch("keywords"),
  /** Seconds between checks for other devices' changes (Settings → Google Drive sync). */
  syncEvery: z.number().int().min(5).catch(10),
  /** A notification when another device adds or edits a note. */
  notifyRemote: z.boolean().catch(true),
  /** Android: already asked to allow notifications because of sync (a reminder asks again). */
  notifyAsked: z.boolean().catch(false),
  /** Words the spell check skips, in lower case (right-click a word → Ignore). */
  ignoredWords: z.array(z.string()).catch([]),
  /** Folders shown collapsed in the Notes Manager and the Android drawer (group ids; this device only). */
  collapsedGroups: z.array(z.string()).catch([]),
  /** Windows: the AI interface on 127.0.0.1 (features/ai, docs/ai-interface.md). Off by default; the token is in Credential Manager. */
  aiInterface: AiInterfaceSettings.catch(() => ({ ...AI_DEFAULTS })),
  /** Where this device last wrote the AI mirror in Drive (file ids, made by this app; this device only). */
  aiMirrorIds: z
    .object({
      folderId: z.string().nullable(),
      notesId: z.string().nullable(),
      readmeId: z.string().nullable(),
      // Memoa 2.1: missing in settings saved by 2.0.4, so it falls back to null without losing the rest.
      requestsId: z.string().nullable().catch(null),
    })
    .catch({ folderId: null, notesId: null, readmeId: null, requestsId: null }),
  /**
   * Memoa 2.1: this device acts on the AI request sheet (features/ai/requestSheetRun.ts). null = the
   * platform's default, which is off on both Windows and Android since Memoa 2.1.1: only a device
   * where the user ticked it (after the consent step) reads the sheet. A value saved earlier stays.
   */
  aiRequests: z.boolean().nullable().catch(null),
  /**
   * Memoa 2.1.1: apply valid requests without asking (the user ticked "Apply without approval").
   * Off by default: each request waits in `aiPending` until the user taps Apply or Reject. Even when
   * on, `trash` and `update` (which replaces the whole body) still wait for approval.
   */
  aiAutoApply: z.boolean().catch(false),
  /** Memoa 2.1.1: requests this device claimed and that wait for the user (this device only, at most 20). */
  aiPending: z.array(PendingRequest).catch([]),
  /** The request ids this device answered and today's counts (the sheet's own status isn't trusted). */
  aiRequestsLedger: Ledger.catch(() => ({ ...EMPTY_LEDGER })),
});

export const FORMAT_BAR = DeviceSettings.shape.formatBar.unwrap().options;

export const REMINDER_SOUNDS = DeviceSettings.shape.reminderSound.unwrap().options;

/** The choices for `syncEvery`, in seconds. */
export const SYNC_EVERY = [5, 10, 30, 60, 300] as const;

export type DeviceSettings = z.infer<typeof DeviceSettings>;

/** `dark`: the theme in effect (the setting, or Windows/Android's own when it's "system"). */
type State = { prefs: Prefs; device: DeviceSettings; loaded: boolean; dark: boolean };

export const useSettings = create<State>(() => ({
  prefs: Prefs.parse({}),
  device: DeviceSettings.parse({}),
  loaded: false,
  dark: false,
}));

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)");

let watching = false;

/** Switches html.dark (see index.css) and follows the system theme while the setting is "system". */
function applyTheme(theme: Prefs["theme"]) {
  if (!watching) {
    watching = true;

    systemDark().addEventListener("change", () => applyTheme(useSettings.getState().prefs.theme));
  }

  const dark = theme === "dark" || (theme === "system" && systemDark().matches);

  document.documentElement.classList.toggle("dark", dark);

  useSettings.setState({ dark });
}

/** Overrides index.css's --color-accent; gray removes it, back to the gray scale. */
function applyAccent(accent: Prefs["accent"]) {
  const style = document.documentElement.style;

  const hex = ACCENTS[accent];

  if (hex) {
    style.setProperty("--color-accent", hex);

    style.setProperty("--color-on-accent", "#ffffff");

    return;
  }

  style.removeProperty("--color-accent");

  style.removeProperty("--color-on-accent");
}

const Row = z.object({ value: z.string() });

async function readJson(table: "settings" | "device_settings"): Promise<unknown> {
  const [row] = await select(Row, `SELECT value FROM ${table} WHERE key = 'all'`);

  try {
    return row ? JSON.parse(row.value) : {};
  } catch {
    return {};
  }
}

async function writeDevice(value: DeviceSettings) {
  await execute(
    `INSERT INTO device_settings (key, value) VALUES ('all', $1) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [JSON.stringify(value)],
  );
}

export async function loadSettings() {
  const prefs = Prefs.parse(await readJson("settings"));

  const raw = await readJson("device_settings");

  const parsed = DeviceSettings.parse(raw);

  const savedHotkeys = z.object({ hotkeys: z.unknown() }).safeParse(raw);

  // A hotkey new in this version doesn't take a key the user already gave another action.
  const device = {
    ...parsed,
    hotkeys: withNewHotkeys(savedHotkeys.success ? savedHotkeys.data.hotkeys : {}, parsed.hotkeys),
  };

  applyDocumentLang(prefs.language);

  applyTheme(prefs.theme);

  applyAccent(prefs.accent);

  useSettings.setState({ prefs, device, loaded: true });
}

export async function savePrefs(patch: Partial<Prefs>) {
  const prefs = { ...useSettings.getState().prefs, ...patch };

  // Only the patch is written: a full row would record every default as this user's choice, and drop
  // settings a newer app version added. Both would then sync to the other devices.
  await execute(
    `INSERT INTO settings (key, value) VALUES ('all', $1) ON CONFLICT(key) DO UPDATE
     SET value = CASE WHEN json_valid(value) THEN json_patch(value, excluded.value) ELSE excluded.value END`,
    [JSON.stringify(patch)],
  );

  useSettings.setState({ prefs });

  applyDocumentLang(prefs.language);

  applyTheme(prefs.theme);

  applyAccent(prefs.accent);

  await notifyChange({ type: "settings" });
}

export async function saveDevice(patch: Partial<DeviceSettings>) {
  const device = { ...useSettings.getState().device, ...patch };

  await writeDevice(device);

  useSettings.setState({ device });

  await notifyChange({ type: "device" });
}

/** Current-language translator for components; re-renders when the language changes. */
export function useT() {
  const lang = useSettings((s) => s.prefs.language);

  return useCallback((key: Key, vars?: Vars) => translate(lang, key, vars), [lang]);
}
