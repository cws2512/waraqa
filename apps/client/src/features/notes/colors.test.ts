import { describe, expect, it } from "vitest";
import {
  colorHex,
  darken,
  mix,
  noteBorderColor,
  PALETTE,
  PALETTE_NAMES,
  PALETTE_SET_NAMES,
  readableTextColor,
} from "./colors";
import widget from "../../../src-tauri/gen/android/app/src/main/java/com/waraqa/app/NotesWidgetService.kt?raw";

/** WCAG contrast ratio of two #rrggbb colors. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);

    const c = (shift: number) => {
      const v = ((n >> shift) & 0xff) / 255;

      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };

    return 0.2126 * c(16) + 0.7152 * c(8) + 0.0722 * c(0);
  };

  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);

  return (hi + 0.05) / (lo + 0.05);
}

describe("readableTextColor", () => {
  it("uses dark text on every preset color, in every palette", () => {
    for (const palette of PALETTE_SET_NAMES) {
      for (const name of PALETTE_NAMES) {
        expect(readableTextColor(colorHex(name, false, palette))).toBe("#1f1f1f");
      }
    }
  });

  it("uses light text on every dark-mode preset color", () => {
    for (const name of PALETTE_NAMES) {
      expect(readableTextColor(colorHex(name, true))).toBe("#ffffff");
    }
  });

  it("uses light text on dark custom colors", () => {
    expect(readableTextColor("#000000")).toBe("#ffffff");

    expect(readableTextColor("#1E3A8A")).toBe("#ffffff");
  });

  it("falls back to dark text for anything that isn't #rrggbb", () => {
    expect(readableTextColor("red")).toBe("#1f1f1f");
  });
});

describe("colorHex", () => {
  it("passes custom colors through and ignores prototype names", () => {
    expect(colorHex("#123456")).toBe("#123456");

    expect(colorHex("toString")).toBe("toString");
  });
});

describe("the preset palette (Memoa 2.0, more vivid)", () => {
  it("keeps every color name, so saved notes keep their color", () => {
    expect(PALETTE_NAMES).toEqual(["yellow", "green", "blue", "pink", "purple", "orange", "gray", "white"]);
  });

  it("keeps dark text comfortably readable (at least 7:1) on every preset", () => {
    for (const name of PALETTE_NAMES) {
      expect(contrast(PALETTE[name], "#1f1f1f")).toBeGreaterThanOrEqual(7);
    }
  });

  it("matches the Android widget's copy of the palette", () => {
    for (const name of PALETTE_NAMES) {
      expect(widget).toContain(`"${name}" to "${PALETTE[name]}"`);
    }
  });
});

describe("the note's border follows its color (Memoa 2.0.1)", () => {
  it("is a deeper shade of the note's color in light mode", () => {
    expect(noteBorderColor("#ffeb3b", false)).toBe(darken("#ffeb3b", 0.3));

    expect(noteBorderColor("#ffeb3b", false)).not.toBe(noteBorderColor("#90caf9", false));
  });

  it("keeps a soft gray outline on a white note", () => {
    expect(noteBorderColor("#ffffff", false)).toBe("#b3b3b3");
  });

  it("is lighter than a dark note's color in dark mode, so it shows on dark paper", () => {
    expect(noteBorderColor("#000000", true)).toBe("#404040");
  });

  it("mixes two colors and leaves other values alone", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");

    expect(mix("red", "#ffffff", 0.5)).toBe("red");
  });
});
