import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const { isWebUrl, openExternalUrl } = await import("./externalUrl");

const { invoke } = await import("@tauri-apps/api/core");

describe("web links opened outside the app", () => {
  it("accepts http and https addresses with a host", () => {
    expect(isWebUrl("https://example.com/a?b=1")).toBe(true);

    expect(isWebUrl(" http://example.com ")).toBe(true);

    expect(isWebUrl("HTTPS://Example.com/Path")).toBe(true);
  });

  it("refuses every other scheme and local paths", () => {
    for (const bad of [
      "javascript:alert(1)",
      "file:///C:/Windows/System32/calc.exe",
      "C:\\Windows\\System32\\calc.exe",
      "data:text/html,<script>alert(1)</script>",
      "mailto:someone@example.com",
      "waraqa://note/abc",
      "https://",
      "not a url",
      "",
    ]) {
      expect(isWebUrl(bad), bad).toBe(false);
    }
  });

  it("hands only http(s) addresses to the Rust opener", async () => {
    vi.mocked(invoke).mockReset();

    await openExternalUrl(" https://example.com/x ");

    expect(invoke).toHaveBeenCalledWith("open_external_url", { url: "https://example.com/x" });

    await openExternalUrl("javascript:alert(1)");

    await openExternalUrl("file:///C:/secret.txt");

    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
