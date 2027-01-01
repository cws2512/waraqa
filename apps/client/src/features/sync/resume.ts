/**
 * Coming back to the app (Android: from the background, a phone waking up, the network returning):
 * small pure rules, so sync.ts stays thin and these stay tested (Memoa 2.0.4).
 */

/** A round that has run this long when the user comes back is taken to be stuck on a dead connection. */
export const STUCK_MS = 45_000;

/** After a failed token refresh (Google not reachable yet, the phone just woke up): one quick retry. */
export const TOKEN_RETRY_MS = 1_500;

/**
 * Whether to cut short the round that is running when the user comes back: it started before the app
 * went to the background (its connection most likely died while the phone slept), or it has run so
 * long that it must be waiting on a dead one. Cutting it is safe: a round can always be redone.
 */
export function shouldInterrupt(round: { startedAt: number | null; hiddenAt: number; now: number }): boolean {
  if (round.startedAt === null) {
    return false;
  }

  return round.startedAt <= round.hiddenAt || round.now - round.startedAt >= STUCK_MS;
}

/** What the thin sync line at the top of the Android app says; "none" when nothing needs saying. */
export type SyncBanner = "none" | "syncing" | "slow" | "failed" | "stale";

/** The line says "Syncing…" only for a round that takes a moment, and "taking long" after this. */
export const BANNER_SYNCING_MS = 1_500;

export const BANNER_SLOW_MS = 10_000;

/** Longer than this without a finished round (while syncing is on): say when the last one was. */
export const BANNER_STALE_MS = 3 * 60_000;

export function syncBanner(
  status: { state: "off" | "idle" | "syncing" | "error"; lastSyncAt: number | null; roundStartedAt: number | null },
  now: number,
): SyncBanner {
  if (status.state === "off") {
    return "none";
  }

  if (status.state === "syncing") {
    const running = status.roundStartedAt === null ? 0 : now - status.roundStartedAt;

    return running >= BANNER_SLOW_MS ? "slow" : running >= BANNER_SYNCING_MS ? "syncing" : "none";
  }

  if (status.state === "error") {
    return "failed";
  }

  return status.lastSyncAt !== null && now - status.lastSyncAt > BANNER_STALE_MS ? "stale" : "none";
}
