import { z } from "zod";
import { REQUEST_COLUMNS } from "./mirror";
import { AiRequest, type AiError, type AiOutcome } from "./protocol";

/**
 * The request sheet (Memoa 2.1, docs/ai-request-sheet.md), as pure functions: which rows to act on,
 * what each row asks for, and what Memoa writes back. An assistant adds rows to the `requests` tab of
 * `Memoa_AI_Bridge/Memoa_AI_Requests`; Memoa checks each with the same rules as the 127.0.0.1
 * endpoint (protocol.ts `planRequest`, through apply.ts) and fills in only columns K–N of the row.
 */

export const REQUESTS_TAB = "requests";

export const GUIDE_TAB = "guide";

/** The assistants that may add rows. Every one signs in as the owner, so this is a label, not proof. */
export const AGENTS = ["pickle", "duet", "muse", "dots", "helium"] as const;

/** Body text in one row: a Google Sheets cell holds about 50 000 characters, so stay well below. */
export const SHEET_MAX_TEXT = 40_000;

/** Rows acted on in one read, and in one day (this device); trash has its own, smaller limits. */
export const LIMITS = { perRead: 20, perDay: 100, trashPerRead: 3, trashPerDay: 10 } as const;

/** Column positions (0-based) in a row, A–N. */
const COL = Object.fromEntries(REQUEST_COLUMNS.map((c, i) => [c, i])) as Record<
  (typeof REQUEST_COLUMNS)[number],
  number
>;

/** The first column Memoa writes (K, status); A–J are the assistant's and are only ever read. */
export const FIRST_MEMOA_COLUMN = "K";

export const LAST_MEMOA_COLUMN = "N";

/**
 * Why a row is refused, besides the protocol's own errors. `user_rejected`: the user tapped Reject;
 * `expired`: nobody decided within 7 days (Memoa 2.1.1, requestPending.ts).
 */
export type SheetError =
  AiError | "duplicate" | "agent_not_allowed" | "too_large" | "limit" | "user_rejected" | "expired";

export type RowStatus = "claimed" | "done" | "rejected" | "error";

/** A row's cells as strings (Sheets may hand back numbers or booleans), padded to A–N. */
export function cellsOf(row: readonly unknown[]): string[] {
  return REQUEST_COLUMNS.map((_, i) => {
    const v = row[i];

    return v === undefined || v === null ? "" : String(v).trim();
  });
}

/** Row 1 must be exactly the columns, in order: anything else means the columns may have moved. */
export function headerOk(values: readonly (readonly unknown[])[]): boolean {
  const first = values[0];

  if (!first) {
    return false;
  }

  const cells = cellsOf(first);

  return (
    REQUEST_COLUMNS.every((c, i) => cells[i] === c) &&
    first.slice(REQUEST_COLUMNS.length).every((v) => !String(v ?? "").trim())
  );
}

/** `base_updated_at` as notes.json gives it (ISO time), or as epoch ms. */
export function parseBase(cell: string): number | null {
  if (/^\d{10,16}$/.test(cell)) {
    return Number(cell);
  }

  if (!/^\d{4}-\d{2}-\d{2}T/.test(cell)) {
    return null;
  }

  const ms = Date.parse(cell);

  return Number.isNaN(ms) ? null : ms;
}

type Fields = Record<(typeof REQUEST_COLUMNS)[number], string>;

function fieldsOf(cells: string[]): Fields {
  return Object.fromEntries(REQUEST_COLUMNS.map((c) => [c, cells[COL[c]] ?? ""])) as Fields;
}

/** Which of G–J (and E–F) each operation takes; a filled cell outside its list makes the row invalid. */
const TAKES: Record<string, (keyof Fields)[]> = {
  create: ["title", "text", "color", "group_id"],
  update: ["note_id", "base_updated_at", "title", "text", "color"],
  append: ["note_id", "base_updated_at", "text"],
  trash: ["note_id", "base_updated_at"],
};

const OPTIONAL: (keyof Fields)[] = ["note_id", "base_updated_at", "title", "text", "color", "group_id"];

