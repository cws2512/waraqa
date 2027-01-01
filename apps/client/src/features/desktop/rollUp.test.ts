import { describe, expect, it } from "vitest";
import { expandInside, keepInside, rollUpTo, type Rect } from "./placement";

// Memoa 2.0.2: rolling up and expanding both hold the note's top-right corner still.

const rolledSize = { width: 182, height: 20 };

const big = { width: 400, height: 300 };

const screen: Rect = { x: 0, y: 0, width: 1920, height: 1040 };

describe("expanding a rolled-up note about its top-right corner", () => {
  it("keeps the right edge and the top, and widens to the left", () => {
    expect(expandInside({ x: 800, y: 100, ...rolledSize }, big, screen)).toEqual({
      x: 800 + 182 - 400,
      y: 100,
      ...big,
    });
  });

  it("keeps a note rolled up at the screen's right edge on that edge", () => {
    const rolled = { x: 1920 - 182, y: 50, ...rolledSize };

    expect(expandInside(rolled, big, screen)).toEqual({ x: 1920 - 400, y: 50, ...big });
  });

  it("stops at the left edge when widening to the left would leave the screen", () => {
    expect(expandInside({ x: 100, y: 100, ...rolledSize }, big, screen)).toEqual({ x: 0, y: 100, ...big });
  });

  it("moves up when the expanded note would run below the work area", () => {
    const rolled = { x: 800, y: 1000, ...rolledSize };

    expect(expandInside(rolled, big, screen).y).toBe(1040 - 300);
  });

  it("works on a monitor left of the primary one (negative coordinates)", () => {
    const left: Rect = { x: -1280, y: 0, width: 1280, height: 984 };

    const rolled = { x: -182, y: 10, ...rolledSize };

    expect(expandInside(rolled, big, left)).toEqual({ x: -400, y: 10, ...big });

    expect(expandInside({ x: -1250, y: 10, ...rolledSize }, big, left).x).toBe(-1280);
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

describe("rolling the note up about its top-right corner", () => {
  it("keeps the right edge and the top, and gets narrower from the left", () => {
    expect(rollUpTo({ x: 300, y: 80, ...big }, rolledSize, screen, null, 2)).toEqual({ x: 300 + 400 - 182, y: 80 });
  });

  it("keeps the right edge when an expanded note at the right edge rolls up", () => {
    const expanded = { x: 1920 - 400, y: 80, ...big };

    expect(rollUpTo(expanded, rolledSize, screen, null, 2)).toEqual({ x: 1920 - 182, y: 80 });
  });

  it("goes back to where it was rolled up when expanding had to slide it inside the screen", () => {
    const rolled = { x: 100, y: 50 };

    const expanded = expandInside({ ...rolled, ...rolledSize }, big, screen);

    expect(expanded.x).toBe(0);

    const memory = { rolled, expanded: { x: expanded.x, y: expanded.y } };

    expect(rollUpTo(expanded, rolledSize, screen, memory, 2)).toEqual(rolled);
  });

  it("forgets the old place once the expanded note was dragged elsewhere", () => {
    const memory = { rolled: { x: 1660, y: 50 }, expanded: { x: 1520, y: 50 } };

    const dragged = { x: 600, y: 400, ...big };

    expect(rollUpTo(dragged, rolledSize, screen, memory, 2)).toEqual({ x: 600 + 400 - 182, y: 400 });
  });

  it("without a remembered place, rolls up under the expanded note's own right edge", () => {
    for (const x of [0, 700, 1920 - 182]) {
      const rolled = { x, y: 200, ...rolledSize };

      const expanded = expandInside(rolled, big, screen);

      expect(rollUpTo(expanded, rolledSize, screen, null, 2).x + rolledSize.width).toBe(
        Math.max(x + rolledSize.width, big.width),
      );
    }
  });
});

describe("keeping a note inside the work area", () => {
  it("slides a note that sticks out past the right edge back inside", () => {
    expect(keepInside({ x: 1800, y: 10, ...big }, screen)).toEqual({ x: 1920 - 400, y: 10, ...big });
  });

  it("leaves a note that is inside where it is", () => {
    expect(keepInside({ x: 50, y: 60, ...big }, screen)).toEqual({ x: 50, y: 60, ...big });
  });
});
