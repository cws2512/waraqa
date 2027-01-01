import { describe, expect, it } from "vitest";
import { atRightEdge, expandInside, rollUpTo, type Rect } from "./placement";

const rolledSize = { width: 182, height: 20 };

const big = { width: 400, height: 300 };

describe("expanding a rolled-up note inside the screen", () => {
  const screen: Rect = { x: 0, y: 0, width: 1920, height: 1040 };

  it("keeps its place when the expanded note fits", () => {
    expect(expandInside({ x: 100, y: 100, ...rolledSize }, big, screen)).toEqual({ x: 100, y: 100, ...big });
  });

  it("moves left to line up with the right edge when it would run off the screen", () => {
    const rolled = { x: 1920 - 182, y: 50, ...rolledSize };

    expect(expandInside(rolled, big, screen)).toEqual({ x: 1920 - 400, y: 50, ...big });
  });

  it("moves up when the expanded note would run below the work area", () => {
    const rolled = { x: 100, y: 1000, ...rolledSize };

    expect(expandInside(rolled, big, screen).y).toBe(1040 - 300);
  });

  it("works on a monitor left of the primary one (negative coordinates)", () => {
    const left: Rect = { x: -1280, y: 0, width: 1280, height: 984 };

    const rolled = { x: -182, y: 10, ...rolledSize };

    expect(expandInside(rolled, big, left)).toEqual({ x: -400, y: 10, ...big });
  });

  it("works in physical pixels at 150% scaling", () => {
    const hiDpi: Rect = { x: 2560, y: 0, width: 2880, height: 1620 };

    const size = { width: 600, height: 450 };

    const rolled = { x: 2560 + 2880 - 390, y: 0, width: 390, height: 42 };

    expect(expandInside(rolled, size, hiDpi).x).toBe(2560 + 2880 - 600);
  });

  it("stays at the left edge when the note is wider than the screen", () => {
    const narrow: Rect = { x: 0, y: 0, width: 300, height: 800 };

    expect(expandInside({ x: 40, y: 0, ...rolledSize }, big, narrow).x).toBe(0);
  });
});

describe("rolling the note up again", () => {
  const screen: Rect = { x: 0, y: 0, width: 1920, height: 1040 };

  it("goes back to the right edge it was rolled up at", () => {
    const rolled = { x: 1920 - 182, y: 50 };

    const expanded = expandInside({ ...rolled, ...rolledSize }, big, screen);

    const memory = { rolled, expanded: { x: expanded.x, y: expanded.y } };

    expect(rollUpTo(expanded, rolledSize, screen, memory, 2)).toEqual(rolled);
  });

  it("forgets the old place once the expanded note was dragged elsewhere", () => {
    const memory = { rolled: { x: 1660, y: 50 }, expanded: { x: 1520, y: 50 } };

    const dragged = { x: 600, y: 400, ...big };

    expect(rollUpTo(dragged, rolledSize, screen, memory, 2)).toEqual({ x: 600, y: 400 });
  });

  it("keeps the right edge when an expanded note at the right edge rolls up", () => {
    const expanded = { x: 1920 - 400, y: 80, ...big };

    expect(rollUpTo(expanded, rolledSize, screen, null, 2)).toEqual({ x: 1920 - 182, y: 80 });
  });

  it("keeps the top-left corner everywhere else", () => {
    expect(rollUpTo({ x: 300, y: 80, ...big }, rolledSize, screen, null, 2)).toEqual({ x: 300, y: 80 });
  });

  it("tells whether a note touches the right edge, within the tolerance", () => {
    expect(atRightEdge({ x: 1519, y: 0, ...big }, screen, 2)).toBe(true);

    expect(atRightEdge({ x: 1500, y: 0, ...big }, screen, 2)).toBe(false);
  });
});
