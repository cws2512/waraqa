import { describe, expect, it } from "vitest";
import { handleAiRequest, type NoteOps } from "./apply";
import { REQUEST_COLUMNS } from "./mirror";
import type { NoteFacts } from "./protocol";
import {
  decide,
  locate,
  MAX_PENDING,
  mergePending,
  needsApproval,
  PENDING_MAX_AGE_MS,
  previewOf,
  snippet,
  waiting,
  type PendingRequest,
} from "./requestPending";
import { processOnce, requestGate, type SheetApi } from "./requestProcess";
import {
  EMPTY_LEDGER,
  headerOk,
  LIMITS,
  memoaRange,
  parseBase,
  planSheet,
  recordDone,
  resultCells,
  rowToRequest,
  SHEET_MAX_TEXT,
  type MemoaCells,
} from "./requestSheet";

const HEADER = [...REQUEST_COLUMNS];

const BASE_MS = Date.parse("2027-01-02T01:00:00.123Z");

const BASE = new Date(BASE_MS).toISOString();

/** A request row, A–J, from named cells. */
function row(cells: Partial<Record<(typeof REQUEST_COLUMNS)[number], string>>): string[] {
  return REQUEST_COLUMNS.map((c) => cells[c] ?? "");
}

const trashRow = (id: string, note = "a") =>
  row({ request_id: id, agent: "pickle", op: "trash", note_id: note, base_updated_at: BASE });

