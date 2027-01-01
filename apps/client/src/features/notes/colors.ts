/**
 * Preset note colors. A note stores the name (so dark mode can swap in DARK_PALETTE) or a custom "#rrggbb".
 * Memoa 2.0.2 made them clearly more vivid, like sticky-note paper: white stays, gray stays neutral,
 * and dark text keeps at least WCAG AA (4.5:1) on each color and on its title bar shade (colors.test.ts).
 * The Android widget keeps a copy (NotesWidgetService.kt PALETTE); a test checks that both match.
 */
export const PALETTE = {
  yellow: "#ffdc2e",
  green: "#7fdc5a",
  blue: "#5eb4ff",
  pink: "#ff7fb3",
  purple: "#b08cff",
  orange: "#ff9d3a",
  gray: "#d5d5d5",
  white: "#ffffff",
} as const;

export type PaletteName = keyof typeof PALETTE;

/** The same colors for dark mode: deep enough for light text. Custom colors stay as chosen. */
const DARK_PALETTE: Record<PaletteName, string> = {
  yellow: "#4f4720",
  green: "#2b472a",
  blue: "#253a52",
  pink: "#522b3c",
  purple: "#3d3157",
  orange: "#573b1f",
  gray: "#3a3a3c",
  white: "#2c2c2e",
};

export const PALETTE_NAMES = Object.keys(PALETTE) as PaletteName[];

/**
 * More colors under the presets in the color panel (Toolbar): a stronger row and a deep row for
 * light text. Saved as plain "#rrggbb" like a custom color, so older app versions show them too.
 * shortcut: no dark-mode variants (custom colors keep theirs as chosen); add some if they look harsh.
 */
export const EXTRA_COLORS = [
  "#ffd54f",
  "#aed581",
  "#4dd0e1",
  "#64b5f6",
  "#f06292",
  "#ba68c8",
  "#ff8a65",
  "#a1887f",
  "#c62828",
  "#2e7d32",
  "#00695c",
  "#1565c0",
  "#283593",
  "#6a1b9a",
  "#4e342e",
  "#37474f",
];

export function isPaletteName(color: string): color is PaletteName {
  return Object.hasOwn(PALETTE, color);
}

/** Other sets of the same colors (Settings → Palette). Dark mode keeps DARK_PALETTE whichever is chosen. */
const PALETTE_SETS: Record<PaletteSet, Record<PaletteName, string>> = {
  standard: PALETTE,
  pastel: {
    yellow: "#fff8cc",
    green: "#e3f7dc",
    blue: "#e1effe",
    pink: "#ffe6ef",
    purple: "#efe7ff",
    orange: "#ffe9cc",
    gray: "#eeeeee",
    white: "#ffffff",
  },
  // Memoa 2.0.2: still a step more vivid than the standard set.
  bright: {
    yellow: "#ffd400",
    green: "#5fd43a",
    blue: "#3aa3ff",
    pink: "#ff6ea9",
    purple: "#9a6cff",
    orange: "#ff8a1f",
    gray: "#c8c8c8",
    white: "#ffffff",
  },
};

export const PALETTE_SET_NAMES = ["standard", "pastel", "bright"] as const;

export type PaletteSet = (typeof PALETTE_SET_NAMES)[number];

export function colorHex(color: string, dark = false, palette: PaletteSet = "standard"): string {
  return isPaletteName(color) ? (dark ? DARK_PALETTE : PALETTE_SETS[palette])[color] : color;
}

/** A hex color `amount` (0–1) of the way to black; anything else comes back as it is. */
export function darken(hex: string, amount: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);

  if (!match) {
    return hex;
  }

  const n = parseInt(match[1], 16);

  const parts = [16, 8, 0].map((shift) =>
    Math.round(((n >> shift) & 0xff) * (1 - amount))
      .toString(16)
      .padStart(2, "0"),
  );

  return `#${parts.join("")}`;
}

/** `hex` moved `amount` (0 to 1) of the way toward `target`; either left as is when not #rrggbb. */
export function mix(hex: string, target: string, amount: number): string {
  const a = /^#([0-9a-f]{6})$/i.exec(hex);

  const b = /^#([0-9a-f]{6})$/i.exec(target);

  if (!a || !b) {
    return hex;
  }

  const [na, nb] = [parseInt(a[1], 16), parseInt(b[1], 16)];

  const parts = [16, 8, 0].map((shift) => {
    const from = (na >> shift) & 0xff;

    const to = (nb >> shift) & 0xff;

    return Math.round(from + (to - from) * amount)
      .toString(16)
      .padStart(2, "0");
  });

  return `#${parts.join("")}`;
}

/**
 * A note's border (Memoa 2.0.1): a deeper shade of the note's own color instead of a gray line, so
 * the outline goes with the title bar. In dark mode it is mixed toward white, since a dark color made
 * darker still would vanish on the dark paper. A white note keeps a soft gray outline, so it still
 * stands apart from a white background.
 */
export function noteBorderColor(noteColor: string, dark: boolean): string {
  return dark ? mix(noteColor, "#ffffff", 0.25) : darken(noteColor, 0.3);
}

const DARK = "#1f1f1f";

const LIGHT = "#ffffff";

/** Dark or light text, whichever has more contrast (WCAG relative luminance) on `background`. */
export function readableTextColor(background: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(background);

  if (!match) {
    return DARK;
  }

  const n = parseInt(match[1], 16);

  const channel = (shift: number) => {
    const c = ((n >> shift) & 0xff) / 255;

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };

  const l = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);

  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? DARK : LIGHT;
}

// The last two are bundled with the app (index.css), so they also work on Android.
export const FONTS = [
  "Segoe UI",
  "Tahoma",
  "Arial",
  "Times New Roman",
  "Courier New",
  "Segoe Print",
  "Comic Sans MS",
  "JetBrains Mono",
  "MesloLGM Nerd Font",
  "Malgun Gothic",
  "Dotum",
  "Gulim",
  "Batang",
  "Pretendard",
  "Noto Sans KR",
];

export const FONT_SIZES = [11, 12, 13, 14, 16, 18, 20, 24, 28];

/** Patterns behind a note's text; a note stores the name, or null for plain paper. */
export const PAPERS = ["dots", "lines", "grid"] as const;

export type Paper = (typeof PAPERS)[number];

/**
 * CSS for a paper pattern, drawn in a faint shade of the text color. Sizes are in em, so lines
 * follow the note's font size; "local" makes the pattern scroll with the text.
 */
export function paperStyle(paper: Paper | null, textColor: string) {
  if (!paper) {
    return {};
  }

  const ink = `color-mix(in srgb, ${textColor} 18%, transparent)`;

  const line = (to: string) => `linear-gradient(to ${to}, transparent calc(100% - 1px), ${ink} calc(100% - 1px))`;

  const patterns = {
    dots: { backgroundImage: `radial-gradient(circle, ${ink} 1px, transparent 1.5px)`, backgroundSize: "1.2em 1.2em" },
    lines: { backgroundImage: line("bottom"), backgroundSize: "100% 1.5em" },
    grid: { backgroundImage: `${line("bottom")}, ${line("right")}`, backgroundSize: "1.2em 1.2em" },
  };

  return { ...patterns[paper], backgroundAttachment: "local" };
}
