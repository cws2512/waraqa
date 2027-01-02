import { error as logError } from "@tauri-apps/plugin-log";
import { create } from "zustand";
import { rustCipher } from "../../crypto/cipher";
import { saveDevice, useSettings } from "../settings/settings";
import { accessToken, isSignedIn } from "../sync/account";
import { driveFetch } from "../sync/driveFetch";
import { deviceId } from "../sync/store";
import { NeedsConsent } from "./mirrorDrive";
import { handleAiRequest } from "./apply";
import { ops } from "./noteOps";
import { decide, mergePending, PENDING_MAX_AGE_MS, type PendingRequest } from "./requestPending";
import { processOnce, requestGate, type RequestGate } from "./requestProcess";
import { dayOf, resultCells } from "./requestSheet";
import { requestSheetApi, SheetsApiOff } from "./requestSheetApi";

/**
 * When this device acts on the request sheet (Memoa 2.1, docs/ai-request-sheet.md): about once a
 * minute while the app runs, every 5 minutes after half an hour without requests, and only where the
 * user turned it on (off by default on both Windows and Android since Memoa 2.1.1: only a device
 * where the user ticked it, after the consent step, reads the sheet). Valid requests wait in the
 * device's list until the user applies or rejects them (requestPending.ts), unless "Apply without
 * approval" is on. Kept apart from sync and from the mirror's uploads: a failure here changes neither.
 */

export type RequestState =
  Exclude<RequestGate, "go"> | "idle" | "working" | "needs_consent" | "sheets_api_off" | "header_mismatch" | "error";

export const useRequestSheet = create<{
  state: RequestState;
  lastAt: number | null;
  applied: number;
  /** Requests that started waiting for the user since Memoa started. */
  pended: number;
  /** This platform's default for the checkbox (off on both platforms since Memoa 2.1.1). */
  defaultOn: boolean;
  /** How this device names itself in column N when it has no name ("Windows" or "Android"). */
  platform: string;
}>(() => ({ state: "off", lastAt: null, applied: 0, pended: 0, defaultOn: false, platform: "Windows" }));

const EVERY_MS = 60_000;

const QUIET_EVERY_MS = 5 * 60_000;

/** After this long without a request, reads slow down to QUIET_EVERY_MS. */
const QUIET_AFTER_MS = 30 * 60_000;

const CONSENT_PAUSE_MS = 60 * 60_000;

const ERROR_PAUSE_MS = 5 * 60_000;

const api = requestSheetApi({ fetch: driveFetch, token: accessToken });

let timer: ReturnType<typeof setTimeout> | undefined;

let busy = false;

let lastRequestAt = Date.now();

/** The sheet whose tabs were set up in this run of the app. */
let setUpFor: string | null = null;

export function requestsEnabled(): boolean {
  return useSettings.getState().device.aiRequests ?? useRequestSheet.getState().defaultOn;
}

function schedule(ms: number) {
  clearTimeout(timer);

  timer = setTimeout(() => {
    timer = undefined;

    void runOnce();
  }, ms);
}

async function label(): Promise<string> {
  const name = useSettings.getState().device.deviceName || useRequestSheet.getState().platform;

  return `${name} · ${(await deviceId()).slice(0, 4)}`;
}

