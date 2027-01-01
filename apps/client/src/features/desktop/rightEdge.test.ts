import { describe, expect, it } from "vitest";
import {
  expandInside,
  keepInside,
  logicalNoteSize,
  noteRectOf,
  outside,
  physicalNoteSize,
  pickArea,
  rollUpTo,
  type MonitorArea,
  type Rect,
} from "./placement";

// Memoa 2.0.1: a note rolled up at a screen's right edge has to expand inside that screen.

const SHADOW = 8;

/** A 1920×1080 monitor at `x` with a 40 px taskbar at the bottom, scaled by `scale` (physical px). */
const monitor = (x: number, scale = 1): MonitorArea => ({
  bounds: { x, y: 0, width: 1920 * scale, height: 1080 * scale },
  work: { x, y: 0, width: 1920 * scale, height: 1040 * scale },
});

describe("which screen a note is on when Windows doesn't say (currentMonitor() === null)", () => {
  const primary = monitor(0);

  const right = monitor(1920);

  it("takes the monitor that holds most of the note", () => {
    const note: Rect = { x: 1700, y: 100, width: 182, height: 20 };

    expect(pickArea(note, [primary, right], primary)).toEqual(primary.work);
  });

  it("ignores the shadow margin that reaches onto the next monitor", () => {
    // The note's right edge is at the primary screen's edge; its window's margin is on the right monitor.
    const note: Rect = { x: 1920 - 182, y: 100, width: 182, height: 20 };

    expect(pickArea(note, [right, primary], primary)).toEqual(primary.work);
  });

  it("takes the nearest monitor for a note dragged off every screen", () => {
    const note: Rect = { x: 5000, y: 100, width: 182, height: 20 };

    expect(pickArea(note, [primary, right], primary)).toEqual(right.work);
  });

  it("falls back to the primary monitor, then to nothing", () => {
    const note: Rect = { x: 0, y: 0, width: 182, height: 20 };

    expect(pickArea(note, [], primary)).toEqual(primary.work);

    expect(pickArea(note, [], null)).toBeNull();
  });
});

describe("the note's rectangle from the window's outer size", () => {
  it("takes the shadow margin off every side", () => {
    expect(noteRectOf({ x: 1730, y: 92, width: 198, height: 36 }, 8)).toEqual({
      x: 1738,
      y: 100,
      width: 182,
      height: 20,
    });
  });
});

describe("the expanded size across DPI scales", () => {
  it.each([1, 1.25, 1.5, 2])("comes back to the same logical size at %s×", (scale) => {
    const physical = physicalNoteSize({ width: 260 + 2 * SHADOW, height: 240 + 2 * SHADOW }, scale);

    const logical = logicalNoteSize(physical, scale, SHADOW);

    expect(logical.width).toBeCloseTo(260, 0);

    expect(logical.height).toBeCloseTo(240, 0);
  });

  it("gives the note its own size on a monitor with another scale", () => {
    // Rolled up at 150 % (a 390 px wide window at 1.5 = 260 logical), expanded on a 100 % monitor.
    const logical = logicalNoteSize({ width: 390 + 2 * 12, height: 360 + 2 * 12 }, 1.5, SHADOW);

    expect(physicalNoteSize(logical, 1)).toEqual({ width: 260, height: 240 });
  });
});

describe("expanding at the right edge, at 100 %, 125 %, 150 % and 200 %", () => {
  it.each([1, 1.25, 1.5, 2])("keeps the whole expanded note inside the work area at %s×", (scale) => {
    const area = monitor(0, scale).work;

    const m = Math.round(SHADOW * scale);

    const rolledW = Math.round(182 * scale);

    // Rolled up with the note's right edge on the screen's edge (its window's margin past it).
    const rolledWindow: Rect = {
      x: area.width - rolledW - m,
      y: 100,
      width: rolledW + 2 * m,
      height: Math.round(20 * scale) + 2 * m,
    };

    const rolled = noteRectOf(rolledWindow, m);

    const size = physicalNoteSize({ width: 260, height: 240 }, scale);

    const to = expandInside(rolled, size, area);

    expect(outside(to, area, 0)).toBe(false);

    expect(to.x + to.width).toBe(area.x + area.width);

    // Rolling up again goes back to where it was rolled up.
    const memory = { rolled: { x: rolled.x, y: rolled.y }, expanded: { x: to.x, y: to.y } };

    expect(rollUpTo(to, { width: rolledW, height: rolled.height }, area, memory, Math.round(4 * scale))).toEqual(
      memory.rolled,
    );
  });

  it("puts a note that Windows left past the edge back inside (the check after expanding)", () => {
    const area = monitor(0).work;

    const shown: Rect = { x: 1920 - 182, y: 100, width: 260, height: 240 };

    expect(outside(shown, area, 1)).toBe(true);

    expect(keepInside(shown, area).x).toBe(1920 - 260);
  });

  it("allows a pixel of rounding", () => {
    const area = monitor(0).work;

    expect(outside({ x: 1661, y: 0, width: 260, height: 100 }, area, 1)).toBe(false);

    expect(outside({ x: 1662, y: 0, width: 260, height: 100 }, area, 1)).toBe(true);
  });
});

// Memoa 2.0.2: expanding and rolling up hold the top-right corner still, at every DPI scale.
describe("the top-right corner stays, at the left edge, the middle and the right edge", () => {
  const cases = [1, 1.25, 1.5, 2].flatMap((scale) =>
    (["left", "middle", "right"] as const).map((where) => [scale, where] as const),
  );

  it.each(cases)("at %s× with the note at the %s", (scale, where) => {
    const area = monitor(0, scale).work;

    const rolledW = Math.round(182 * scale);

    const rolledH = Math.round(20 * scale);

    const size = physicalNoteSize({ width: 260, height: 240 }, scale);

    const x = { left: area.x, middle: Math.round(area.width / 2), right: area.x + area.width - rolledW }[where];

    const rolled: Rect = { x, y: Math.round(100 * scale), width: rolledW, height: rolledH };

    const right = rolled.x + rolled.width;

    const to = expandInside(rolled, size, area);

    expect(outside(to, area, 0)).toBe(false);

    expect(to.y).toBe(rolled.y);

    if (where === "left") {
      // Widening to the left would leave the screen: it stops at the left edge instead.
      expect(to.x).toBe(area.x);
    } else {
      expect(to.x + to.width).toBe(right);
    }

    // Rolling up holds the expanded note's top-right corner too.
    const back = rollUpTo(to, { width: rolledW, height: rolledH }, area, null, Math.round(4 * scale));

    expect(back.x + rolledW).toBe(to.x + to.width);

    expect(back.y).toBe(to.y);
  });

  it("moves up when expanding near the bottom would run below the taskbar", () => {
    const area = monitor(0, 1.25).work;

    const size = physicalNoteSize({ width: 260, height: 240 }, 1.25);

    const rolled: Rect = { x: 900, y: area.height - 25, width: 228, height: 25 };

    const to = expandInside(rolled, size, area);

    expect(to.y + to.height).toBe(area.y + area.height);

    expect(to.x + to.width).toBe(rolled.x + rolled.width);
  });
});
