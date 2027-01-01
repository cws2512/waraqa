/** A rectangle in physical screen pixels (a note window's note itself, without its shadow margin). */
export type Rect = { x: number; y: number; width: number; height: number };

/** Gap between a new note and the note it is placed next to, in logical px; matches GAP in src-tauri/src/snap.rs. */
export const ADJACENT_GAP = 12;

/** The size a new note window (its note, without the shadow margin) starts at, in logical px; matches open_note in windows.rs. */
export const NEW_NOTE_SIZE = { width: 260, height: 240 };

/** How far (logical px) the last-resort spot sits from the work area's top-left corner; matches clamp in windows.rs. */
export const FALLBACK_OFFSET = 60;

const inside = (r: Rect, area: Rect) =>
  r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height;

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/**
 * Where a new note of `size` goes when it is opened from the note window at `anchor`: the first free
 * place to its right, then below, to its left, then above, `gap` px away. A side that would leave
 * the screen's work area (`area`) or cover another note (`occupied`) is skipped; when every side is
 * taken or out of the area, the same sides slid inside the area are tried, and at last the default
 * spot near the work area's top-left corner. Every rect is in the same unit (physical px).
 */
export function adjacent(
  anchor: Rect,
  size: { width: number; height: number },
  occupied: Rect[],
  area: Rect,
  gap: number,
  offset: number,
): Rect {
  const candidates: Rect[] = [
    { x: anchor.x + anchor.width + gap, y: anchor.y },
    { x: anchor.x, y: anchor.y + anchor.height + gap },
    { x: anchor.x - size.width - gap, y: anchor.y },
    { x: anchor.x, y: anchor.y - size.height - gap },
  ].map((p) => ({ ...p, width: size.width, height: size.height }));

  const free = (r: Rect) => inside(r, area) && !occupied.some((o) => overlaps(r, o));

  for (const c of candidates) {
    if (free(c)) {
      return c;
    }
  }

  // Out of the work area or on top of another note: slide the same sides inside the work area.
  for (const c of candidates) {
    const slid = {
      ...c,
      x: clamp(c.x, area.x, area.x + area.width - size.width),
      y: clamp(c.y, area.y, area.y + area.height - size.height),
    };

    if (free(slid)) {
      return slid;
    }
  }

  return {
    x: clamp(area.x + offset, area.x, area.x + area.width - size.width),
    y: clamp(area.y + offset, area.y, area.y + area.height - size.height),
    width: size.width,
    height: size.height,
  };
}

/** A note's rectangle with its note id (physical px, without the shadow margin). */
export type NoteRect = Rect & { id: string };

/**
 * Reading order: top to bottom in rows, left to right inside a row. A note starts a new row when
 * its top is below the first note of the current row by more than half that note's height.
 */
export function readingOrder(notes: NoteRect[]): NoteRect[] {
  const byTop = [...notes].sort((a, b) => a.y - b.y || a.x - b.x);

  const rows: NoteRect[][] = [];

  for (const n of byTop) {
    const row = rows.at(-1);

    const first = row?.[0];

    if (row && first && n.y - first.y <= first.height / 2) {
      row.push(n);
    } else {
      rows.push([n]);
    }
  }

  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x || a.y - b.y));
}

/**
 * A grid for the notes on one screen. Reading order is kept, the column count gives cells closest
 * to the notes' average shape, and each note keeps its size unless its cell is smaller (it never
 * grows). Notes that don't fit even in `min`-size cells come back in `left` and stay where they are.
 * Physical px; `area` (the work area, without the taskbar) may start at negative coordinates, for a
 * monitor left of or above the primary one.
 */
export function gridLayout(
  notes: NoteRect[],
  area: Rect,
  gap: number,
  min: { width: number; height: number },
): { placed: NoteRect[]; left: string[] } {
  if (notes.length === 0) {
    return { placed: [], left: [] };
  }

  const order = readingOrder(notes);

  const aspect = order.reduce((sum, n) => sum + n.width / Math.max(1, n.height), 0) / order.length;

  let best: { cols: number; cw: number; ch: number; score: number } | null = null;

  for (let cols = 1; cols <= order.length; cols++) {
    const rows = Math.ceil(order.length / cols);

    const cw = Math.floor((area.width - gap * (cols + 1)) / cols);

    const ch = Math.floor((area.height - gap * (rows + 1)) / rows);

    if (cw < min.width || ch < min.height) {
      continue;
    }

    const score = Math.abs(Math.log(cw / ch / aspect));

    if (!best || score < best.score) {
      best = { cols, cw, ch, score };
    }
  }

  // Too many notes for this screen: as many minimum-size cells as fit.
  best ??= {
    cols: Math.max(1, Math.floor((area.width - gap) / (min.width + gap))),
    cw: min.width,
    ch: min.height,
    score: 0,
  };

  const { cols, cw, ch } = best;

  const rows = Math.max(1, Math.floor((area.height - gap) / (ch + gap)));

  const capacity = cols * rows;

  const placed = order.slice(0, capacity).map((n, i) => ({
    id: n.id,
    x: area.x + gap + (i % cols) * (cw + gap),
    y: area.y + gap + Math.floor(i / cols) * (ch + gap),
    width: Math.max(min.width, Math.min(n.width, cw)),
    height: Math.max(min.height, Math.min(n.height, ch)),
  }));

  return { placed, left: order.slice(capacity).map((n) => n.id) };
}

/**
 * `r` slid inside the work area `area` as little as needed, lined up with the edge it would cross; a
 * note wider (or taller) than the area stays at its left (or top) edge. Physical px, `area` may start
 * at negative coordinates (a monitor left of or above the primary one).
 */