/** What one row asks for, as the protocol's request; or why it can't be one. */
export function rowToRequest(cells: string[]): { ok: true; request: AiRequest } | { ok: false; error: SheetError } {
  const f = fieldsOf(cells);

  const takes = TAKES[f.op];

  if (!takes) {
    return { ok: false, error: "invalid" };
  }

  if (OPTIONAL.some((k) => f[k] !== "" && !takes.includes(k))) {
    return { ok: false, error: "invalid" };
  }

  if (f.text.length > SHEET_MAX_TEXT) {
    return { ok: false, error: "too_large" };
  }

  const opt = (k: keyof Fields) => (f[k] === "" ? {} : { [k]: f[k] });

  let raw: unknown;

  if (f.op === "create") {
    raw = {
      op: "create",
      title: f.title,
      text: f.text,
      ...(f.color ? { color: f.color } : {}),
      ...(f.group_id ? { groupId: f.group_id } : {}),
    };
  } else {
    const base = parseBase(f.base_updated_at);

    if (base === null || !f.note_id) {
      return { ok: false, error: "invalid" };
    }

    const common = { op: f.op, id: f.note_id, baseUpdatedAt: base };

    raw =
      f.op === "update"
        ? { ...common, ...opt("title"), ...opt("text"), ...opt("color") }
        : f.op === "append"
          ? { ...common, text: f.text }
          : common;
  }

  const parsed = AiRequest.safeParse(raw);

  return parsed.success ? { ok: true, request: parsed.data } : { ok: false, error: "invalid" };
}

/** What this device already did: request ids it wrote a result for, and today's counts. */
export const Ledger = z.object({
  done: z.array(z.string()).catch([]),
  day: z.string().catch(""),
  total: z.number().int().catch(0),
  trash: z.number().int().catch(0),
});

export type Ledger = z.infer<typeof Ledger>;

export const EMPTY_LEDGER: Ledger = { done: [], day: "", total: 0, trash: 0 };

/** The ledger keeps this many request ids (the newest). */
const KEEP_DONE = 2000;

/** One row to act on. `row` is the sheet's row number (1 = header). */
export type Decision =
  | { kind: "apply"; row: number; requestId: string; request: AiRequest }
  | { kind: "reject"; row: number; requestId: string; error: SheetError };

export type Plan = { ok: false; reason: "header" } | { ok: true; decisions: Decision[] };

