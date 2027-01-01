import { z } from "zod";

/**
 * "My AI can read and edit my notes" (Memoa 2.0, docs/ai-interface.md): the request format and the
 * safety rules, as pure functions. Since Memoa 2.0.4 the Windows app carries requests over a
 * 127.0.0.1-only endpoint (src-tauri/src/ai.rs checks the address, Host and token; bridge.ts applies
 * the plan). Whatever carries requests must go through `planRequest`, so the rules hold however a
 * request arrives.
 *
 * Rules: off until the user turns it on; loopback only; every request carries a token, compared in
 * constant time and never written to a log; notes kept on this device only are invisible; locked
 * notes are read-only; an edit names the version it was based on, so it can't overwrite a newer
 * change; "delete" only ever moves a note to the trash.
 */

/** Device-local settings of the interface. Off by default; the token itself lives in OS secure storage. */
export const AiInterfaceSettings = z.object({
  enabled: z.boolean().catch(false),
  /** The port on 127.0.0.1; 0 picks a free one when the endpoint starts. */
  port: z.number().int().min(0).max(65535).catch(0),
});

export type AiInterfaceSettings = z.infer<typeof AiInterfaceSettings>;

export const AI_DEFAULTS: AiInterfaceSettings = { enabled: false, port: 0 };

/** Only these hosts may ever be bound: the interface must not be reachable from another computer. */
export function isLoopbackHost(host: string): boolean {
  return host === "127.0.0.1" || host === "::1" || host === "localhost";
}

const MAX_TITLE = 120;

/** A generous ceiling for text an assistant sends in one request (plain text, not pictures). */
const MAX_TEXT = 100_000;

const MAX_RESULTS = 200;

const Id = z.string().min(1).max(64);

const Color = z.union([
  z.enum(["yellow", "green", "blue", "pink", "purple", "orange", "gray", "white"]),
  z.string().regex(/^#[0-9a-fA-F]{6}$/),
]);

/** One request from an assistant. Unknown fields are rejected, so a typo can't pass silently. */
export const AiRequest = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    groupId: Id.nullable().optional(),
    limit: z.number().int().min(1).max(MAX_RESULTS).optional(),
  }),
  z.strictObject({ op: z.literal("get"), id: Id }),
  z.strictObject({
    op: z.literal("search"),
    query: z.string().min(1).max(200),
    limit: z.number().int().min(1).max(MAX_RESULTS).optional(),
  }),
  z.strictObject({
    op: z.literal("create"),
    title: z.string().max(MAX_TITLE),
    text: z.string().max(MAX_TEXT),
    color: Color.optional(),
    groupId: Id.nullable().optional(),
  }),
  z.strictObject({
    op: z.literal("update"),
    id: Id,
    /** The note's updatedAt as the assistant last read it; a newer note refuses the edit. */
    baseUpdatedAt: z.number().int(),
    title: z.string().max(MAX_TITLE).optional(),
    text: z.string().max(MAX_TEXT).optional(),
    color: Color.optional(),
  }),
  z.strictObject({ op: z.literal("trash"), id: Id, baseUpdatedAt: z.number().int() }),
  /** Memoa 2.1: adds text below the note's body, keeping its formatting and pictures. */
  z.strictObject({
    op: z.literal("append"),
    id: Id,
    baseUpdatedAt: z.number().int(),
    text: z.string().max(MAX_TEXT),
  }),
]);

export type AiRequest = z.infer<typeof AiRequest>;

/** The little of a note an assistant sees: no device-local state, no pictures, no history. */
export type AiNote = {
  id: string;
  title: string;
  text: string;
  color: string;
  groupId: string | null;
  locked: boolean;
  updatedAt: number;
};

/** The note fields the rules look at (a subset of features/notes/notes.ts Note). */
export type NoteFacts = {
  id: string;
  title: string;
  content_text: string;
  color: string;
  group_id: string | null;
  locked: number;
  local_only: number;
  trashed_at: number | null;
  updated_at: number;
};

/** `unsupported`: an `append` to a body Memoa can't add to safely (nothing is changed then). */
export type AiError = "disabled" | "invalid" | "not_found" | "locked" | "conflict" | "empty" | "unsupported";

/** The endpoint's one route (src-tauri/src/ai.rs PATH): `POST` a JSON `AiRequest` there. */
export const AI_PATH = "/v1/request";

/**
 * The HTTP status of each error. ai.rs answers the ones Rust decides itself in the same
 * `{ ok: false, error }` shape: unauthorized 401, forbidden 403 (a web page or a foreign Host),
 * no_route 404, method_not_allowed 405, too_large 413, busy 503.
 */
export const AI_STATUS: Record<AiError, number> = {
  disabled: 403,
  invalid: 400,
  not_found: 404,
  locked: 423,
  conflict: 409,
  empty: 422,
  unsupported: 422,
};

/** What the app did, in the answer's terms. */
export type AiOutcome =
  { ok: true; notes: AiNote[] } | { ok: true; note: AiNote } | { ok: true } | { ok: false; error: AiError };

/** The HTTP answer for an outcome: `{ ok: true, notes | note }` or `{ ok: false, error }`. */
export function aiReply(outcome: AiOutcome): { status: number; body: string } {
  return { status: outcome.ok ? 200 : AI_STATUS[outcome.error], body: JSON.stringify(outcome) };
}

