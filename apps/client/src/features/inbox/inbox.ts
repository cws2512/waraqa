import { z } from "zod";

// Quick Inbox (Windows): a hotkey opens a one-line box; Enter saves the line as a new note in the
// Inbox group chosen in Settings, without opening its window. This file is the pure part; the
// window is app/inbox/InboxWindow.tsx and the saving is capture.ts (in the manager).

/** The event the Inbox window sends with the typed line; the manager saves it. */
export const INBOX_CAPTURE = "inbox:capture";

/** The event that empties and focuses an Inbox window that is already open (windows.rs open_inbox). */
export const INBOX_RESET = "inbox:reset";

/** Longest line the box takes. */
export const INBOX_MAX = 2000;

export const InboxCapture = z.object({ text: z.string().max(INBOX_MAX) });

/**
 * What a key does in the Inbox box. While the IME composes (Korean, for one), Enter only confirms
 * the syllable and Esc cancels the composition, so both belong to the IME then.
 */
export function inboxKey(key: string, composing: boolean): "submit" | "close" | null {
  if (composing) {
    return null;
  }

  if (key === "Enter") {
    return "submit";
  }

  return key === "Escape" ? "close" : null;
}

/** The group a Quick Inbox note goes to: the chosen Inbox group while it exists, else no group. */
export function inboxGroupOf(chosen: string | null, groups: { id: string }[]): string | null {
  return chosen && groups.some((g) => g.id === chosen) ? chosen : null;
}

/** The text to save, or null when there is nothing but spaces. */
export function inboxText(text: string): string | null {
  const clean = text.trim().slice(0, INBOX_MAX);

  return clean ? clean : null;
}
