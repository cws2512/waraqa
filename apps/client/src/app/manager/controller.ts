import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { z } from "zod";
import { error as logError } from "@tauri-apps/plugin-log";
import { applyAiInterface } from "../../features/ai/bridge";
import { startMirror } from "../../features/ai/mirrorRun";
import { startRequestSheet } from "../../features/ai/requestSheetRun";
import * as desktop from "../../features/desktop/desktop";
import { applyHotkeys } from "../../features/desktop/hotkeys";
import { listenForInbox, openInbox } from "../../features/inbox/capture";
import { refreshTray, type TrayActions } from "../../features/desktop/tray";
import { seedDefaultTemplates } from "../../features/notes/seedTemplates";
import { autoBackup } from "../../features/backup/backup";
import { openPalette, openRecentNotes } from "../../features/search/Palette";
import { dueAt, listPending } from "../../features/reminders/reminders";
import { loadSettings, useSettings } from "../../features/settings/settings";
import { notifyRemote } from "../../features/sync/notify";
import { flushSync, startSync, syncNow, syncOnFocus, syncSoon } from "../../features/sync/sync";
import { translate } from "../../i18n";
import { debounce } from "../../lib/debounce";
import { onChange } from "../../lib/events";
import { locate, setView } from "./view";

// The desktop controller: there is exactly one, in the manager window, which stays alive in the tray.

export async function showManager() {
  const win = getCurrentWindow();

  await win.unminimize();

  await win.show();

  await win.setFocus();
}

const actions: TrayActions = {
  newNote: desktop.newNote,
  quickCapture: desktop.captureClipboard,
  quickInbox: openInbox,
  showAll: desktop.showAll,
  hideAll: desktop.hideAll,
  showOpenWindows: desktop.showOpenNotes,
  rollUpWindows: desktop.rollUpAll,
  expandWindows: desktop.expandAll,
  toggleOnTopWindows: desktop.toggleAlwaysOnTopAll,
  bringToFront: desktop.bringToFront,
  cascade: desktop.cascade,
  arrangeGrid,
  undoGrid: desktop.undoGrid,
  showGroup: desktop.showGroup,
  manager: () => {
    setView({ kind: "notes" });

    return showManager();
  },
  syncNow,
  settings: () => {
    setView({ kind: "settings" });

    return showManager();
  },
  quit: async () => {
    // Edits from the last moments go up first (at most a few seconds' wait).
    await flushSync(5_000);

    return invoke("quit");
  },
};

/** Grid arrangement from the tray; says so when some notes had no room and stayed where they were. */
async function arrangeGrid() {
  const { left } = await desktop.arrangeGrid();

  if (left > 0) {
    const lang = useSettings.getState().prefs.language;

    await invoke("show_info", { title: translate(lang, "app.name"), text: translate(lang, "grid.left", { n: left }) });
  }
}

async function scheduleReminders() {
  const { prefs, device } = useSettings.getState();

  const lang = prefs.language;

  const items = (await listPending()).map((r) => ({
    reminderId: r.id,
    noteId: r.note_id,
    dueAt: dueAt(r),
    title: r.title || translate(lang, "note.untitled"),
    body: translate(lang, "reminder.due"),
    sound: device.reminderSound,
    soundFile: device.reminderSound === "File" && device.reminderSoundFile ? device.reminderSoundFile : null,
  }));

  await invoke("set_reminders", { items });
}

function applyLanguage() {
  const lang = useSettings.getState().prefs.language;

  void getCurrentWindow().setTitle(`${translate(lang, "app.name")} — ${translate(lang, "manager.title")}`);

  // The taskbar jump list's tasks, in the UI language (src-tauri/src/jumplist.rs).
  void invoke("set_jump_list", {
    newNote: translate(lang, "hotkey.newNote"),
    find: translate(lang, "hotkey.search"),
  }).catch((e: unknown) => console.error("jump list", e));
}