describe("reading the request sheet", () => {
  it("stops when row 1 isn't exactly the columns", () => {
    expect(headerOk([HEADER])).toBe(true);

    expect(headerOk([[...HEADER.slice(0, 5), "extra", ...HEADER.slice(5)]])).toBe(false);

    expect(headerOk([HEADER.slice(1)])).toBe(false);

    expect(headerOk([])).toBe(false);

    expect(planSheet([HEADER.slice().reverse()], EMPTY_LEDGER, "d")).toEqual({ ok: false, reason: "header" });
  });

  it("takes notes.json's updatedAt as written, or epoch ms", () => {
    expect(parseBase(BASE)).toBe(BASE_MS);

    expect(parseBase(String(BASE_MS))).toBe(BASE_MS);

    expect(parseBase("2027. 1. 2 오전 1:00:00")).toBeNull();

    expect(parseBase("")).toBeNull();
  });

  it("builds the protocol's request from a row, and refuses cells an operation doesn't take", () => {
    expect(rowToRequest(row({ op: "create", title: "T", text: "x", group_id: "g" }))).toEqual({
      ok: true,
      request: { op: "create", title: "T", text: "x", groupId: "g" },
    });

    expect(rowToRequest(row({ op: "append", note_id: "a", base_updated_at: BASE, text: "more" }))).toEqual({
      ok: true,
      request: { op: "append", id: "a", baseUpdatedAt: BASE_MS, text: "more" },
    });

    expect(rowToRequest(row({ op: "trash", note_id: "a", base_updated_at: BASE, text: "why" }))).toEqual({
      ok: false,
      error: "invalid",
    });

    expect(rowToRequest(row({ op: "delete", note_id: "a", base_updated_at: BASE }))).toEqual({
      ok: false,
      error: "invalid",
    });

    expect(rowToRequest(row({ op: "update", note_id: "a", base_updated_at: "yesterday", text: "x" }))).toEqual({
      ok: false,
      error: "invalid",
    });

    expect(rowToRequest(row({ op: "create", text: "x".repeat(SHEET_MAX_TEXT + 1) }))).toEqual({
      ok: false,
      error: "too_large",
    });

    expect(rowToRequest(row({ op: "create", title: "t".repeat(121), text: "x" }))).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("skips answered rows and rows already in the ledger, and refuses a reused request id", () => {
    const values = [
      HEADER,
      [...row({ request_id: "r1", agent: "pickle", op: "create", text: "a" }).slice(0, 10), "done"],
      row({ request_id: "r1", agent: "pickle", op: "create", text: "again" }),
      row({ request_id: "r2", agent: "pickle", op: "create", text: "b" }),
      row({ request_id: "r3", agent: "pickle", op: "create", text: "c" }),
      row({}),
    ];

    const plan = planSheet(values, { ...EMPTY_LEDGER, done: ["r3"] }, "d");

    expect(plan).toEqual({
      ok: true,
      decisions: [
        { kind: "reject", row: 3, requestId: "r1", error: "duplicate" },
        { kind: "apply", row: 4, requestId: "r2", request: { op: "create", title: "", text: "b" } },
      ],
    });
  });

  it("refuses unknown agents and rows without a request id", () => {
    const plan = planSheet(
      [
        HEADER,
        row({ request_id: "x", agent: "mallory", op: "create", text: "a" }),
        row({ agent: "pickle", op: "create", text: "a" }),
      ],
      EMPTY_LEDGER,
      "d",
    );

    expect(plan.ok && plan.decisions.map((d) => (d.kind === "reject" ? d.error : d.kind))).toEqual([
      "agent_not_allowed",
      "invalid",
    ]);
  });

  it("keeps to the limits: trash a few at a time, and none past the day's", () => {
    const values = [HEADER, ...Array.from({ length: 6 }, (_, i) => trashRow(`t${i}`, `n${i}`))];

    const first = planSheet(values, EMPTY_LEDGER, "d");

    expect(first.ok && first.decisions.filter((d) => d.kind === "apply")).toHaveLength(LIMITS.trashPerRead);

    const full = { ...EMPTY_LEDGER, day: "d", trash: LIMITS.trashPerDay };

    const later = planSheet(values, full, "d");

    expect(later.ok && later.decisions.every((d) => d.kind === "reject" && d.error === "limit")).toBe(true);

    // A new day starts from zero.
    const tomorrow = planSheet(values, full, "e");

    expect(tomorrow.ok && tomorrow.decisions.some((d) => d.kind === "apply")).toBe(true);

    const many = [
      HEADER,
      ...Array.from({ length: 30 }, (_, i) => row({ request_id: `c${i}`, agent: "duet", op: "create", text: "x" })),
    ];

    const plan = planSheet(many, EMPTY_LEDGER, "d");

    expect(plan.ok && plan.decisions).toHaveLength(LIMITS.perRead);
  });

  it("counts what was applied today in the ledger", () => {
    const l = recordDone(EMPTY_LEDGER, "d", [
      { kind: "apply", row: 2, requestId: "a", request: { op: "trash", id: "n", baseUpdatedAt: 1 } },
      { kind: "reject", row: 3, requestId: "b", error: "invalid" },
    ]);

    expect(l).toEqual({ done: ["a", "b"], day: "d", total: 1, trash: 1 });
  });

  it("writes only columns K to N", () => {
    expect(memoaRange(7)).toBe("requests!K7:N7");
  });
});

describe("whether to act on the sheet", () => {
  const go = { enabled: true, mirrorOn: true, signedIn: true, encrypted: false, plaintextOk: false, sheetId: "s" };

  it("acts only when on, with the mirror on, signed in and the sheet made", () => {
    expect(requestGate(go)).toBe("go");

    expect(requestGate({ ...go, enabled: false })).toBe("off");

    expect(requestGate({ ...go, mirrorOn: false })).toBe("mirror_off");

    expect(requestGate({ ...go, signedIn: false })).toBe("signed_out");

    expect(requestGate({ ...go, sheetId: null })).toBe("waiting_sheet");
  });

  it("respects the mirror's encryption go-ahead", () => {
    expect(requestGate({ ...go, encrypted: true })).toBe("needs_ack");

    expect(requestGate({ ...go, encrypted: true, plaintextOk: true })).toBe("go");
  });
});

/** The sheet in memory; `rival` overwrites claims as another device would. */
function fakeSheet(rows: string[][]) {
  const values = rows.map((r) => [...r]);

  const writes: { row: number; cells: MemoaCells }[][] = [];

  const state = { rival: false };

  const api: SheetApi = {
    read: async () => values.map((r) => [...r]),
    write: async (_id, rs) => {
      writes.push(rs);

      for (const { row: n, cells } of rs) {
        const r = values[n - 1] ?? [];

        r.length = Math.max(r.length, 14);

        r.splice(
          10,
          4,
          ...(state.rival && cells[0] === "claimed" ? (["claimed", "", "then", "Other · 9"] as const) : cells),
        );

        values[n - 1] = r;
      }
    },
  };

  return { values, writes, state, api };
}

function fakeNotes(initial: NoteFacts[]) {
  const notes = new Map(initial.map((n) => [n.id, { ...n }]));

  let clock = BASE_MS;

  const ops: NoteOps = {
    list: async () => [...notes.values()],
    create: async ({ title, text }) => {
      const id = `new${notes.size}`;

      notes.set(id, { ...note(id), title, content_text: text, updated_at: ++clock });

      return id;
    },
    update: async (id, p) => {
      const n = notes.get(id);

      if (n) {
        notes.set(id, { ...n, content_text: p.text ?? n.content_text, updated_at: ++clock });
      }
    },
    append: async (id, text) => {
      const n = notes.get(id);

      if (n) {
        notes.set(id, { ...n, content_text: `${n.content_text}\n${text}`, updated_at: ++clock });
      }

      return true;
    },
    trash: async (id) => {
      const n = notes.get(id);

      if (n) {
        notes.set(id, { ...n, trashed_at: ++clock });
      }
    },
    groupIds: async () => [],
  };

  return { notes, ops };
}

const note = (id: string, extra: Partial<NoteFacts> = {}): NoteFacts => ({
  id,
  title: id,
  content_text: `text ${id}`,
  color: "yellow",
  group_id: null,
  locked: 0,
  local_only: 0,
  trashed_at: null,
  updated_at: BASE_MS,
  ...extra,
});

const deps = (api: SheetApi, ops: NoteOps) => ({
  api,
  ops,
  sheetId: "s",
  ledger: EMPTY_LEDGER,
  today: "d",
  now: () => new Date("2027-01-02T02:00:00Z"),
  by: "Windows · ab12",
  sleep: async () => {},
});

describe("one round on the sheet", () => {
  it("with Apply without approval on, applies creates and appends, and keeps trash and update for approval", async () => {
    const sheet = fakeSheet([
      HEADER,
      row({ request_id: "r1", agent: "pickle", op: "append", note_id: "a", base_updated_at: BASE, text: "more" }),
      row({ request_id: "r2", agent: "pickle", op: "trash", note_id: "b", base_updated_at: BASE }),
      row({ request_id: "r3", agent: "pickle", op: "update", note_id: "locked", base_updated_at: BASE, text: "x" }),
      row({ request_id: "r4", agent: "pickle", op: "create", title: "New", text: "hello" }),
      row({ request_id: "r5", agent: "pickle", op: "rename", note_id: "a" }),
    ]);

    const before = sheet.values.map((r) => r.slice(0, 10));

    const { notes, ops } = fakeNotes([note("a"), note("b"), note("locked", { locked: 1 })]);

    const result = await processOnce({ ...deps(sheet.api, ops), autoApply: true });

    expect(result).toMatchObject({ state: "idle", applied: 2, pended: 2 });

    const status = (n: number) => sheet.values[n - 1]?.slice(10, 12);

    expect(status(2)?.[0]).toBe("done");

    expect(status(2)?.[1]).toMatch(/^a 2027-/);

    // Trash and a whole-body update wait as "claimed", even with Apply without approval on.
    expect(status(3)).toEqual(["claimed", ""]);

    expect(status(4)).toEqual(["claimed", ""]);

    expect(status(5)?.[0]).toBe("done");

    expect(status(6)).toEqual(["rejected", "invalid"]);

    expect(sheet.values[1]?.[13]).toBe("Windows · ab12");

    // A–J untouched.
    expect(sheet.values.map((r) => r.slice(0, 10))).toEqual(before);

    expect(notes.get("a")?.content_text).toBe("text a\nmore");

    expect(notes.get("b")?.trashed_at).toBeNull();

    expect(notes.get("locked")?.content_text).toBe("text locked");

    expect(result.state === "idle" && result.delta.added.map((p) => p.requestId)).toEqual(["r2", "r3"]);

    expect(result.state === "idle" && [...result.ledger.done].sort()).toEqual(["r1", "r2", "r3", "r4", "r5"]);
  });

  it("writes nothing and changes no note when the header doesn't match", async () => {
    const sheet = fakeSheet([
      ["id", ...HEADER.slice(1)],
      row({ request_id: "r1", agent: "pickle", op: "create", text: "a" }),
    ]);

    const { notes, ops } = fakeNotes([]);

    expect(await processOnce(deps(sheet.api, ops))).toEqual({ state: "header_mismatch" });

    expect(sheet.writes).toHaveLength(0);

    expect(notes.size).toBe(0);
  });

  it("leaves a row another device claimed first, so a request isn't applied twice", async () => {
    const sheet = fakeSheet([HEADER, row({ request_id: "r1", agent: "pickle", op: "create", text: "a" })]);

    sheet.state.rival = true;

    const { notes, ops } = fakeNotes([]);

    const result = await processOnce(deps(sheet.api, ops));

    expect(notes.size).toBe(0);

    expect(result).toMatchObject({ state: "idle", applied: 0 });

    expect(sheet.values[1]?.[13]).toBe("Other · 9");
  });

  it("doesn't act on the same request id twice, even if its status is cleared", async () => {
    const sheet = fakeSheet([HEADER, row({ request_id: "r1", agent: "pickle", op: "create", text: "a" })]);

    const { notes, ops } = fakeNotes([]);

    const first = await processOnce({ ...deps(sheet.api, ops), autoApply: true });

    const r = sheet.values[1];

    if (r) {
      r.splice(10, 4, "", "", "", "");
    }

    const second = await processOnce({
      ...deps(sheet.api, ops),
      autoApply: true,
      ledger: first.state === "idle" ? first.ledger : EMPTY_LEDGER,
    });

    expect(notes.size).toBe(1);

    expect(second).toMatchObject({ state: "idle", applied: 0 });
  });
});

describe("approval before writing (Memoa 2.1.1)", () => {
  const claimedRows = () =>
    fakeSheet([
      HEADER,
      row({ request_id: "r1", agent: "pickle", op: "append", note_id: "a", base_updated_at: BASE, text: "more" }),
      row({ request_id: "r2", agent: "pickle", op: "create", title: "New", text: "hello" }),
      row({ request_id: "r3", agent: "pickle", op: "trash", note_id: "b", base_updated_at: BASE }),
    ]);

  /** What Settings → Apply does (requestSheetRun.ts applyPending), without Tauri. */
  async function userApplies(list: PendingRequest[], id: string, ops: NoteOps) {
    const item = list.find((p) => p.requestId === id);

    if (!item) {
      throw new Error("no such request");
    }

    const outcome = await handleAiRequest(item.request, { enabled: true, port: 0 }, ops);

    return decide(list, id, resultCells(outcome, new Date("2027-01-02T03:00:00Z"), "Windows · ab12"));
  }

  it("changes no note by default: valid rows are claimed and wait for the user", async () => {
    const sheet = claimedRows();

    const { notes, ops } = fakeNotes([note("a"), note("b")]);

    const result = await processOnce(deps(sheet.api, ops));

    expect(result).toMatchObject({ state: "idle", applied: 0, pended: 3 });

    expect(notes.get("a")?.content_text).toBe("text a");

    expect(notes.get("b")?.trashed_at).toBeNull();

    expect(notes.size).toBe(2);

    expect(sheet.values.slice(1).map((r) => r[10])).toEqual(["claimed", "claimed", "claimed"]);

    const added = result.state === "idle" ? result.delta.added : [];

    expect(added.map((p) => [p.requestId, p.row, p.sheetId, p.agent, p.by])).toEqual([
      ["r1", 2, "s", "pickle", "Windows · ab12"],
      ["r2", 3, "s", "pickle", "Windows · ab12"],
      ["r3", 4, "s", "pickle", "Windows · ab12"],
    ]);
  });

  it("applies on Apply and writes done; Reject leaves the note and writes user_rejected", async () => {
    const sheet = claimedRows();

    const { notes, ops } = fakeNotes([note("a"), note("b")]);

    const first = await processOnce(deps(sheet.api, ops));

    let list = first.state === "idle" ? mergePending([], first.delta) : [];

    list = await userApplies(list, "r1", ops);

    list = decide(list, "r3", resultCells({ ok: false, error: "user_rejected" }, new Date(), "Windows · ab12"));

    expect(notes.get("a")?.content_text).toBe("text a\nmore");

    // Nothing was written to the sheet yet for the decisions; the next round writes them.
    expect(sheet.values[1]?.[10]).toBe("claimed");

    const second = await processOnce({
      ...deps(sheet.api, ops),
      pending: list,
      ledger: first.state === "idle" ? first.ledger : EMPTY_LEDGER,
    });

    expect(sheet.values[1]?.slice(10, 12)).toEqual(["done", expect.stringMatching(/^a 2027-/)]);

    expect(sheet.values[3]?.slice(10, 12)).toEqual(["rejected", "user_rejected"]);

    expect(notes.get("b")?.trashed_at).toBeNull();

    // r2 still waits; r1 and r3 leave the list.
    const after = second.state === "idle" ? mergePending(list, second.delta) : list;

    expect(after.map((p) => p.requestId)).toEqual(["r2"]);

    expect(waiting(after).map((p) => p.requestId)).toEqual(["r2"]);

    // Still no note made for r2.
    expect(notes.size).toBe(2);
  });

  it("refuses an approved edit when the note changed after the request (conflict)", async () => {
    const sheet = fakeSheet([
      HEADER,
      row({ request_id: "r1", agent: "pickle", op: "update", note_id: "a", base_updated_at: BASE, text: "new" }),
    ]);

    const { notes, ops } = fakeNotes([note("a")]);

    const first = await processOnce(deps(sheet.api, ops));

    let list = first.state === "idle" ? mergePending([], first.delta) : [];

    // The user edits the note before approving.
    await ops.update("a", { text: "mine" });

    list = await userApplies(list, "r1", ops);

    expect(list[0]?.answer?.slice(0, 2)).toEqual(["rejected", "conflict"]);

    expect(notes.get("a")?.content_text).toBe("mine");
  });

  it("keeps trash and whole-body updates for approval even with Apply without approval on", () => {
    expect(needsApproval("trash", true)).toBe(true);

    expect(needsApproval("update", true)).toBe(true);

    expect(needsApproval("create", true)).toBe(false);

    expect(needsApproval("append", true)).toBe(false);

    for (const op of ["create", "update", "append", "trash"] as const) {
      expect(needsApproval(op, false)).toBe(true);
    }
  });

  it("expires a request nobody decided within 7 days, without changing the note", async () => {
    const sheet = claimedRows();

    const { notes, ops } = fakeNotes([note("a"), note("b")]);

    const first = await processOnce(deps(sheet.api, ops));

    const list = first.state === "idle" ? mergePending([], first.delta) : [];

    const later = new Date(Date.parse("2027-01-02T02:00:00Z") + PENDING_MAX_AGE_MS + 1);

    const second = await processOnce({
      ...deps(sheet.api, ops),
      now: () => later,
      pending: list,
      ledger: first.state === "idle" ? first.ledger : EMPTY_LEDGER,
    });

    expect(sheet.values.slice(1).map((r) => [r[10], r[11]])).toEqual([
      ["rejected", "expired"],
      ["rejected", "expired"],
      ["rejected", "expired"],
    ]);

    expect(second.state === "idle" && mergePending(list, second.delta)).toEqual([]);

    expect(notes.get("a")?.content_text).toBe("text a");

    expect(notes.size).toBe(2);
  });

  it("leaves new rows unclaimed while 20 requests already wait", async () => {
    const full: PendingRequest[] = Array.from({ length: MAX_PENDING }, (_, i) => ({
      requestId: `old${i}`,
      row: 100 + i,
      sheetId: "s",
      agent: "pickle",
      request: { op: "create", title: "", text: "x" },
      at: Date.parse("2027-01-02T01:59:00Z"),
      by: "Windows · ab12",
    }));

    const sheet = fakeSheet([HEADER, row({ request_id: "r1", agent: "pickle", op: "create", text: "a" })]);

    const { ops } = fakeNotes([]);

    const result = await processOnce({ ...deps(sheet.api, ops), pending: full });

    expect(result).toMatchObject({ state: "idle", pended: 0 });

    expect(sheet.values[1]?.[10] ?? "").toBe("");

    expect(result.state === "idle" && result.ledger.done).toEqual([]);
  });

  it("writes an answer to the row that still carries the claim, and to no other", async () => {
    const sheet = fakeSheet([HEADER, row({ request_id: "r1", agent: "pickle", op: "create", text: "a" })]);

    const { ops } = fakeNotes([]);

    const first = await processOnce(deps(sheet.api, ops));

    const list = decide(
      first.state === "idle" ? mergePending([], first.delta) : [],
      "r1",
      resultCells({ ok: false, error: "user_rejected" }, new Date(), "Windows · ab12"),
    );

    // Someone inserts a row above it: the request moves from row 2 to row 3.
    const claimed = sheet.values[1] ?? [];

    sheet.values.splice(1, 0, row({ request_id: "x1", agent: "pickle", op: "create", text: "b" }));

    expect(locate(sheet.values, { ...(list[0] as PendingRequest) })).toBe(3);

    // A row whose claim was wiped gets nothing.
    expect(locate([HEADER, row({ request_id: "r1" })], list[0] as PendingRequest)).toBeNull();

    await processOnce({ ...deps(sheet.api, ops), pending: list, autoApply: false });

    expect(claimed.slice(10, 12)).toEqual(["rejected", "user_rejected"]);
  });

  it("shows what would change before it's applied", () => {
    const a = note("a", { title: "Shopping", content_text: "milk\neggs" });

    expect(previewOf({ op: "update", id: "a", baseUpdatedAt: BASE_MS, text: "bread" }, a)).toMatchObject({
      op: "update",
      noteTitle: "Shopping",
      replacesBody: true,
      text: { before: "milk\neggs", after: "bread" },
      title: null,
    });

    expect(previewOf({ op: "append", id: "a", baseUpdatedAt: BASE_MS, text: "tea" }, a)).toMatchObject({
      appends: true,
      text: { after: "tea" },
    });

    expect(previewOf({ op: "trash", id: "a", baseUpdatedAt: BASE_MS }, a)).toMatchObject({ toTrash: true });

    expect(previewOf({ op: "trash", id: "gone", baseUpdatedAt: BASE_MS }, undefined)).toMatchObject({ missing: true });

    expect(snippet("1\n2\n3\n4\n5")).toBe("1\n2\n3\n4…");
  });
});
