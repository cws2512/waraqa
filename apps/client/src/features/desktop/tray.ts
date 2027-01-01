import { defaultWindowIcon } from "@tauri-apps/api/app";
import { CheckMenuItem, IconMenuItem, Menu, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { TrayIcon } from "@tauri-apps/api/tray";
import { translate, type Key } from "../../i18n";
import type { IconName } from "../../lib/Icon";
import { menuIcon } from "../../lib/menuIcon";
import { listGroups } from "../groups/groups";
import { flattenTree } from "../groups/tree";
import { useSettings } from "../settings/settings";

export type TrayActions = {
  newNote: () => unknown;
  quickCapture: () => unknown;
  /** The one-line Quick Inbox box (features/inbox). */
  quickInbox: () => unknown;
  showAll: () => unknown;
  hideAll: () => unknown;
  /** Batch commands for the note windows open right now (never open a closed note). */
  showOpenWindows: () => unknown;
  rollUpWindows: () => unknown;
  expandWindows: () => unknown;
  toggleOnTopWindows: () => unknown;
  bringToFront: () => unknown;
  cascade: () => unknown;
  /** Grid arrangement of the notes shown on the screen under the mouse, and its one-step Undo. */
  arrangeGrid: () => unknown;
  undoGrid: () => unknown;
  showGroup: (id: string | null) => unknown;
  manager: () => unknown;
  settings: () => unknown;
  syncNow: () => unknown;
  quit: () => unknown;
};

const TRAY_ID = "main";

// Kept so the tray resource isn't dropped while the app runs.
let tray: TrayIcon | null = null;

/** Creates the tray icon, or rebuilds its menu (language, groups or shown group changed). */
export async function refreshTray(actions: TrayActions) {
  const { prefs, device } = useSettings.getState();

  const t = (key: Key) => translate(prefs.language, key);

  const item = async (text: string, icon: IconName, action: () => unknown) =>
    IconMenuItem.new({ text, icon: await menuIcon(icon), action: () => void action() });

  const separator = () => PredefinedMenuItem.new({ item: "Separator" });

  const groups = await listGroups();

  const groupItems = await Promise.all([
    CheckMenuItem.new({
      text: t("manager.allNotes"),
      checked: device.visibleGroup === null,
      action: () => void actions.showGroup(null),
    }),
    // Subgroups under their group, a step further in (Memoa 2.0).
    ...flattenTree(groups).map(({ group: g, depth }) =>
      CheckMenuItem.new({
        text: `${"\u2003".repeat(depth)}${g.name}`,
        checked: device.visibleGroup === g.id,
        action: () => void actions.showGroup(g.id),
      }),
    ),
  ]);

  const menu = await Menu.new({
    items: [
      await item(t("manager.newNote"), "plus", actions.newNote),
      await item(t("tray.quickCapture"), "paste", actions.quickCapture),
      await item(t("tray.quickInbox"), "inbox", actions.quickInbox),
      await separator(),
      await item(t("tray.showAll"), "eye", actions.showAll),
      await item(t("tray.hideAll"), "eyeOff", actions.hideAll),
      await item(t("tray.bringToFront"), "layers", actions.bringToFront),
      await item(t("tray.cascade"), "copy", actions.cascade),
      await Submenu.new({ text: t("tray.showGroup"), icon: await menuIcon("folder"), items: groupItems }),
      // Working with the windows open now: hide/show for screen sharing, roll up/expand, always on top.
      await Submenu.new({
        text: t("tray.openWindows"),
        icon: await menuIcon("grid"),
        items: [
          await item(t("tray.hideOpenAll"), "eyeOff", actions.hideAll),
          await item(t("tray.showOpenAll"), "eye", actions.showOpenWindows),
          await separator(),
          await item(t("tray.rollUpAll"), "up", actions.rollUpWindows),
          await item(t("tray.expandAll"), "down", actions.expandWindows),
          await item(t("tray.toggleOnTopAll"), "pin", actions.toggleOnTopWindows),
          await separator(),
          await item(t("tray.arrangeGrid"), "grid", actions.arrangeGrid),
          // Only while there is an arrangement to undo (the snapshot is a device setting).
          await IconMenuItem.new({
            text: t("tray.undoGrid"),
            icon: await menuIcon("undo"),
            enabled: device.gridUndo !== null,
            action: () => void actions.undoGrid(),
          }),
        ],
      }),
      await separator(),
      await item(t("manager.title"), "grid", actions.manager),
      await item(t("tray.syncNow"), "sync", actions.syncNow),
      await item(t("manager.settings"), "settings", actions.settings),
      await separator(),
      await item(t("tray.quit"), "logOut", actions.quit),
    ],
  });

  tray ??= await TrayIcon.getById(TRAY_ID);

  if (tray) {
    await tray.setMenu(menu);

    await tray.setTooltip(t("app.name"));

    return;
  }

  tray = await TrayIcon.new({
    id: TRAY_ID,
    icon: (await defaultWindowIcon()) ?? undefined,
    tooltip: t("app.name"),
    menu,
    showMenuOnLeftClick: false,
    // A double-click is just two clicks here: it opens the manager too, and never makes a note.
    action: (e) => {
      if (e.type === "Click" && e.button === "Left" && e.buttonState === "Up") {
        void actions.manager();
      }
    },
  });
}
