import { z } from "zod";
import { execute, select, update } from "../../db";
import { notifyChange } from "../../lib/events";
import { uuidv7 } from "../../lib/ids";
import { PALETTE_NAMES } from "../notes/colors";
import { canMove, parentAfterDelete } from "./tree";

export const GroupRow = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  sort_order: z.number(),
  /**
   * The folder this group sits in (Memoa 2.0, tree.ts); null at the top level. Missing from backups
   * and rows made before folders could nest, which then stay top-level folders.
   */
  parent_id: z.string().nullable().default(null),
  created_at: z.number(),
  updated_at: z.number(),
});

export type Group = z.infer<typeof GroupRow>;

export function listGroups(): Promise<Group[]> {
  return select(GroupRow, "SELECT * FROM groups ORDER BY sort_order, name");
}

/** A new folder at the top level, or inside `parentId` when that folder exists. */
export async function createGroup(name: string, parentId: string | null = null): Promise<string> {
  const id = uuidv7();

  const now = Date.now();

  const groups = await listGroups();

  const count = groups.length;

  const parent = parentId !== null && groups.some((g) => g.id === parentId) ? parentId : null;

  await execute(
    "INSERT INTO groups (id, name, color, sort_order, parent_id, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $6)",
    [id, name, PALETTE_NAMES[count % PALETTE_NAMES.length], count, parent, now],
  );

  await notifyChange({ type: "group", id });

  return id;
}

export async function renameGroup(id: string, name: string) {
  await update("groups", "id", id, { name, updated_at: Date.now() }, ["name", "updated_at"]);

  await notifyChange({ type: "group", id });
}

/**
 * Moves folder `id` into `parentId` (null: to the top level). Returns false, changing nothing, when
 * that would put a folder inside itself or inside one of its own subfolders, or the target is gone.
 */
export async function moveGroup(id: string, parentId: string | null): Promise<boolean> {
  if (!canMove(await listGroups(), id, parentId)) {
    return false;
  }

  await update("groups", "id", id, { parent_id: parentId, updated_at: Date.now() }, ["parent_id", "updated_at"]);

  await notifyChange({ type: "group", id });

  return true;
}

/** Deletes the group; its notes move to "no group" and its subfolders move up one level. */
export async function deleteGroup(id: string) {
  const groups = await listGroups();

  const up = parentAfterDelete(groups, id);

  const now = Date.now();

  for (const child of groups.filter((g) => g.parent_id === id)) {
    await update("groups", "id", child.id, { parent_id: up, updated_at: now }, ["parent_id", "updated_at"]);
  }

  await execute("UPDATE notes SET group_id = NULL, updated_at = $1 WHERE group_id = $2", [now, id]);

  await execute("DELETE FROM groups WHERE id = $1", [id]);

  await notifyChange({ type: "group", id });

  await notifyChange({ type: "note" });
}