/** The local day, YYYY-MM-DD, that the daily limits count in. */
export function dayOf(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");

  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * Which rows to act on now, and how. Skips rows that already have a status, rows this device already
 * answered (the ledger, not the sheet's status, decides: an assistant can clear or fake a status), and
 * empty rows. Refuses a request id used by an earlier row, unknown agents and malformed rows. Keeps to
 * the limits: past `perRead` (or `trashPerRead` for trash) rows wait for the next read; past a daily
 * limit they are refused as `limit`.
 */
export function planSheet(values: readonly (readonly unknown[])[], ledger: Ledger, today: string): Plan {
  if (!headerOk(values)) {
    return { ok: false, reason: "header" };
  }

  const done = new Set(ledger.done);

  const seen = new Set<string>();

  let total = ledger.day === today ? ledger.total : 0;

  let trash = ledger.day === today ? ledger.trash : 0;

  let trashNow = 0;

  const decisions: Decision[] = [];

  for (let i = 1; i < values.length && decisions.length < LIMITS.perRead; i++) {
    const cells = cellsOf(values[i] ?? []);

    const f = fieldsOf(cells);

    const row = i + 1;

    if (cells.slice(0, COL.status).every((c) => c === "")) {
      continue;
    }

    const id = f.request_id;

    const earlier = id !== "" && seen.has(id);

    if (id) {
      seen.add(id);
    }

    if (f.status !== "" || (id !== "" && done.has(id))) {
      continue;
    }

    const reject = (error: SheetError) => decisions.push({ kind: "reject", row, requestId: id, error });

    if (!id) {
      reject("invalid");

      continue;
    }

    if (earlier) {
      reject("duplicate");

      continue;
    }

    if (!(AGENTS as readonly string[]).includes(f.agent)) {
      reject("agent_not_allowed");

      continue;
    }

    const asked = rowToRequest(cells);

    if (!asked.ok) {
      reject(asked.error);

      continue;
    }

    const isTrash = asked.request.op === "trash";

    if (total >= LIMITS.perDay || (isTrash && trash >= LIMITS.trashPerDay)) {
      reject("limit");

      continue;
    }

    if (isTrash && trashNow >= LIMITS.trashPerRead) {
      // Waits for the next read, so a burst of trash requests goes through slowly, if at all.
      continue;
    }

    if (asked.request.op === "list" || asked.request.op === "get" || asked.request.op === "search") {
      // Reading happens through notes.json; rowToRequest never builds these.
      reject("invalid");

      continue;
    }

    total++;

    if (isTrash) {
      trash++;

      trashNow++;
    }

    decisions.push({ kind: "apply", row, requestId: id, request: asked.request });
  }

  return { ok: true, decisions };
}

/** The ledger after answering `ids` today (applied ones count towards the daily limits). */
export function recordDone(ledger: Ledger, today: string, answered: Decision[]): Ledger {
  const fresh = ledger.day === today ? ledger : { ...ledger, day: today, total: 0, trash: 0 };

  const applied = answered.filter((d) => d.kind === "apply");

  return {
    done: [...fresh.done, ...answered.map((d) => d.requestId)].slice(-KEEP_DONE),
    day: today,
    total: fresh.total + applied.length,
    trash: fresh.trash + applied.filter((d) => d.request.op === "trash").length,
  };
}

/** Columns K–N for a row: status, result, processed_at, processed_by. */
export type MemoaCells = [RowStatus, string, string, string];

/** What Memoa writes back for an outcome: the note's id and new version, or the error code. */
export function resultCells(outcome: AiOutcome | { ok: false; error: SheetError }, at: Date, by: string): MemoaCells {
  const when = at.toISOString();

  if (!outcome.ok) {
    return ["rejected", outcome.error, when, by];
  }

  if ("note" in outcome) {
    return ["done", `${outcome.note.id} ${new Date(outcome.note.updatedAt).toISOString()}`, when, by];
  }

  return ["done", "", when, by];
}

/** The claim Memoa writes before acting, so a second device that reads the same row leaves it. */
export function claimCells(at: Date, by: string): MemoaCells {
  return ["claimed", "", at.toISOString(), by];
}

/** Whether the row still carries this device's claim when read again (another device may have won). */
export function stillOurs(row: readonly unknown[] | undefined, claim: MemoaCells): boolean {
  const cells = cellsOf(row ?? []);

  return cells[COL.status] === claim[0] && cells[COL.processed_at] === claim[2] && cells[COL.processed_by] === claim[3];
}

/** The A1 range of columns K–N in one row of the requests tab. */
export function memoaRange(row: number): string {
  return `${REQUESTS_TAB}!${FIRST_MEMOA_COLUMN}${row}:${LAST_MEMOA_COLUMN}${row}`;
}

/** The guide tab, written by Memoa (rows of two cells). */
export const GUIDE_ROWS: [string, string][] = [
  [
    "Memoa AI request sheet",
    "Add one row per request to the 'requests' tab, below the header. Never change row 1, other rows, or columns K-N.",
  ],
  [
    "How",
    "Read Memoa_AI_Bridge/notes.json first. Append a row (don't overwrite). Write cells as plain text (valueInputOption RAW), so times stay as written.",
  ],
  ["request_id (A)", "Unique, e.g. agent-20270102-0001. A reused id is refused as 'duplicate'."],
  ["agent (B)", AGENTS.join(", ")],
  ["created_at (C)", "ISO time, e.g. 2027-01-02T01:40:00+09:00"],
  ["op (D)", "create | update | append | trash"],
  ["create", "title (G) and/or text (H); color (I) optional; group_id (J) optional, must exist."],
  [
    "update",
    "note_id (E), base_updated_at (F), then title, text and/or color. New text REPLACES the body as plain text (formatting and pictures are lost).",
  ],
  ["append", "note_id (E), base_updated_at (F), text (H): added below the body; formatting and pictures stay."],
  ["trash", "note_id (E), base_updated_at (F). Moves the note to Memoa's trash; nothing is ever deleted for good."],
  [
    "base_updated_at (F)",
    "The note's updatedAt from notes.json, exactly as written there. If the note changed since, the answer is 'conflict': read notes.json again and add a new row.",
  ],
  [
    "Limits",
    `text up to ${SHEET_MAX_TEXT} characters, title up to 120; ${LIMITS.perRead} rows a read (about once a minute), ${LIMITS.perDay} a day; trash ${LIMITS.trashPerRead} a read, ${LIMITS.trashPerDay} a day.`,
  ],
  [
    "Approval",
    "Memoa doesn't apply a valid row by itself: it claims the row (K = claimed) and the user applies or rejects it in Memoa. 'claimed' can last until the user decides (at most 7 days, then 'expired').",
  ],
  ["status (K)", "Memoa's: claimed (waiting for the user), done, rejected, error. Empty = not read yet."],
  ["result (L)", "done: note id and its new updatedAt. rejected: the reason."],
  [
    "Reasons",
    "invalid, duplicate, agent_not_allowed, too_large, limit, not_found, locked, conflict, empty, unsupported (append to a body Memoa can't add to safely), disabled, user_rejected (the user tapped Reject), expired (nobody decided within 7 days).",
  ],
  ["Not visible", "Notes in the trash and notes kept on one device only don't exist here. Locked notes are read-only."],
];
