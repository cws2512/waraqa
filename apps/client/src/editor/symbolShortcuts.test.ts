import { describe, expect, it } from "vitest";
import { findSymbolShortcut, normalizeShortcut, shortcutFromEvent } from "./symbolShortcuts";

type Event = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

const event = (init: Partial<Event>): Event => ({
  key: "",
  code: "",
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...init,
});

describe("normalizeShortcut", () => {
  it("writes modifiers in one order and letters in upper case", () => {
    expect(normalizeShortcut("shift+ctrl+enter")).toBe("Ctrl+Shift+Enter");

    expect(normalizeShortcut("Alt+arrowright")).toBe("Alt+ArrowRight");

    expect(normalizeShortcut("alt+s")).toBe("Alt+S");

    expect(normalizeShortcut("Alt+8")).toBe("Alt+8");

    expect(normalizeShortcut("Alt+.")).toBe("Alt+.");
  });

  it("keeps a plus key and rejects an empty shortcut", () => {
    expect(normalizeShortcut("Ctrl++")).toBe("Ctrl++");

    expect(normalizeShortcut("")).toBe("");
  });
});

describe("shortcutFromEvent", () => {
  it("reads the physical key, so an input method or keyboard layout can't change it", () => {
    expect(shortcutFromEvent(event({ key: "Process", code: "KeyS", altKey: true }))).toBe("Alt+S");

    expect(shortcutFromEvent(event({ key: "ㄴ", code: "KeyS", altKey: true }))).toBe("Alt+S");

    expect(shortcutFromEvent(event({ key: "Enter", code: "Enter", ctrlKey: true, shiftKey: true }))).toBe(
      "Ctrl+Shift+Enter",
    );

    expect(shortcutFromEvent(event({ key: ".", code: "Period", altKey: true }))).toBe("Alt+.");

    expect(shortcutFromEvent(event({ key: "8", code: "Digit8", altKey: true }))).toBe("Alt+8");
  });

  it("ignores modifier keys held alone", () => {
    expect(shortcutFromEvent(event({ key: "Alt", code: "AltLeft", altKey: true }))).toBeNull();
  });
});

describe("findSymbolShortcut", () => {
  const defaults = [
    { key: "Ctrl+Enter", text: "□ " },
    { key: "Ctrl+Shift+Enter", text: "☑ " },
    { key: "Alt+ArrowRight", text: "→ " },
    { key: "Alt+.", text: "· " },
    { key: "Alt+8", text: "※ " },
    { key: "Alt+S", text: "★ " },
  ];

  it("matches the default shortcuts from their keyboard events", () => {
    const enter = shortcutFromEvent(event({ key: "Enter", code: "Enter", ctrlKey: true }));

    expect(findSymbolShortcut(defaults, enter ?? "")?.text).toBe("□ ");

    const right = shortcutFromEvent(event({ key: "ArrowRight", code: "ArrowRight", altKey: true }));

    expect(findSymbolShortcut(defaults, right ?? "")?.text).toBe("→ ");

    const star = shortcutFromEvent(event({ key: "Process", code: "KeyS", altKey: true }));

    expect(findSymbolShortcut(defaults, star ?? "")?.text).toBe("★ ");
  });

  it("skips a shortcut with no symbol", () => {
    expect(findSymbolShortcut([{ key: "Alt+S", text: "" }], "Alt+S")).toBeUndefined();
  });
});
