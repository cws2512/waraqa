import { describe, expect, it } from "vitest";
import {
  AI_DEFAULTS,
  AiInterfaceSettings,
  isLoopbackHost,
  planRequest,
  redact,
  tokenMatches,
  type NoteFacts,
} from "./protocol";

const on = { enabled: true, port: 0 };

const note = (id: string, extra: Partial<NoteFacts> = {}): NoteFacts => ({
  id,
  title: `Title ${id}`,
  content_text: `text of ${id}`,
  color: "yellow",
  group_id: null,
  locked: 0,
  local_only: 0,
  trashed_at: null,
  updated_at: 100,
  ...extra,
});

const notes = [
  note("a"),
  note("b", { group_id: "g" }),
  note("private", { local_only: 1 }),
  note("gone", { trashed_at: 5 }),
  note("shut", { locked: 1 }),
];

describe("the AI interface is off until turned on", () => {
  it("defaults to off, also for broken settings", () => {
    expect(AI_DEFAULTS.enabled).toBe(false);

    expect(AiInterfaceSettings.parse({ enabled: "yes" }).enabled).toBe(false);
  });

  it("answers nothing while off", () => {
    expect(planRequest({ op: "list" }, notes, AI_DEFAULTS)).toEqual({ ok: false, error: "disabled" });
  });

  it("only ever binds to this computer", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);

    expect(isLoopbackHost("0.0.0.0")).toBe(false);

    expect(isLoopbackHost("192.168.0.10")).toBe(false);
  });
});

describe("reading notes", () => {
  it("never shows notes kept on this device only, or trashed ones", () => {
    const plan = planRequest({ op: "list" }, notes, on);

    expect(plan.ok && plan.action.kind === "read" && plan.action.notes.map((n) => n.id)).toEqual(["a", "b", "shut"]);

    expect(planRequest({ op: "get", id: "private" }, notes, on)).toEqual({ ok: false, error: "not_found" });
  });

  it("lists one group and finds notes by every word", () => {
    const inGroup = planRequest({ op: "list", groupId: "g" }, notes, on);

    expect(inGroup.ok && inGroup.action.kind === "read" && inGroup.action.notes.map((n) => n.id)).toEqual(["b"]);

    const found = planRequest({ op: "search", query: "TEXT a" }, notes, on);

    expect(found.ok && found.action.kind === "read" && found.action.notes.map((n) => n.id)).toEqual(["a"]);
  });

  it("rejects malformed or unknown requests", () => {
    expect(planRequest({ op: "delete", id: "a" }, notes, on)).toEqual({ ok: false, error: "invalid" });

    expect(planRequest({ op: "get", id: "a", extra: 1 }, notes, on)).toEqual({ ok: false, error: "invalid" });

    expect(planRequest("nonsense", notes, on)).toEqual({ ok: false, error: "invalid" });
  });
});

describe("changing notes", () => {
  it("creates a note, refusing an empty one", () => {
    expect(planRequest({ op: "create", title: " Idea ", text: "x" }, notes, on)).toEqual({
      ok: true,
      action: { kind: "create", title: "Idea", text: "x", color: undefined, groupId: null },
    });

    expect(planRequest({ op: "create", title: " ", text: "" }, notes, on)).toEqual({ ok: false, error: "empty" });
  });

  it("edits only the version it read, so a newer change is never overwritten", () => {
    expect(planRequest({ op: "update", id: "a", baseUpdatedAt: 100, text: "new" }, notes, on).ok).toBe(true);

    expect(planRequest({ op: "update", id: "a", baseUpdatedAt: 99, text: "new" }, notes, on)).toEqual({
      ok: false,
      error: "conflict",
    });
  });

  it("leaves locked notes alone", () => {
    expect(planRequest({ op: "update", id: "shut", baseUpdatedAt: 100, text: "x" }, notes, on)).toEqual({
      ok: false,
      error: "locked",
    });

    expect(planRequest({ op: "trash", id: "shut", baseUpdatedAt: 100 }, notes, on)).toEqual({
      ok: false,
      error: "locked",
    });
  });

  it("only moves notes to the trash, never deletes them", () => {
    expect(planRequest({ op: "trash", id: "a", baseUpdatedAt: 100 }, notes, on)).toEqual({
      ok: true,
      action: { kind: "trash", id: "a" },
    });
  });
});

describe("tokens", () => {
  it("accepts only the exact token, and never an empty one", () => {
    expect(tokenMatches("s3cret-token-value", "s3cret-token-value")).toBe(true);

    expect(tokenMatches("s3cret-token-valuX", "s3cret-token-value")).toBe(false);

    expect(tokenMatches("s3cret", "s3cret-token-value")).toBe(false);

    expect(tokenMatches("", "")).toBe(false);
  });

  it("keeps tokens out of log lines", () => {
    const token = "abcDEF1234567890abcDEF1234567890xyz";

    expect(redact(`auth ${token} ok`, [token])).toBe("auth [redacted] ok");

    expect(redact("Authorization: Bearer abc.def-123")).toBe("Authorization: Bearer [redacted]");

    expect(redact("note saved")).toBe("note saved");
  });
});
