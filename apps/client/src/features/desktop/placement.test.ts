import { describe, expect, it } from "vitest";
import { adjacent, gridLayout, readingOrder, type NoteRect, type Rect } from "./placement";

const screen: Rect = { x: 0, y: 0, width: 1000, height: 800 };

const size = { width: 260, height: 240 };

const rect = (x: number, y: number, width = 260, height = 240): Rect => ({ x, y, width, height });

describe("placing a new note next to the note it was opened from", () => {
  it("goes to the right of the note, 12 px away, with its top lined up", () => {
    const anchor = rect(100, 100);

    expect(adjacent(anchor, size, [anchor], screen, 12, 60)).toEqual(rect(100 + 260 + 12, 100));
  });

  it("goes below when the right side is taken by another note", () => {
    const anchor = rect(100, 100);

    const blocker = rect(372, 100);

    expect(adjacent(anchor, size, [anchor, blocker], screen, 12, 60)).toEqual(rect(100, 100 + 240 + 12));
  });

  it("goes left when right and below are taken, then above", () => {
    const anchor = rect(400, 300);

    const right = rect(400 + 272, 300);

    const below = rect(400, 300 + 252);

    expect(adjacent(anchor, size, [anchor, right, below], screen, 12, 60)).toEqual(rect(400 - 272, 300));

    const left = rect(400 - 272, 300);

    expect(adjacent(anchor, size, [anchor, right, below, left], screen, 12, 60)).toEqual(rect(400, 300 - 252));
  });

  it("falls back to the opposite side when the right side runs off the work area", () => {
    // Right edge of the screen is 10 px away: 12 px to the right plus a 260 px note won't fit.
    const anchor = rect(1000 - 260 - 10, 200);

    // Below is inside the screen and free, so it comes before the left side.
    expect(adjacent(anchor, size, [anchor], screen, 12, 60)).toEqual(rect(anchor.x, 200 + 252));

    // Taking below out too leaves the opposite side: left.
    const blocker = rect(anchor.x, 200 + 252);

    expect(adjacent(anchor, size, [anchor, blocker], screen, 12, 60)).toEqual(rect(anchor.x - 272, 200));
  });

  it("uses the last-resort spot near the work area's top-left when no side is free", () => {
    const anchor = rect(0, 0);

    // Every side is out of the work area or covered: a full-width anchor at the top-left with notes everywhere.
    const wall: Rect[] = [rect(0, 0, 1000, 800)];

    expect(adjacent(anchor, size, wall, screen, 12, 60)).toEqual(rect(60, 60));
  });

  it("keeps the note inside the work area when every side is taken only by edges", () => {
    const area: Rect = { x: 100, y: 50, width: 300, height: 300 };

    const anchor = rect(100, 50);

    // Right and below slide inside; the work area is too small for a 260×240 note beside the anchor,
    // so the last-resort spot is clamped inside it.
    const spot = adjacent(anchor, size, [anchor], area, 12, 60);

    expect(spot.x).toBeGreaterThanOrEqual(area.x);

    expect(spot.y).toBeGreaterThanOrEqual(area.y);

    expect(spot.x + spot.width).toBeLessThanOrEqual(area.x + area.width);

    expect(spot.y + spot.height).toBeLessThanOrEqual(area.y + area.height);
  });
});

const note = (id: string, x: number, y: number, width = 260, height = 240): NoteRect => ({ id, x, y, width, height });

describe("arranging the notes of one screen in a grid", () => {
  const min = { width: 160, height: 120 };

  const overlap = (a: Rect, b: Rect) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  it("keeps reading order and the sizes that fit", () => {
    const area = { x: 0, y: 0, width: 1920, height: 1040 };

    const { placed, left } = gridLayout([note("b", 900, 10), note("a", 10, 10), note("c", 10, 600)], area, 12, min);

    expect(placed.map((p) => p.id)).toEqual(["a", "b", "c"]);

    expect(placed[0]).toMatchObject({ x: 12, y: 12, width: 260, height: 240 });

    expect(left).toEqual([]);
  });

  it("puts notes at slightly different heights in one row", () => {
    expect(readingOrder([note("b", 500, 40), note("a", 10, 0), note("c", 10, 400)]).map((n) => n.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("stays on a monitor left of the primary one (negative x)", () => {
    const area = { x: -1920, y: 0, width: 1920, height: 1040 };

    const { placed } = gridLayout([note("a", -1500, 100), note("b", -800, 100)], area, 12, min);

    expect(placed.every((p) => p.x >= -1920 && p.x + p.width <= 0)).toBe(true);
  });

  it("keeps the scaled gap at 150%", () => {
    const area = { x: 0, y: 0, width: 2880, height: 1560 };

    const { placed } = gridLayout([note("a", 0, 0, 390, 360), note("b", 500, 0, 390, 360)], area, 18, {
      width: 240,
      height: 180,
    });

    const [first, second] = placed;

    expect(first && second && second.x - (first.x + first.width)).toBeGreaterThanOrEqual(18);
  });

  it("shrinks big notes to their cell, never overlaps, and leaves the ones that don't fit", () => {
    const area = { x: 0, y: 0, width: 400, height: 300 };

    const many = Array.from({ length: 10 }, (_, i) => note(String(i), i * 10, 0, 800, 600));

    const { placed, left } = gridLayout(many, area, 12, min);

    expect(placed.length).toBeGreaterThan(0);

    expect(placed.every((p) => p.x + p.width <= 400 && p.y + p.height <= 300)).toBe(true);

    expect(placed.every((p, i) => placed.every((q, j) => i === j || !overlap(p, q)))).toBe(true);

    expect(placed.length + left.length).toBe(10);
  });

  it("does nothing without notes", () => {
    expect(gridLayout([], screen, 12, min)).toEqual({ placed: [], left: [] });
  });
});
