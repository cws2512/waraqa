import { error as logError } from "@tauri-apps/plugin-log";
import { create } from "zustand";
import { rustCipher } from "../../crypto/cipher";
import { saveDevice, useSettings } from "../settings/settings";
import { accessToken, isSignedIn } from "../sync/account";
import { driveFetch } from "../sync/driveFetch";
import { deviceId } from "../sync/store";
import { NeedsConsent } from "./mirrorDrive";
import { ops } from "./noteOps";
import { processOnce, requestGate, type RequestGate } from "./requestProcess";
import { dayOf } from "./requestSheet";
import { requestSheetApi, SheetsApiOff } from "./requestSheetApi";

/**
 * When this device acts on the request sheet (Memoa 2.1, docs/ai-request-sheet.md): about once a
 * minute while the app runs, every 5 minutes after half an hour without requests, and only where the
 * device setting says so (Windows on, Android off by default, so one device applies each request).
 * Kept apart from sync and from the mirror's uploads: a failure here changes neither.
 */

export type RequestState =
  Exclude<RequestGate, "go"> | "idle" | "working" | "needs_consent" | "sheets_api_off" | "header_mismatch" | "error";

export const useRequestSheet = create<{
  state: RequestState;
  lastAt: number | null;
  applied: number;
  /** This platform's default for the checkbox (Windows true, Android false). */
  defaultOn: boolean;
}>(() => ({ state: "off", lastAt: null, applied: 0, defaultOn: false }));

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
  const name =
    useSettings.getState().device.deviceName || (useRequestSheet.getState().defaultOn ? "Windows" : "Android");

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
    });

    if (result.state === "header_mismatch") {
      useRequestSheet.setState({ state: "header_mismatch" });

      return;
    }

    if (result.ledger !== device.aiRequestsLedger) {
      await saveDevice({ aiRequestsLedger: result.ledger });
    }

    if (result.waiting) {
      lastRequestAt = Date.now();

      next = EVERY_MS;
    }

    useRequestSheet.setState((s) => ({
      state: requestsEnabled() ? "idle" : "off",
      lastAt: Date.now(),
      applied: s.applied + result.applied,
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
 * sheet until the user ticks or unticks it (Windows yes, Android no).
 */
export function startRequestSheet(defaultOn: boolean) {
  if (started) {
    return;
  }

  started = true;

  useRequestSheet.setState({ defaultOn });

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