/** The request body as it arrived: JSON, or `invalid` (planRequest then refuses it). */
export function parseBody(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
}

/** What a valid request asks the app to do; the app does it with its usual functions (undo, sync). */
export type AiAction =
  | { kind: "read"; notes: AiNote[] }
  | { kind: "create"; title: string; text: string; color?: string; groupId: string | null }
  | { kind: "update"; id: string; title?: string; text?: string; color?: string }
  | { kind: "trash"; id: string }
  | { kind: "append"; id: string; text: string };

export type AiPlan = { ok: true; action: AiAction } | { ok: false; error: AiError };

export function toAiNote(n: NoteFacts): AiNote {
  return {
    id: n.id,
    title: n.title,
    text: n.content_text,
    color: n.color,
    groupId: n.group_id,
    locked: n.locked === 1,
    updatedAt: n.updated_at,
  };
}

/** Notes an assistant may see at all: not in the trash, and not kept on this device only. */
function visible(notes: NoteFacts[]): NoteFacts[] {
  return notes.filter((n) => n.trashed_at === null && n.local_only === 0);
}

/**
 * Checks a request against the rules and the notes as they are now, and says what to do. Pure: the
 * caller applies the action. `raw` is the parsed JSON body exactly as it arrived.
 */
export function planRequest(raw: unknown, notes: NoteFacts[], settings: AiInterfaceSettings): AiPlan {
  if (!settings.enabled) {
    return { ok: false, error: "disabled" };
  }

  const parsed = AiRequest.safeParse(raw);

  if (!parsed.success) {
    return { ok: false, error: "invalid" };
  }

  const req = parsed.data;

  const shown = visible(notes);

  const find = (id: string) => shown.find((n) => n.id === id);

  switch (req.op) {
    case "list": {
      const inGroup = req.groupId === undefined ? shown : shown.filter((n) => n.group_id === req.groupId);

      return { ok: true, action: { kind: "read", notes: inGroup.slice(0, req.limit ?? 50).map(toAiNote) } };
    }

    case "get": {
      const note = find(req.id);

      return note ? { ok: true, action: { kind: "read", notes: [toAiNote(note)] } } : { ok: false, error: "not_found" };
    }

    case "search": {
      const words = req.query.toLowerCase().split(/\s+/).filter(Boolean);

      const hits = shown.filter((n) => {
        const text = `${n.title}\n${n.content_text}`.toLowerCase();

        return words.every((w) => text.includes(w));
      });

      return { ok: true, action: { kind: "read", notes: hits.slice(0, req.limit ?? 20).map(toAiNote) } };
    }

    case "create": {
      if (!req.title.trim() && !req.text.trim()) {
        return { ok: false, error: "empty" };
      }

      return {
        ok: true,
        action: {
          kind: "create",
          title: req.title.trim(),
          text: req.text,
          color: req.color,
          groupId: req.groupId ?? null,
        },
      };
    }

    case "update": {
      const note = find(req.id);

      if (!note) {
        return { ok: false, error: "not_found" };
      }

      if (note.locked === 1) {
        return { ok: false, error: "locked" };
      }

      if (note.updated_at !== req.baseUpdatedAt) {
        return { ok: false, error: "conflict" };
      }

      if (req.title === undefined && req.text === undefined && req.color === undefined) {
        return { ok: false, error: "empty" };
      }

      return {
        ok: true,
        action: { kind: "update", id: note.id, title: req.title?.trim(), text: req.text, color: req.color },
      };
    }

    case "trash": {
      const note = find(req.id);

      if (!note) {
        return { ok: false, error: "not_found" };
      }

      if (note.locked === 1) {
        return { ok: false, error: "locked" };
      }

      if (note.updated_at !== req.baseUpdatedAt) {
        return { ok: false, error: "conflict" };
      }

      // Never a permanent delete: the note goes to the trash, where the user can restore it.
      return { ok: true, action: { kind: "trash", id: note.id } };
    }

    case "append": {
      const note = find(req.id);

      if (!note) {
        return { ok: false, error: "not_found" };
      }

      if (note.locked === 1) {
        return { ok: false, error: "locked" };
      }

      if (note.updated_at !== req.baseUpdatedAt) {
        return { ok: false, error: "conflict" };
      }

      if (!req.text.trim()) {
        return { ok: false, error: "empty" };
      }

      return { ok: true, action: { kind: "append", id: note.id, text: req.text } };
    }
  }
}

/** Compares a presented token with the expected one without stopping at the first difference. */
export function tokenMatches(given: string, expected: string): boolean {
  if (expected.length === 0) {
    return false;
  }

  let diff = given.length ^ expected.length;

  for (let i = 0; i < expected.length; i++) {
    diff |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  }

  return diff === 0;
}

/**
 * A log line with every secret taken out: the token itself, and anything that looks like one
 * (a Bearer value or a long run of key-like characters), so a log never holds one in plain text.
 */
export function redact(line: string, secrets: string[] = []): string {
  let out = line;

  for (const s of secrets) {
    if (s.length >= 8) {
      out = out.split(s).join("[redacted]");
    }
  }

  return out
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[redacted]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted]");
}
