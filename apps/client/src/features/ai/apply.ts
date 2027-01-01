import { planRequest, toAiNote, type AiInterfaceSettings, type AiOutcome, type NoteFacts } from "./protocol";

/** The app's note functions the AI interface uses (injected, so this stays testable without Tauri). */
export type NoteOps = {
  /** Every note as stored, trash and local-only ones included (planRequest hides those). */
  list: () => Promise<NoteFacts[]>;
  /** Creates a note from plain text; returns its id. */
  create: (note: { title: string; text: string; color?: string; groupId: string | null }) => Promise<string>;
  /** Changes title, text or color (only those given). */
  update: (id: string, patch: { title?: string; text?: string; color?: string }) => Promise<void>;
  /** Adds text below the body, keeping its formatting; false when the body can't be added to safely. */
  append: (id: string, text: string) => Promise<boolean>;
  /** Moves the note to the trash (never a permanent delete). */
  trash: (id: string) => Promise<void>;
  /** Group ids that exist, so a request can't file a note under a made-up group. */
  groupIds: () => Promise<string[]>;
};

/**
 * Answers one request: checks it against the rules (planRequest) with the notes as they are now, then
 * does what it asks with the app's usual functions, so the change is saved, synced and shown like any
 * other. Returns the outcome for aiReply.
 */
export async function handleAiRequest(raw: unknown, settings: AiInterfaceSettings, ops: NoteOps): Promise<AiOutcome> {
  const notes = await ops.list();

  const plan = planRequest(raw, notes, settings);

  if (!plan.ok) {
    return plan;
  }

  const action = plan.action;

  const after = async (id: string): Promise<AiOutcome> => {
    const note = (await ops.list()).find((n) => n.id === id);

    return note ? { ok: true, note: toAiNote(note) } : { ok: false, error: "not_found" };
  };

  switch (action.kind) {
    case "read":
      return { ok: true, notes: action.notes };

    case "create": {
      if (action.groupId !== null && !(await ops.groupIds()).includes(action.groupId)) {
        return { ok: false, error: "not_found" };
      }

      return after(await ops.create(action));
    }

    case "update":
      await ops.update(action.id, { title: action.title, text: action.text, color: action.color });

      return after(action.id);

    case "trash":
      await ops.trash(action.id);

      return { ok: true };

    case "append":
      if (!(await ops.append(action.id, action.text))) {
        return { ok: false, error: "unsupported" };
      }

      return after(action.id);
  }
}
