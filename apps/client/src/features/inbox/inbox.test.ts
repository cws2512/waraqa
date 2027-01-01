import { describe, expect, it } from "vitest";
import { INBOX_MAX, inboxGroupOf, inboxKey, inboxText } from "./inbox";

describe("inboxKey", () => {
  it("leaves Enter and Esc to the IME while it composes", () => {
    expect(inboxKey("Enter", true)).toBeNull();
    expect(inboxKey("Escape", true)).toBeNull();
  });

  it("submits on Enter and closes on Esc otherwise", () => {
    expect(inboxKey("Enter", false)).toBe("submit");
    expect(inboxKey("Escape", false)).toBe("close");
    expect(inboxKey("a", false)).toBeNull();
  });
});

describe("inboxGroupOf", () => {
  const groups = [{ id: "g1" }, { id: "g2" }];

  it("uses the chosen group while it exists", () => {
    expect(inboxGroupOf("g2", groups)).toBe("g2");
  });

  it("falls back to no group when none is chosen or it was deleted", () => {
    expect(inboxGroupOf(null, groups)).toBeNull();
    expect(inboxGroupOf("gone", groups)).toBeNull();
  });
});

describe("inboxText", () => {
  it("trims, and skips a line of spaces", () => {
    expect(inboxText("  buy milk  ")).toBe("buy milk");
    expect(inboxText("   ")).toBeNull();
  });

  it("keeps at most INBOX_MAX characters", () => {
    expect(inboxText("a".repeat(INBOX_MAX + 10))?.length).toBe(INBOX_MAX);
  });
});