function applyDeviceHotkeys() {
  return applyHotkeys(useSettings.getState().device.hotkeys, {
    newNote: desktop.newNote,
    quickCapture: desktop.captureClipboard,
    toggleAll: desktop.toggleAll,
    bringToFront: desktop.bringToFront,
    nextNote: desktop.focusNextNote,
    manager: actions.manager,
    search: findNote,
    recentNotes,
    quickInbox: openInbox,
  });
}

function findNote() {
  openPalette();

  return showManager();
}

/** Recent notes (Ctrl+Alt+O, SMemo's key): the finder on the recently edited notes, in the manager. */
function recentNotes() {
  openRecentNotes();

  return showManager();
}

/** A taskbar jump list task, from this start or (as a `jump` event) from a later one. */
function runJump(action: string | null) {
  if (action === "newNote") {
    void desktop.newNote();
  } else if (action === "search") {
    void findNote();
  }
}

const Fired = z.object({ noteId: z.string() });

/** The manager or a note window has focus: the user sees synced changes arrive, no need to notify. */
async function usingApp() {
  return (await getCurrentWindow().isFocused()) || (await invoke<boolean>("note_focused"));
}

export async function startDesktop() {
  await loadSettings();

  // The built-in Korean work templates, once (the user may edit or delete them afterwards).
  await seedDefaultTemplates();

  applyLanguage();

  await desktop.restoreVisible();

  await refreshTray(actions);

  await applyDeviceHotkeys();

  await scheduleReminders();

  // Typing saves often; one reschedule per burst is enough.
  const reschedule = debounce(() => void scheduleReminders(), 500);

  await listen<string>("jump", (e) => runJump(e.payload));

  // Quick Inbox: the window sends the line, the manager saves it.
  await listenForInbox();

  // The AI interface on 127.0.0.1, if it was left on (Settings → This computer).
  // Only turning it on or off restarts it: the port it picked is saved back into the same setting.
  let aiApplied = useSettings.getState().device.aiInterface.enabled;

  const applyAi = () =>
    void applyAiInterface().catch((e: unknown) => logError(`AI interface could not start: ${String(e)}`));

  applyAi();

  // The Drive mirror folder for outside AIs (Settings → Google Drive sync), beside sync.
  await startMirror();

  // The AI request sheet stays off until the user turns it on here (Memoa 2.1.1: off by default).
  startRequestSheet(false, "Windows");

  runJump(await invoke<string | null>("take_launch"));

  await listen<string>(desktop.LOCATE, (e) => {
    locate(e.payload);

    void showManager();
  });

  await onChange((change) => {
    if (change.type !== "device" && change.source !== "sync") {
      syncSoon();
    }

    if (change.type === "settings" || change.type === "device") {
      void loadSettings().then(() => {
        applyLanguage();

        void refreshTray(actions);

        void applyDeviceHotkeys();

        reschedule();

        const ai = useSettings.getState().device.aiInterface.enabled;

        if (ai !== aiApplied) {
          aiApplied = ai;

          applyAi();
        }
      });
    }

    if (change.type === "group") {
      void refreshTray(actions);
    }

    if (change.type === "note" || change.type === "reminder") {
      reschedule();
    }

    if (change.type === "note" && change.source === "sync") {
      void desktop.openCreated(change.created ?? []);

      void notifyRemote(change.ids ?? [], change.created ?? [], usingApp);
    }
  });

  void startSync();

  // Coming back to the app syncs: the manager or a note window (which asks with an event) gets focus.
  await getCurrentWindow().onFocusChanged(({ payload }) => payload && syncOnFocus());

  await listen("sync:focus", syncOnFocus);

  // Checked hourly; it only writes once a day.
  void autoBackup();

  setInterval(() => void autoBackup(), 3_600_000);

  await listen("reminder:due", (e) => {
    const fired = Fired.safeParse(e.payload);

    if (fired.success) {
      void desktop.openNote(fired.data.noteId);
    }
  });
}
