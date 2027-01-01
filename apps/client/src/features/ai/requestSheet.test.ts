import { describe, expect, it } from "vitest";
import type { NoteOps } from "./apply";
import { REQUEST_COLUMNS } from "./mirror";
import type { NoteFacts } from "./protocol";
import { processOnce, requestGate, type SheetApi } from "./requestProcess";
import {
  EMPTY_LEDGER,
  headerOk,
  LIMITS,
  memoaRange,
  parseBase,
  planSheet,
  recordDone,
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
  it("applies requests and writes the outcome in K–N only", async () => {
    const sheet = fakeSheet([
      HEADER,
      row({ request_id: "r1", agent: "pickle", op: "append", note_id: "a", base_updated_at: BASE, text: "more" }),
      row({ request_id: "r2", agent: "pickle", op: "trash", note_id: "b", base_updated_at: BASE }),
      row({ request_id: "r3", agent: "pickle", op: "update", note_id: "locked", base_updated_at: BASE, text: "x" }),
      row({
        request_id: "r4",
        agent: "pickle",
        op: "update",
        note_id: "a",
        base_updated_at: "2027-01-01T00:00:00.000Z",
        text: "x",
      }),
      row({ request_id: "r5", agent: "pickle", op: "rename", note_id: "a" }),
    ]);

    const before = sheet.values.map((r) => r.slice(0, 10));

    const { notes, ops } = fakeNotes([note("a"), note("b"), note("locked", { locked: 1 })]);

    const result = await processOnce(deps(sheet.api, ops));

    expect(result).toMatchObject({ state: "idle", applied: 2 });

    const status = (n: number) => sheet.values[n - 1]?.slice(10, 12);

    expect(status(2)?.[0]).toBe("done");

    expect(status(2)?.[1]).toMatch(/^a 2027-/);

    expect(status(3)).toEqual(["done", ""]);

    expect(status(4)).toEqual(["rejected", "locked"]);

    expect(status(5)).toEqual(["rejected", "conflict"]);

    expect(status(6)).toEqual(["rejected", "invalid"]);

    expect(sheet.values[1]?.[13]).toBe("Windows · ab12");

    // A–J untouched.
    expect(sheet.values.map((r) => r.slice(0, 10))).toEqual(before);

    expect(notes.get("a")?.content_text).toBe("text a\nmore");

    expect(notes.get("b")?.trashed_at).not.toBeNull();

    expect(notes.get("locked")?.content_text).toBe("text locked");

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

    const first = await processOnce(deps(sheet.api, ops));

    const r = sheet.values[1];

    if (r) {
      r.splice(10, 4, "", "", "", "");
    }

    const second = await processOnce({
      ...deps(sheet.api, ops),
      ledger: first.state === "idle" ? first.ledger : EMPTY_LEDGER,
    });

    expect(notes.size).toBe(1);

    expect(second).toMatchObject({ state: "idle", applied: 0 });
  });
});
