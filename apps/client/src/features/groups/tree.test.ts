import { describe, expect, it } from "vitest";
import { canMove, descendants, effectiveParents, flattenTree, parentAfterDelete, type TreeGroup } from "./tree";

const g = (id: string, parent_id: string | null = null, sort_order = 0, name = id): TreeGroup => ({
  id,
  name,
  sort_order,
  parent_id,
});

const order = (groups: TreeGroup[], collapsed: string[] = []) =>
  flattenTree(groups, new Set(collapsed)).map((r) => `${"-".repeat(r.depth)}${r.group.id}`);

describe("the folder tree", () => {
  it("shows groups from before folders existed as top-level folders, unchanged", () => {
    const old = [g("a", null, 0), g("b", null, 1), g("c", null, 2)];

    expect(order(old)).toEqual(["a", "b", "c"]);
  });

  it("puts each folder right after its parent, siblings by sort order then name", () => {
    const groups = [g("work", null, 0), g("home", null, 1), g("q2", "work", 1), g("q1", "work", 0), g("kids", "home")];

    expect(order(groups)).toEqual(["work", "-q1", "-q2", "home", "-kids"]);
  });

  it("nests more than one level", () => {
    expect(order([g("a"), g("b", "a"), g("c", "b")])).toEqual(["a", "-b", "--c"]);
  });

  it("hides the children of a collapsed folder, and only marks folders that have children", () => {
    const groups = [g("a"), g("b", "a"), g("c", "b"), g("d")];

    expect(order(groups, ["a", "d"])).toEqual(["a", "d"]);

    const rows = flattenTree(groups, new Set(["a", "d"]));

    expect(rows.map((r) => [r.group.id, r.hasChildren, r.collapsed])).toEqual([
      ["a", true, true],
      ["d", false, false],
    ]);
  });

  it("promotes a folder whose parent is missing (deleted or not synced yet) to the top level", () => {
    const groups = [g("a"), g("orphan", "gone")];

    expect(effectiveParents(groups).get("orphan")).toBeNull();

    expect(order(groups)).toEqual(["a", "orphan"]);
  });

  it("never loses a folder to a loop: cuts it at the smallest id, the same on every device", () => {
    // Two devices moved A into B and B into A at the same time.
    const loop = [g("b", "a"), g("a", "b"), g("c", "b")];

    expect(effectiveParents(loop).get("a")).toBeNull();

    expect(order(loop)).toEqual(["a", "-b", "--c"]);

    // Same result whatever order the rows come in.
    expect(order([...loop].reverse())).toEqual(["a", "-b", "--c"]);
  });

  it("treats a folder that is its own parent as top level", () => {
    expect(order([g("self", "self")])).toEqual(["self"]);
  });

  it("shows every folder exactly once", () => {
    const groups = [g("a", "c"), g("b", "a"), g("c", "b"), g("d", "zz"), g("e", "d")];

    const ids = flattenTree(groups).map((r) => r.group.id);

    expect([...ids].sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("moving folders", () => {
  const groups = [g("a"), g("b", "a"), g("c", "b"), g("d")];

  it("lists the folders inside a folder, at any depth", () => {
    expect([...descendants(groups, "a")].sort()).toEqual(["b", "c"]);

    expect(descendants(groups, "d").size).toBe(0);
  });

  it("allows moving to the top level or into an unrelated folder", () => {
    expect(canMove(groups, "c", null)).toBe(true);

    expect(canMove(groups, "b", "d")).toBe(true);
  });

  it("refuses moving a folder into itself or into one of its own subfolders", () => {
    expect(canMove(groups, "a", "a")).toBe(false);

    expect(canMove(groups, "a", "b")).toBe(false);

    expect(canMove(groups, "a", "c")).toBe(false);
  });

  it("refuses moving into a folder that doesn't exist, or moving a folder that doesn't exist", () => {
    expect(canMove(groups, "a", "nope")).toBe(false);

    expect(canMove(groups, "nope", null)).toBe(false);
  });

  it("moves the subfolders of a deleted folder up one level", () => {
    expect(parentAfterDelete(groups, "b")).toBe("a");

    expect(parentAfterDelete(groups, "a")).toBeNull();
  });
});
