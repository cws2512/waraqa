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
