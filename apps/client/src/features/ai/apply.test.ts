import { describe, expect, it } from "vitest";
import { handleAiRequest, type NoteOps } from "./apply";
import { AI_PATH, AI_STATUS, aiReply, parseBody, type NoteFacts } from "./protocol";

const on = { enabled: true, port: 0 };

/** The app's notes in memory, changed the way the real functions change them. */
function fakeNotes(initial: NoteFacts[]) {
  const notes = new Map(initial.map((n) => [n.id, { ...n }]));

  let clock = 1_000;

  const ops: NoteOps = {
    list: async () => [...notes.values()],
    create: async ({ title, text, color, groupId }) => {
      const id = `new${notes.size}`;

      notes.set(id, {
        id,
        title,
        content_text: text,
        color: color ?? "yellow",
        group_id: groupId,
        locked: 0,
        local_only: 0,
        trashed_at: null,
        updated_at: ++clock,
      });

      return id;
    },
    update: async (id, patch) => {
      const n = notes.get(id);

      if (n) {
        notes.set(id, {
          ...n,
          title: patch.title ?? n.title,
          content_text: patch.text ?? n.content_text,
          color: patch.color ?? n.color,
          updated_at: ++clock,
        });
      }
    },
    append: async (id, text) => {
      const n = notes.get(id);

      // A body Memoa can't add to safely (appendText gives null): nothing changes.
      if (!n || n.title === "odd body") {
        return false;
      }

      notes.set(id, { ...n, content_text: `${n.content_text}\n${text}`, updated_at: ++clock });

      return true;
    },
    trash: async (id) => {
      const n = notes.get(id);

      if (n) {
        notes.set(id, { ...n, trashed_at: ++clock });
      }
    },
    groupIds: async () => ["g"],
  };

  return { notes, ops };
}

const base = (id: string, extra: Partial<NoteFacts> = {}): NoteFacts => ({
  id,
  title: `T ${id}`,
  content_text: `text ${id}`,
  color: "yellow",
  group_id: null,
  locked: 0,
  local_only: 0,
  trashed_at: null,
  updated_at: 100,
  ...extra,
});

describe("answering the AI interface's requests", () => {
  it("creates a note and answers with it", async () => {
    const { notes, ops } = fakeNotes([]);

    const outcome = await handleAiRequest({ op: "create", title: "Plan", text: "a\nb", groupId: "g" }, on, ops);

    expect(outcome).toMatchObject({ ok: true, note: { title: "Plan", text: "a\nb", groupId: "g" } });

    expect(notes.size).toBe(1);
  });

  it("won't file a note under a group that doesn't exist", async () => {
    const { notes, ops } = fakeNotes([]);

    expect(await handleAiRequest({ op: "create", title: "x", text: "", groupId: "nope" }, on, ops)).toEqual({
      ok: false,
      error: "not_found",
    });

    expect(notes.size).toBe(0);
  });

  it("edits with the version it read, and refuses a stale one", async () => {
    const { ops } = fakeNotes([base("a")]);

    const first = await handleAiRequest({ op: "update", id: "a", baseUpdatedAt: 100, text: "new" }, on, ops);

    expect(first).toMatchObject({ ok: true, note: { text: "new" } });

    // The note changed meanwhile (the edit above): the same base is now stale.
    expect(await handleAiRequest({ op: "update", id: "a", baseUpdatedAt: 100, text: "again" }, on, ops)).toEqual({
      ok: false,
      error: "conflict",
    });
  });

  it("only ever moves a note to the trash", async () => {
    const { notes, ops } = fakeNotes([base("a")]);

    expect(await handleAiRequest({ op: "trash", id: "a", baseUpdatedAt: 100 }, on, ops)).toEqual({ ok: true });

    expect(notes.get("a")?.trashed_at).not.toBeNull();

    // Now in the trash: invisible to the assistant.
    expect(await handleAiRequest({ op: "get", id: "a" }, on, ops)).toEqual({ ok: false, error: "not_found" });
  });

  it("adds text below the body with append, with the same version check", async () => {
    const { ops } = fakeNotes([base("a")]);

    expect(await handleAiRequest({ op: "append", id: "a", baseUpdatedAt: 100, text: "more" }, on, ops)).toMatchObject({
      ok: true,
      note: { text: "text a\nmore" },
    });

    expect(await handleAiRequest({ op: "append", id: "a", baseUpdatedAt: 100, text: "x" }, on, ops)).toEqual({
      ok: false,
      error: "conflict",
    });
  });

  it("refuses an append that is empty, to a locked note, or to a body it can't add to", async () => {
    const { notes, ops } = fakeNotes([base("a"), base("shut", { locked: 1 }), base("odd", { title: "odd body" })]);

    expect(await handleAiRequest({ op: "append", id: "a", baseUpdatedAt: 100, text: "  " }, on, ops)).toEqual({
      ok: false,
      error: "empty",
    });

    expect(await handleAiRequest({ op: "append", id: "shut", baseUpdatedAt: 100, text: "x" }, on, ops)).toEqual({
      ok: false,
      error: "locked",
    });

    expect(await handleAiRequest({ op: "append", id: "odd", baseUpdatedAt: 100, text: "x" }, on, ops)).toEqual({
      ok: false,
      error: "unsupported",
    });

    expect(notes.get("odd")?.content_text).toBe("text odd");
  });

  it("keeps notes on this device only and locked notes out of reach", async () => {
    const { ops } = fakeNotes([base("private", { local_only: 1 }), base("shut", { locked: 1 })]);

    expect(await handleAiRequest({ op: "list" }, on, ops)).toEqual({
      ok: true,
      notes: [expect.objectContaining({ id: "shut", locked: true })],
    });

    expect(await handleAiRequest({ op: "trash", id: "shut", baseUpdatedAt: 100 }, on, ops)).toEqual({
      ok: false,
      error: "locked",
    });
  });

  it("answers nothing while the interface is off", async () => {
    const { ops } = fakeNotes([base("a")]);

    expect(await handleAiRequest({ op: "list" }, { enabled: false, port: 0 }, ops)).toEqual({
      ok: false,
      error: "disabled",
    });
  });
});

describe("the endpoint's answers", () => {
  it("maps every error to its HTTP status, in the same shape ai.rs uses", () => {
    expect(aiReply({ ok: false, error: "conflict" })).toEqual({ status: 409, body: '{"ok":false,"error":"conflict"}' });

    expect(aiReply({ ok: true })).toEqual({ status: 200, body: '{"ok":true}' });

    expect(Object.values(AI_STATUS).every((s) => s >= 400 && s < 500)).toBe(true);
  });

  it("refuses a body that isn't JSON as invalid", async () => {
    const { ops } = fakeNotes([]);

    expect(parseBody("{not json")).toBeUndefined();

    expect(await handleAiRequest(parseBody("{not json"), on, ops)).toEqual({ ok: false, error: "invalid" });
  });

  it("has the route ai.rs serves", () => {
    expect(AI_PATH).toBe("/v1/request");
  });
});