async function runOnce(): Promise<void> {
  if (busy) {
    schedule(EVERY_MS);

    return;
  }

  busy = true;

  let next = Date.now() - lastRequestAt > QUIET_AFTER_MS ? QUIET_EVERY_MS : EVERY_MS;

  try {
    const { prefs, device } = useSettings.getState();

    const sheetId = device.aiMirrorIds.requestsId;

    const gate = requestGate({
      enabled: requestsEnabled(),
      mirrorOn: prefs.aiMirror,
      signedIn: await isSignedIn(),
      encrypted: (await rustCipher.status()) !== "off",
      plaintextOk: prefs.aiMirrorPlaintextOk,
      sheetId,
    });

    if (gate !== "go" || !sheetId) {
      useRequestSheet.setState({ state: gate === "go" ? "waiting_sheet" : gate });

      return;
    }

    useRequestSheet.setState({ state: "working" });

    if (setUpFor !== sheetId) {
      await api.setup(sheetId);

      setUpFor = sheetId;
    }

    const result = await processOnce({
      api,
      ops,
      sheetId,
      ledger: device.aiRequestsLedger,
      today: dayOf(new Date()),
      now: () => new Date(),
      by: await label(),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      pending: device.aiPending,
      autoApply: device.aiAutoApply,
    });

    if (result.state === "header_mismatch") {
      useRequestSheet.setState({ state: "header_mismatch" });

      return;
    }

    // Merged into the list as it is now: the user may have applied or rejected one meanwhile.
    const changed = result.delta.added.length > 0 || result.delta.done.length > 0 || result.delta.expired.size > 0;

    if (result.ledger !== device.aiRequestsLedger || changed) {
      await saveDevice({
        aiRequestsLedger: result.ledger,
        ...(changed ? { aiPending: mergePending(useSettings.getState().device.aiPending, result.delta) } : {}),
      });
    }

    if (result.waiting) {
      lastRequestAt = Date.now();

      next = EVERY_MS;
    }

    useRequestSheet.setState((s) => ({
      state: requestsEnabled() ? "idle" : "off",
      lastAt: Date.now(),
      applied: s.applied + result.applied,
      pended: s.pended + result.pended,
    }));
  } catch (e) {
    if (e instanceof NeedsConsent) {
      next = CONSENT_PAUSE_MS;

      useRequestSheet.setState({ state: "needs_consent" });
    } else if (e instanceof SheetsApiOff) {
      next = CONSENT_PAUSE_MS;

      useRequestSheet.setState({ state: "sheets_api_off" });
    } else {
      next = ERROR_PAUSE_MS;

      useRequestSheet.setState({ state: "error" });

      // Never a row's text: only what failed.
      void logError(`AI request sheet failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  } finally {
    busy = false;

    if (requestsEnabled()) {
      schedule(next);
    }
  }
}

/** Checks the sheet now (Settings → "Check now", after signing in again, or after a setting changed). */
export function requestsNow() {
  lastRequestAt = Date.now();

  if (requestsEnabled()) {
    schedule(0);
  } else {
    clearTimeout(timer);

    timer = undefined;

    useRequestSheet.setState({ state: "off" });
  }
}

let started = false;

/**
 * Starts beside the mirror in the window that syncs. `defaultOn`: whether this platform acts on the
 * sheet until the user ticks or unticks it (false on both platforms since Memoa 2.1.1; kept as a
 * parameter so a value saved as null keeps meaning "the platform's default"). `platform`: the name
 * column N uses when the device has none.
 */
export function startRequestSheet(defaultOn: boolean, platform: "Windows" | "Android") {
  if (started) {
    return;
  }

  started = true;

  useRequestSheet.setState({ defaultOn, platform });

  useSettings.subscribe((now, before) => {
    if (
      now.device.aiRequests !== before.device.aiRequests ||
      now.prefs.aiMirror !== before.prefs.aiMirror ||
      now.prefs.aiMirrorPlaintextOk !== before.prefs.aiMirrorPlaintextOk ||
      now.device.aiMirrorIds.requestsId !== before.device.aiMirrorIds.requestsId
    ) {
      requestsNow();
    }
  });

  requestsNow();
}

/**
 * The user's Apply on a waiting request (Settings → AI edit requests): checks it against the notes as
 * they are now (a note changed since the request was written refuses it as `conflict`), applies it
 * like the user's own edit and keeps the outcome until it is written to the row.
 */
export async function applyPending(requestId: string): Promise<PendingRequest["answer"]> {
  const item = useSettings.getState().device.aiPending.find((p) => p.requestId === requestId && !p.answer);

  if (!item) {
    return undefined;
  }

  let answer: NonNullable<PendingRequest["answer"]>;

  if (Date.now() - item.at > PENDING_MAX_AGE_MS) {
    // Too old to apply: the row says `expired`, as if nobody had decided.
    answer = resultCells({ ok: false, error: "expired" }, new Date(), await label());

    await saveDevice({ aiPending: decide(useSettings.getState().device.aiPending, requestId, answer) });

    requestsNow();

    return answer;
  }

  try {
    const outcome = await handleAiRequest(item.request, { enabled: true, port: 0 }, ops);

    answer = resultCells(outcome, new Date(), await label());

    if (outcome.ok) {
      useRequestSheet.setState((s) => ({ applied: s.applied + 1 }));
    }
  } catch (e) {
    answer = ["error", "busy", new Date().toISOString(), await label()];

    void logError(`AI request could not be applied: ${e instanceof Error ? e.message : String(e)}`);
  }

  await saveDevice({ aiPending: decide(useSettings.getState().device.aiPending, requestId, answer) });

  requestsNow();

  return answer;
}

/** The user's Reject: the note stays as it is; the row gets `rejected` / `user_rejected`. */
export async function rejectPending(requestId: string): Promise<void> {
  const answer = resultCells({ ok: false, error: "user_rejected" }, new Date(), await label());

  await saveDevice({ aiPending: decide(useSettings.getState().device.aiPending, requestId, answer) });

  requestsNow();
}
