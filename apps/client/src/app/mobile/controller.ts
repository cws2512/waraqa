import { autoBackup } from "../../features/backup/backup";
import { seedDefaultTemplates } from "../../features/notes/seedTemplates";
import { loadSettings } from "../../features/settings/settings";
import { notifyRemote } from "../../features/sync/notify";
import { listen } from "@tauri-apps/api/event";
import { startMirror } from "../../features/ai/mirrorRun";
import { startRequestSheet } from "../../features/ai/requestSheetRun";
import { noteHidden, resumeSync, startSync, syncNow, syncSoon } from "../../features/sync/sync";
import { debounce } from "../../lib/debounce";
import { onChange } from "../../lib/events";
import { scheduleMobileReminders } from "./reminders";

/** Android's counterpart of startDesktop: settings, reminders, and sync after edits and whenever the app comes back. */
export async function startMobile() {
  document.documentElement.classList.add("mobile");

  await loadSettings();

  // The built-in Korean work templates, once (the user may edit or delete them afterwards).
  await seedDefaultTemplates();

  // Typing saves often; one reschedule per burst is enough.
  const reschedule = debounce(() => void scheduleMobileReminders().catch((e: unknown) => console.error(e)), 500);

  reschedule();

  await onChange((change) => {
    if (change.type !== "device" && change.source !== "sync") {
      syncSoon();
    }

    if (change.type === "settings" || change.type === "device") {
      void loadSettings().then(reschedule);
    }

    if (change.type === "note" || change.type === "reminder") {
      reschedule();
    }

    // Shown only if the app is in the background (the sync when leaving it can land after that).
    if (change.type === "note" && change.source === "sync" && change.ids) {
      void notifyRemote(change.ids, change.created ?? [], async () => document.visibilityState === "visible");
    }
  });

  // Back in the app. Several of these usually come together (visibilitychange, focus, Android's
  // resume event); resumeSync is cheap when called twice, and the rest runs at most once a second.
  let lastBack = 0;

  const back = () => {
    resumeSync();

    if (Date.now() - lastBack > 1_000) {
      lastBack = Date.now();

      // Clears notifications of reminders finished elsewhere while the app slept.
      reschedule();

      void autoBackup();
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      back();
    } else {
      noteHidden();

      // Leaving the app: upload the last edits now, before Android freezes it (best effort).
      syncNow();
    }
  });

  // Android doesn't always send visibilitychange (the screen turning off and on with the app open,
  // coming back from another app's screen): its own resume event and window focus cover those.
  window.addEventListener("focus", back);

  window.addEventListener("pageshow", back);

  await listen("app-resumed", back);

  await listen("app-suspended", noteHidden);

  void startSync();

  // The Drive mirror folder for outside AIs (Settings → Google Drive sync), beside sync.
  await startMirror();

  // The AI request sheet stays off until the user turns it on here (off by default, like Windows).
  startRequestSheet(false, "Android");

  void autoBackup();
}
