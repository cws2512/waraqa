import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Group } from "./groups";

/** A tiny stand-in for the groups table: enough SQL for groups.ts, nothing more. */
const table = new Map<string, Group>();

const noteGroups = new Map<string, string | null>();

vi.mock("../../lib/events", () => ({ notifyChange: vi.fn(() => Promise.resolve()) }));

vi.mock("../../db", () => ({
  select: vi.fn(() => Promise.resolve([...table.values()])),
  execute: vi.fn((sql: string, params: unknown[]) => {
    if (sql.startsWith("INSERT INTO groups")) {
      const [id, name, color, sort_order, parent_id, now] = params as [
        string,
        string,
        string,
        number,
        string | null,
        number,
      ];

      table.set(id, { id, name, color, sort_order, parent_id, created_at: now, updated_at: now });
    } else if (sql.startsWith("DELETE FROM groups")) {
      table.delete(params[0] as string);
    } else if (sql.startsWith("UPDATE notes SET group_id = NULL")) {
      for (const [note, group] of noteGroups) {
        if (group === params[1]) {
          noteGroups.set(note, null);
        }
      }
    }

    return Promise.resolve();
  }),
  update: vi.fn((_table: string, _key: string, id: string, patch: Partial<Group>) => {
    const row = table.get(id);

    if (row) {
      table.set(id, { ...row, ...patch });
    }

    return Promise.resolve();
  }),
}));

const { createGroup, deleteGroup, moveGroup, renameGroup } = await import("./groups");

const parentOf = (id: string) => table.get(id)?.parent_id;

beforeEach(() => {
  table.clear();

  noteGroups.clear();
});

describe("folders in folders", () => {
  it("creates a folder at the top level, or inside an existing folder", async () => {
    const work = await createGroup("Work");

    const q1 = await createGroup("Q1", work);

    expect(parentOf(work)).toBeNull();

    expect(parentOf(q1)).toBe(work);
  });

  it("creates a folder at the top level when the chosen parent is gone", async () => {
    const id = await createGroup("Lost", "no-such-folder");

    expect(parentOf(id)).toBeNull();
  });

  it("renames a folder and keeps its place in the tree", async () => {
    const work = await createGroup("Work");

    const q1 = await createGroup("Q1", work);

    await renameGroup(q1, "First quarter");

    expect(table.get(q1)).toMatchObject({ name: "First quarter", parent_id: work });
  });

  it("moves a folder into another one and back to the top level", async () => {
    const a = await createGroup("A");

    const b = await createGroup("B");

    expect(await moveGroup(b, a)).toBe(true);

    expect(parentOf(b)).toBe(a);

    expect(await moveGroup(b, null)).toBe(true);

    expect(parentOf(b)).toBeNull();
  });

  it("refuses to move a folder into itself or its own subfolder, changing nothing", async () => {
    const a = await createGroup("A");

    const b = await createGroup("B", a);

    const c = await createGroup("C", b);

    expect(await moveGroup(a, a)).toBe(false);

    expect(await moveGroup(a, c)).toBe(false);

    expect(parentOf(a)).toBeNull();
  });

  it("deletes a folder: subfolders move up a level and its notes leave the group, nothing is lost", async () => {
    const a = await createGroup("A");

    const b = await createGroup("B", a);

    const c = await createGroup("C", b);

    noteGroups.set("note-1", b);

    await deleteGroup(b);

    expect(table.has(b)).toBe(false);

    expect(parentOf(c)).toBe(a);

    expect(noteGroups.get("note-1")).toBeNull();
  });
});