export function keepInside(r: Rect, area: Rect): Rect {
  return {
    x: clamp(r.x, area.x, area.x + area.width - r.width),
    y: clamp(r.y, area.y, area.y + area.height - r.height),
    width: r.width,
    height: r.height,
  };
}

/**
 * A note that changes to `size` with its top-right corner held still (Memoa 2.0.2): the right edge
 * (`x + width`) and the top (`y`) stay, so it grows or shrinks on the left and at the bottom. Slid
 * inside `area` when it would leave it: right, left when it would cross the left edge, and up when
 * it would run below the bottom. Used for rolling up and for expanding, so both turn about the same
 * corner. Same as anchor_top_right in src-tauri/src/windows.rs.
 */
export function anchorTopRight(from: Rect, size: { width: number; height: number }, area: Rect): Rect {
  return keepInside({ x: from.x + from.width - size.width, y: from.y, width: size.width, height: size.height }, area);
}

/**
 * Where a rolled-up note goes when it grows back to `size`: its top-right corner stays (Memoa
 * 2.0.2), so it widens to the left, then it is kept inside the work area (placement.ts
 * anchorTopRight).
 */
export function expandInside(rolled: Rect, size: { width: number; height: number }, area: Rect): Rect {
  return anchorTopRight(rolled, size, area);
}

/**
 * What a note remembers between expanding and rolling up again: where it sat rolled up, and where
 * expanding put it. Device-local (never synced or backed up).
 */
export type RollMemory = { rolled: { x: number; y: number }; expanded: { x: number; y: number } };

/**
 * Where a note rolls up to: its top-right corner stays (Memoa 2.0.2), so it gets narrower from the
 * left. One exception: when expanding had to slide the note inside the screen (so its corner moved)
 * and it hasn't been dragged since (`memory.expanded` is still its place), it goes back to where it
 * was rolled up, so expanding and rolling up again leave it where it was. A note the user moved
 * forgets that.
 */
export function rollUpTo(
  expanded: Rect,
  rolledSize: { width: number; height: number },
  area: Rect,
  memory: RollMemory | null,
  tolerance: number,
): { x: number; y: number } {
  if (
    memory &&
    Math.abs(memory.expanded.x - expanded.x) <= tolerance &&
    Math.abs(memory.expanded.y - expanded.y) <= tolerance
  ) {
    return memory.rolled;
  }

  const to = anchorTopRight(expanded, rolledSize, area);

  return { x: to.x, y: to.y };
}

/** A monitor's whole screen and its work area (without the taskbar), in physical px. */
export type MonitorArea = { bounds: Rect; work: Rect };

const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * The work area a note belongs to (Memoa 2.0.1), for when Windows' own answer (currentMonitor) is
 * missing: the monitor that holds most of the note, else the one whose middle is nearest the note's
 * middle (a note dragged off every screen), else the primary monitor's. Null with no monitor at all.
 * A note at a screen's right edge has its shadow margin on the next monitor, so only the note itself
 * (without that margin) counts.
 */
export function pickArea(note: Rect, monitors: MonitorArea[], primary: MonitorArea | null): Rect | null {
  let best: { m: MonitorArea; score: number } | null = null;

  for (const m of monitors) {
    const score = overlapArea(note, m.bounds);

    if (score > 0 && (!best || score > best.score)) {
      best = { m, score };
    }
  }

  if (best) {
    return best.m.work;
  }

  const middle = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

  const c = middle(note);

  let nearest: { m: MonitorArea; d: number } | null = null;

  for (const m of monitors) {
    const mc = middle(m.bounds);

    const d = Math.hypot(mc.x - c.x, mc.y - c.y);

    if (!nearest || d < nearest.d) {
      nearest = { m, d };
    }
  }

  return nearest?.m.work ?? primary?.work ?? null;
}

/**
 * The note's own rectangle from its window's outer rectangle (physical px): the window is the
 * shadow `margin` bigger on every side. Taken from the outer size, not the inner one, so a window
 * frame Windows might add can't make the note look smaller than it is on screen.
 */
export function noteRectOf(outer: Rect, margin: number): Rect {
  return {
    x: outer.x + margin,
    y: outer.y + margin,
    width: outer.width - 2 * margin,
    height: outer.height - 2 * margin,
  };
}

/**
 * A note's size in logical px from its window's physical size at `scale` (the window's DPI scale,
 * 1.25 for 125 %). The expanded size is kept in logical px (Memoa 2.0.1), so a note rolled up on one
 * monitor and expanded on another with a different scale gets the size it had, not one that is too
 * wide for the new screen.
 */
export function logicalNoteSize(
  physical: { width: number; height: number },
  scale: number,
  shadow: number,
): { width: number; height: number } {
  return { width: physical.width / scale - 2 * shadow, height: physical.height / scale - 2 * shadow };
}

/** `logical` (a note's size in logical px) in physical px at `scale`, as Windows rounds it. */
export function physicalNoteSize(logical: { width: number; height: number }, scale: number) {
  return { width: Math.round(logical.width * scale), height: Math.round(logical.height * scale) };
}

/** True when `note` sticks out of `area` by more than `tolerance` px on any side. */
export function outside(note: Rect, area: Rect, tolerance: number): boolean {
  return (
    note.x < area.x - tolerance ||
    note.y < area.y - tolerance ||
    note.x + note.width > area.x + area.width + tolerance ||
    note.y + note.height > area.y + area.height + tolerance
  );
}
