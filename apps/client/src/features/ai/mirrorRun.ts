import { error as logError } from "@tauri-apps/plugin-log";
import { create } from "zustand";
import { rustCipher } from "../../crypto/cipher";
import { onChange } from "../../lib/events";
import { listGroups } from "../groups/groups";
import { listNotes } from "../notes/notes";
import { saveDevice, useSettings } from "../settings/settings";
import { accessToken, isSignedIn } from "../sync/account";
import { driveFetch } from "../sync/driveFetch";
import { useSyncStatus } from "../sync/sync";
import { mirrorFile, mirrorGate, mirrorKey, mirrorReadme } from "./mirror";
import { mirrorDrive, NeedsConsent } from "./mirrorDrive";

/** When the AI mirror (mirror.ts) uploads: after changes settle, at most once a minute. */

export type MirrorState = "off" | "idle" | "uploading" | "signed_out" | "needs_ack" | "needs_consent" | "error";

export const useMirror = create<{ state: MirrorState; lastAt: number | null }>(() => ({ state: "off", lastAt: null }));

/** Changes are collected this long before an upload. */
const SETTLE_MS = 10_000;

/** Uploads are at least this far apart. */
const MIN_GAP_MS = 60_000;

let timer: ReturnType<typeof setTimeout> | undefined;

let busy = false;

let lastUpload = 0;

/** After a refusal, no new try before this (ms): an hour without the Drive permission, 5 minutes after an error. */
let pausedUntil = 0;

const CONSENT_PAUSE_MS = 60 * 60_000;

const ERROR_PAUSE_MS = 5 * 60_000;

/** What was last uploaded, so a quiet sync round uploads nothing. */
let lastKey: string | null = null;

const drive = mirrorDrive({ fetch: driveFetch, token: accessToken });

function enabled() {
  return useSettings.getState().prefs.aiMirror;
}

/** Checks soon whether there's anything new to upload. */
export function mirrorSoon(ms = SETTLE_MS) {
  if (!enabled()) {
    stopMirror();

    return;
  }

  // One check already waits: keep it (sync rounds every few seconds would otherwise push it back forever).
  if (timer !== undefined && ms > 0) {
    return;
  }

  clearTimeout(timer);

  timer = setTimeout(
    () => {
      timer = undefined;

      void runMirror();
    },
    Math.max(ms, lastUpload + MIN_GAP_MS - Date.now(), pausedUntil - Date.now()),
  );
}

/** Turned off: nothing more goes up from here on. */
export function stopMirror() {
  clearTimeout(timer);

  timer = undefined;

  useMirror.setState({ state: "off" });
}

async function runMirror(): Promise<void> {
  if (busy) {
    mirrorSoon();

    return;
  }

  busy = true;

  try {
    const { prefs, device } = useSettings.getState();

    const gate = mirrorGate({
      enabled: prefs.aiMirror,
      signedIn: await isSignedIn(),
      encrypted: (await rustCipher.status()) !== "off",
      plaintextOk: prefs.aiMirrorPlaintextOk,
    });

    if (gate !== "go") {
      useMirror.setState({ state: gate });

      return;
    }

    const file = mirrorFile(await listNotes(), await listGroups(), Date.now());

    const key = mirrorKey(file);

    if (key === lastKey) {
      useMirror.setState({ state: "idle" });

      return;
    }

    useMirror.setState({ state: "uploading" });

    // Unticked while the notes were being read: upload nothing.
    if (!enabled()) {
      useMirror.setState({ state: "off" });

      return;
    }

    const ids = await drive.upload(device.aiMirrorIds, JSON.stringify(file, null, 2), mirrorReadme);

    lastKey = key;

    lastUpload = Date.now();

    if (JSON.stringify(ids) !== JSON.stringify(device.aiMirrorIds)) {
      await saveDevice({ aiMirrorIds: ids });
    }

    useMirror.setState({ state: enabled() ? "idle" : "off", lastAt: lastUpload });
  } catch (e) {
    if (e instanceof NeedsConsent) {
      // Asking again every round would only be refused again: wait for "Sign in again to allow".
      pausedUntil = Date.now() + CONSENT_PAUSE_MS;

      useMirror.setState({ state: "needs_consent" });
    } else {
      pausedUntil = Date.now() + ERROR_PAUSE_MS;

      useMirror.setState({ state: "error" });

      // Never the notes themselves: only what failed.
      void logError(`AI mirror failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  } finally {
    busy = false;
  }
}

/** Moves the Drive folder to Drive's trash (Settings, after the mirror was turned off). */
export async function trashMirrorFolder() {
  await drive.trashFolder(useSettings.getState().device.aiMirrorIds);

  lastKey = null;

  await saveDevice({ aiMirrorIds: { folderId: null, notesId: null, readmeId: null, requestsId: null } });
}

/** After the user allowed the Drive folder (signed in again), or chose to go on despite encryption. */
export function mirrorNow() {
  lastKey = null;

  pausedUntil = 0;

  mirrorSoon(0);
}

let started = false;

/** Runs beside sync in the window that syncs: after each round that went through, and after edits. */
export async function startMirror() {
  if (started) {
    return;
  }

  started = true;

  useSyncStatus.subscribe((now, before) => {
    if (now.lastSyncAt !== before.lastSyncAt) {
      mirrorSoon();
    }
  });

  // Ticked or unticked here, or on another device (the setting syncs).
  useSettings.subscribe((now, before) => {
    if (now.prefs.aiMirror !== before.prefs.aiMirror) {
      if (now.prefs.aiMirror) {
        mirrorNow();
      } else {
        stopMirror();
      }
    } else if (now.prefs.aiMirrorPlaintextOk && !before.prefs.aiMirrorPlaintextOk) {
      mirrorNow();
    }
  });

  await onChange((change) => {
    if (change.type === "note" || change.type === "group") {
      mirrorSoon();
    }
  });

  mirrorSoon();
}
