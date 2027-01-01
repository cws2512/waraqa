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

/** How colorful a #rrggbb color is: its chroma, the largest channel minus the smallest (0 to 255). */
function chroma(hex: string) {
  const n = parseInt(hex.slice(1), 16);

  const parts = [16, 8, 0].map((shift) => (n >> shift) & 0xff);

  return Math.max(...parts) - Math.min(...parts);
}

/** The hue of a #rrggbb color in degrees (0 to 360). */
function hue(hex: string) {
  const n = parseInt(hex.slice(1), 16);

  const [r, g, b] = [16, 8, 0].map((shift) => ((n >> shift) & 0xff) / 255);

  const max = Math.max(r, g, b);

  const d = max - Math.min(r, g, b);

  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;

  return (h * 60 + 360) % 360;
}

/** The standard set before Memoa 2.0.2, to check that every colorful preset got more vivid. */
const BEFORE_2_0_2 = {
  yellow: "#ffea84",
  green: "#b4eaa6",
  blue: "#b0d6ff",
  pink: "#ffb8d4",
  purple: "#d4bdff",
  orange: "#ffc681",
} as const;

const COLORFUL = ["yellow", "green", "blue", "pink", "purple", "orange"] as const;

describe("the preset palette (Memoa 2.0.2, vivid)", () => {
  it("keeps every color name, so saved notes keep their color", () => {
    expect(PALETTE_NAMES).toEqual(["yellow", "green", "blue", "pink", "purple", "orange", "gray", "white"]);
  });

  it("makes every colorful preset clearly more vivid than before, and keeps white and gray", () => {
    for (const name of COLORFUL) {
      expect(chroma(PALETTE[name])).toBeGreaterThanOrEqual(chroma(BEFORE_2_0_2[name]) + 40);
    }

    expect(PALETTE.white).toBe("#ffffff");

    expect(chroma(PALETTE.gray)).toBe(0);
  });

  it("keeps the bright set at least as vivid as the standard one", () => {
    for (const name of COLORFUL) {
      expect(chroma(colorHex(name, false, "bright"))).toBeGreaterThanOrEqual(chroma(PALETTE[name]));
    }
  });

  it("keeps dark text readable (WCAG AA, at least 4.5:1) on every preset, in every palette", () => {
    for (const palette of PALETTE_SET_NAMES) {
      for (const name of PALETTE_NAMES) {
        expect(contrast(colorHex(name, false, palette), "#1f1f1f")).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps the title bar's text readable (at least 4.5:1) on every preset's title bar shade", () => {
    for (const palette of PALETTE_SET_NAMES) {
      for (const name of PALETTE_NAMES) {
        // NoteWindow's title bar: the note's color 15 % darker, with readableTextColor on it.
        const bar = darken(colorHex(name, false, palette), 0.15);

        expect(contrast(bar, readableTextColor(bar))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("gives every colorful preset a border of its own hue that stands out from the note and the paper", () => {
    for (const palette of PALETTE_SET_NAMES) {
      for (const name of COLORFUL) {
        const color = colorHex(name, false, palette);

        const border = noteBorderColor(color, false);

        expect(Math.abs(hue(border) - hue(color))).toBeLessThanOrEqual(3);

        expect(contrast(border, color)).toBeGreaterThanOrEqual(1.75);

        expect(contrast(border, "#ffffff")).toBeGreaterThanOrEqual(1.8);
      }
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
