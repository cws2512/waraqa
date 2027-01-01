/**
 * Folders inside folders (Memoa 2.0). A group may name a parent group in `parent_id`; the tree is
 * worked out here from the flat list, with no trust in the stored links, because each device can
 * change them offline and sync merges field by field:
 * - a parent that doesn't exist (deleted, or not synced yet) makes the folder a top-level one, so
 *   neither it nor its notes disappear;
 * - a loop (A in B and B in A, from two devices moving at once) is cut at the folder with the
 *   smallest id, the same way on every device.
 * Pure functions: no database, so every rule is unit tested.
 */
export type TreeGroup = { id: string; name: string; sort_order: number; parent_id: string | null };

/** Each folder's parent as shown: null for top-level ones, orphans and loop breakers. */
export function effectiveParents(groups: TreeGroup[]): Map<string, string | null> {
  const byId = new Map(groups.map((g) => [g.id, g]));

  const parents = new Map<string, string | null>();

  for (const g of groups) {
    parents.set(g.id, g.parent_id !== null && g.parent_id !== g.id && byId.has(g.parent_id) ? g.parent_id : null);
  }

  // Walk up from every folder; a folder met twice on one walk closes a loop.
  const settled = new Set<string>();

  for (const start of groups) {
    const path: string[] = [];

    const onPath = new Set<string>();

    let at: string | null = start.id;

    while (at !== null && !settled.has(at) && !onPath.has(at)) {
      path.push(at);

      onPath.add(at);

      at = parents.get(at) ?? null;
    }

    if (at !== null && onPath.has(at)) {
      const loop = path.slice(path.indexOf(at));

      const breaker = [...loop].sort()[0];

      parents.set(breaker, null);
    }

    for (const id of path) {
      settled.add(id);
    }
  }

  return parents;
}

const bySortThenName = (a: TreeGroup, b: TreeGroup) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

/** One visible row of the folder tree, top to bottom. */
export type TreeRow<G extends TreeGroup> = { group: G; depth: number; hasChildren: boolean; collapsed: boolean };

/**
 * The folders in display order: every folder right after its parent, siblings by sort order then
 * name. Children of a folder in `collapsed` are left out (the folder itself still shows).
 */
export function flattenTree<G extends TreeGroup>(
  groups: G[],
  collapsed: ReadonlySet<string> = new Set(),
): TreeRow<G>[] {
  const parents = effectiveParents(groups);

  const children = new Map<string | null, G[]>();

  for (const g of groups) {
    const parent = parents.get(g.id) ?? null;

    children.set(parent, [...(children.get(parent) ?? []), g]);
  }

  const rows: TreeRow<G>[] = [];

  const visit = (parent: string | null, depth: number) => {
    for (const g of (children.get(parent) ?? []).sort(bySortThenName)) {
      const kids = children.get(g.id) ?? [];

      const isCollapsed = collapsed.has(g.id) && kids.length > 0;

      rows.push({ group: g, depth, hasChildren: kids.length > 0, collapsed: isCollapsed });

      if (!isCollapsed) {
        visit(g.id, depth + 1);
      }
    }
  };

  visit(null, 0);

  return rows;
}

/** The folders inside `id`, at any depth (not `id` itself). */
export function descendants(groups: TreeGroup[], id: string): Set<string> {
  const parents = effectiveParents(groups);

  const found = new Set<string>();

  let grew = true;

  while (grew) {
    grew = false;

    for (const g of groups) {
      const parent = parents.get(g.id) ?? null;

      if (!found.has(g.id) && parent !== null && (parent === id || found.has(parent))) {
        found.add(g.id);

        grew = true;
      }
    }
  }

  return found;
}

/**
 * Whether folder `id` may move into `parent` (null: to the top level). Not into itself or any
 * folder inside it (that would make a loop), and only into a folder that exists.
 */
export function canMove(groups: TreeGroup[], id: string, parent: string | null): boolean {
  if (!groups.some((g) => g.id === id)) {
    return false;
  }

  if (parent === null) {
    return true;
  }

  return parent !== id && groups.some((g) => g.id === parent) && !descendants(groups, id).has(parent);
}

/** Where the subfolders of a deleted folder go: up to its own (shown) parent, or the top level. */
export function parentAfterDelete(groups: TreeGroup[], deleted: string): string | null {
  return effectiveParents(groups).get(deleted) ?? null;
}
