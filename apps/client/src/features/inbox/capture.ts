import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { translate } from "../../i18n";
import { listGroups } from "../groups/groups";
import { createNote, fromText } from "../notes/notes";
import { useSettings } from "../settings/settings";
import { INBOX_CAPTURE, InboxCapture, inboxGroupOf, inboxText } from "./inbox";

/**
 * Saves the line as a new note in the Inbox group. Offline first: it is one local insert, and the
 * usual change event lets sync send it up when Google Drive can be reached. No window opens.
 */
export async function saveToInbox(text: string) {
  const clean = inboxText(text);

  if (clean === null) {
    return;
  }

  const { prefs, device } = useSettings.getState();

  await createNote({
    color: prefs.noteColor,
    font_family: prefs.noteFontFamily,
    font_size: prefs.noteFontSize,
    group_id: inboxGroupOf(device.inboxGroupId, await listGroups()),
    ...fromText(clean),
  });
}

/** The Quick Inbox hotkey and tray item: opens the one-line box (windows.rs open_inbox). */
export function openInbox() {
  const lang = useSettings.getState().prefs.language;

  return invoke("open_inbox", { windowTitle: translate(lang, "inbox.title") });
}

/** The manager saves what the Inbox window sends: that window can't write to the database. */
export function listenForInbox() {
  return listen(INBOX_CAPTURE, (e) => {
    const parsed = InboxCapture.safeParse(e.payload);

    if (parsed.success) {
      void saveToInbox(parsed.data.text);
    }
  });
}
