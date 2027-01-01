import { describe, expect, it } from "vitest";
import { adjacent, type Rect } from "./placement";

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
