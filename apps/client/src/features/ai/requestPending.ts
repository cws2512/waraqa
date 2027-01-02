import { z } from "zod";
import { AiRequest, type NoteFacts } from "./protocol";
import { cellsOf, type MemoaCells } from "./requestSheet";

/**
 * Approval before writing (Memoa 2.1.1, docs/ai-request-sheet.md): a valid request from the sheet no
 * longer changes a note by itself. This device claims the row (K = claimed), keeps the request in a
 * local waiting list (device setting `aiPending`, never synced) and shows it in Settings with a
 * before → after preview; only the user's Apply changes the note, and Reject leaves it as it is.
 * Pure functions here; requestProcess.ts and requestSheetRun.ts use them.
 */

/** Requests waiting on this device at most (decided ones still count until their answer is written). */
export const MAX_PENDING = 20;

/** A request nobody decided within this time expires: the note stays as it is, the row says why. */
export const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60_000;

const Cells = z.tuple([z.enum(["claimed", "done", "rejected", "error"]), z.string(), z.string(), z.string()]);

export const PendingRequest = z.object({
  /** The row's request_id (column A). */
  requestId: z.string().min(1),
  /** The sheet row it was read from; checked again before writing (rows can move). */
  row: z.number().int().min(2),
  /** The request sheet's Drive id. */
  sheetId: z.string().min(1),
  /** Column B, a label the assistant chose (not proof of who wrote the row). */
  agent: z.string(),
  request: AiRequest,
  /** When this device claimed the row (epoch ms). */
  at: z.number().int(),
  /** How this device signed the claim (column N), to find the row again. */
  by: z.string(),
  /** The user's decision (or the expiry), as columns K–N, until it is written to the sheet. */
  answer: Cells.optional(),
});

export type PendingRequest = z.infer<typeof PendingRequest>;

type WriteOp = "create" | "update" | "append" | "trash";

/**
 * Whether a request waits for the user. Always, unless the user ticked "Apply without approval";
 * even then a trash and an update (which replaces the whole body as plain text) wait.
 */
export function needsApproval(op: WriteOp, autoApply: boolean): boolean {
  return !autoApply || op === "trash" || op === "update";
}

/** How many more requests may wait now. */
export function room(list: readonly PendingRequest[]): number {
  return Math.max(0, MAX_PENDING - list.length);
}

/** The requests still waiting for the user (not yet decided), oldest first. */
export function waiting(list: readonly PendingRequest[]): PendingRequest[] {
  return list.filter((p) => !p.answer).sort((a, b) => a.at - b.at);
}

/** Sets the answer of the request `requestId` if nobody decided it yet. */
export function decide(list: readonly PendingRequest[], requestId: string, answer: MemoaCells): PendingRequest[] {
  return list.map((p) => (p.requestId === requestId && !p.answer ? { ...p, answer } : p));
}

/** Requests older than PENDING_MAX_AGE_MS that nobody decided: answered as `expired` (no note changes). */
export function expired(list: readonly PendingRequest[], now: Date, by: string): Map<string, MemoaCells> {
  const out = new Map<string, MemoaCells>();

  for (const p of list) {
    if (!p.answer && now.getTime() - p.at > PENDING_MAX_AGE_MS) {
      out.set(p.requestId, ["rejected", "expired", now.toISOString(), by]);
    }
  }

  return out;
}

/**
 * Where the request's row is now in `values` (the sheet's rows, row 1 = header): its saved row if
 * that still holds the same request id with this device's claim, else the one row that does, or null.
 * Nothing is written to a row that no longer carries the claim (someone edited or removed it).
 */
export function locate(values: readonly (readonly unknown[])[], p: PendingRequest): number | null {
  const ours = (r: readonly unknown[] | undefined) => {
    const c = cellsOf(r ?? []);

    return c[0] === p.requestId && c[10] === "claimed" && c[13] === p.by;
  };

  if (ours(values[p.row - 1])) {
    return p.row;
  }

  const found: number[] = [];

  values.forEach((r, i) => {
    if (i > 0 && ours(r)) {
      found.push(i + 1);
    }
  });

  return found.length === 1 ? (found[0] ?? null) : null;
}

/** What a round changed in the list, applied to the list as it is by then (the user may have decided meanwhile). */
export type PendingDelta = {
  added: PendingRequest[];
  /** Request ids whose answer was written to the sheet, or can't be written any more. */
  done: string[];
  /** Answers for requests that expired this round. */
  expired: Map<string, MemoaCells>;
};

export function mergePending(list: readonly PendingRequest[], d: PendingDelta): PendingRequest[] {
  const done = new Set(d.done);

  const kept = list
    .filter((p) => !done.has(p.requestId))
    .map((p) => {
      const answer = d.expired.get(p.requestId);

      return answer && !p.answer ? { ...p, answer } : p;
    });

  const have = new Set(kept.map((p) => p.requestId));

  return [...kept, ...d.added.filter((p) => !have.has(p.requestId))].slice(0, MAX_PENDING);
}

const PREVIEW_LINES = 4;

const PREVIEW_CHARS = 300;

/** The first few lines of a text, for the preview. */
export function snippet(text: string): string {
  const lines = text.split("\n").slice(0, PREVIEW_LINES).join("\n");

  const cut = lines.length > PREVIEW_CHARS ? `${lines.slice(0, PREVIEW_CHARS)}…` : lines;

  return cut.length < text.length && !cut.endsWith("…") ? `${cut}…` : cut;
}

/** What the Settings list shows for one request: the note and what would change. */
export type Preview = {
  op: WriteOp;
  /** The note's current title, or null for a new note or a note that isn't there any more. */
  noteTitle: string | null;
  noteId: string | null;
  missing: boolean;
  title: { before: string; after: string } | null;
  text: { before: string; after: string } | null;
  /** update with text: the whole body is replaced by plain text. */
  replacesBody: boolean;
  /** append: `text.after` is what goes below the body. */
  appends: boolean;
  toTrash: boolean;
};

export function previewOf(request: AiRequest, note: NoteFacts | undefined): Preview {
  const op = request.op as WriteOp;

  const base = {
    op,
    noteTitle: note?.title ?? null,
    noteId: "id" in request ? request.id : null,
    missing: op !== "create" && !note,
    replacesBody: false,
    appends: false,
    toTrash: false,
  };

  switch (request.op) {
    case "create":
      return {
        ...base,
        title: { before: "", after: request.title },
        text: { before: "", after: snippet(request.text) },
      };

    case "update":
      return {
        ...base,
        title: request.title === undefined ? null : { before: note?.title ?? "", after: request.title },
        text:
          request.text === undefined
            ? null
            : { before: snippet(note?.content_text ?? ""), after: snippet(request.text) },
        replacesBody: request.text !== undefined,
      };

    case "append":
      return {
        ...base,
        title: null,
        text: { before: snippet(note?.content_text ?? ""), after: snippet(request.text) },
        appends: true,
      };

    case "trash":
      return { ...base, title: null, text: null, toTrash: true };

    default:
      return { ...base, title: null, text: null };
  }
}
