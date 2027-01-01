import { describe, expect, it } from "vitest";
import { BANNER_SLOW_MS, BANNER_STALE_MS, BANNER_SYNCING_MS, STUCK_MS, shouldInterrupt, syncBanner } from "./resume";

describe("coming back to the app", () => {
  it("cuts short a round that was in flight while the app was in the background", () => {
    expect(shouldInterrupt({ startedAt: 1_000, hiddenAt: 2_000, now: 60_000 })).toBe(true);

    // Started after coming back, and only a moment ago: it's a fresh round, leave it.
    expect(shouldInterrupt({ startedAt: 3_000, hiddenAt: 2_000, now: 4_000 })).toBe(false);
  });

  it("cuts short a round that has run so long it must be stuck", () => {
    expect(shouldInterrupt({ startedAt: 10_000, hiddenAt: 0, now: 10_000 + STUCK_MS })).toBe(true);

    expect(shouldInterrupt({ startedAt: 10_000, hiddenAt: 0, now: 10_000 + STUCK_MS - 1 })).toBe(false);
  });

  it("has nothing to cut when no round runs", () => {
    expect(shouldInterrupt({ startedAt: null, hiddenAt: 5_000, now: 9_000 })).toBe(false);
  });
});

describe("the sync line at the top of the Android app", () => {
  const at = (
    state: "off" | "idle" | "syncing" | "error",
    lastSyncAt: number | null,
    roundStartedAt: number | null,
  ) => ({
    state,
    lastSyncAt,
    roundStartedAt,
  });

  it("stays quiet for a quick round, then says syncing, then that it takes long", () => {
    expect(syncBanner(at("syncing", 0, 100_000), 100_000 + BANNER_SYNCING_MS - 1)).toBe("none");

    expect(syncBanner(at("syncing", 0, 100_000), 100_000 + BANNER_SYNCING_MS)).toBe("syncing");

    expect(syncBanner(at("syncing", 0, 100_000), 100_000 + BANNER_SLOW_MS)).toBe("slow");
  });

  it("shows a failed round until the next one goes through", () => {
    expect(syncBanner(at("error", 0, null), 1)).toBe("failed");

    expect(syncBanner(at("idle", 1, null), 2)).toBe("none");
  });

  it("says when the last sync was once that's a while ago", () => {
    expect(syncBanner(at("idle", 0, null), BANNER_STALE_MS)).toBe("none");

    expect(syncBanner(at("idle", 0, null), BANNER_STALE_MS + 1)).toBe("stale");
  });

  it("says nothing while syncing is off (signed out: Settings says why)", () => {
    expect(syncBanner(at("off", 0, null), BANNER_STALE_MS * 10)).toBe("none");
  });
});
