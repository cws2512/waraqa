import { listGroups } from "../groups/groups";
import { appendText, createNote, fromText, getNote, listNotes, updateNote, type NotePatch } from "../notes/notes";
import { useSettings } from "../settings/settings";
import type { NoteOps } from "./apply";

/**
 * The app's note functions as AI requests use them, from the 127.0.0.1 endpoint (bridge.ts) and the
 * request sheet (requestSheetRun.ts) alike: changes are saved, synced, kept in the note's history and
 * shown like any other edit.
 */
export const ops: NoteOps = {
  list: listNotes,
  create: async ({ title, text, color, groupId }) => {
    const { prefs } = useSettings.getState();

    return createNote({
      title,
      color: color ?? prefs.noteColor,
      font_family: prefs.noteFontFamily,
      font_size: prefs.noteFontSize,
      group_id: groupId,
      ...fromText(text),
    });
  },
  update: async (id, { title, text, color }) => {
    const patch: NotePatch = {};

    if (title !== undefined) {
      patch.title = title;
    }

    if (text !== undefined) {
      Object.assign(patch, fromText(text));
    }

    if (color !== undefined) {
      patch.color = color;
    }

    await updateNote(id, patch);
  },
  append: async (id, text) => {
    const note = await getNote(id);

    const body = note ? appendText(note.content, note.content_text, text) : null;

    if (!body) {
      return false;
    }

    await updateNote(id, body);

    return true;
  },
  trash: (id) => updateNote(id, { trashed_at: Date.now() }),
  groupIds: async () => (await listGroups()).map((g) => g.id),
};
