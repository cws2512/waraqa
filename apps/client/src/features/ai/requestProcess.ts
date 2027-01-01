import type { NoteOps } from "./apply";
import { handleAiRequest } from "./apply";
import { mirrorGate } from "./mirror";
import {
  claimCells,
  planSheet,
  recordDone,
  resultCells,
  stillOurs,
  type Decision,
  type Ledger,
  type MemoaCells,
} from "./requestSheet";

/** Whether this device may act on the request sheet now. */
export type RequestGate = "off" | "mirror_off" | "signed_out" | "needs_ack" | "waiting_sheet" | "go";

/**
 * The request sheet lives in the mirror folder and answers in notes.json, so it needs the mirror, and
 * it respects the mirror's encryption go-ahead: with E2EE on, nothing is read or applied until the
 * user chose plain text for the mirror.
 */
export function requestGate(s: {
  enabled: boolean;
  mirrorOn: boolean;
  signedIn: boolean;
  encrypted: boolean;
  plaintextOk: boolean;
  sheetId: string | null;
}): RequestGate {
  if (!s.enabled) {
    return "off";
  }

  const mirror = mirrorGate({
    enabled: s.mirrorOn,
    signedIn: s.signedIn,
    encrypted: s.encrypted,
    plaintextOk: s.plaintextOk,
  });

  if (mirror === "off") {
    return "mirror_off";
  }

  if (mirror !== "go") {
    return mirror;
  }

  return s.sheetId ? "go" : "waiting_sheet";
}

/** The sheet as requestProcess uses it (requestSheetApi.ts, or a fake in tests). */
export type SheetApi = {
  read: (id: string) => Promise<readonly (readonly unknown[])[]>;
  write: (id: string, rows: { row: number; cells: MemoaCells }[]) => Promise<void>;
};

export type ProcessDeps = {
  api: SheetApi;
  ops: NoteOps;
  sheetId: string;
  ledger: Ledger;
  today: string;
  now: () => Date;
  /** How this device signs its rows (column N), e.g. "Windows · 3f2a". */
  by: string;
  /** Waits between the claim and reading it back. */
  sleep: (ms: number) => Promise<void>;
};

export type ProcessResult =
  { state: "header_mismatch" } | { state: "idle"; ledger: Ledger; applied: number; rejected: number; waiting: boolean };

/** How long a claim stands before it is read back. */
export const CLAIM_WAIT_MS = 2_000;

/**
 * One round: read the sheet, refuse what the rules refuse, claim the rest, read the claims back, apply
 * what is still ours with the app's note functions (apply.ts → protocol.ts `planRequest`), and write
 * columns K–N. A header that isn't exactly the columns stops the round before anything is written.
 */
export async function processOnce(d: ProcessDeps): Promise<ProcessResult> {
  const values = await d.api.read(d.sheetId);

  const plan = planSheet(values, d.ledger, d.today);

  if (!plan.ok) {
    return { state: "header_mismatch" };
  }

  const rejects = plan.decisions.filter((x) => x.kind === "reject");

  const applies = plan.decisions.filter((x): x is Extract<Decision, { kind: "apply" }> => x.kind === "apply");

  const answered: Decision[] = [];

  const writes: { row: number; cells: MemoaCells }[] = rejects.map((r) => ({
    row: r.row,
    cells: resultCells({ ok: false, error: r.error }, d.now(), d.by),
  }));

  answered.push(...rejects);

  let mine: typeof applies = [];

  if (applies.length > 0) {
    const claim = claimCells(d.now(), d.by);

    await d.api.write(
      d.sheetId,
      applies.map((a) => ({ row: a.row, cells: claim })),
    );

    await d.sleep(CLAIM_WAIT_MS);

    const again = await d.api.read(d.sheetId);

    mine = applies.filter((a) => stillOurs(again[a.row - 1], claim));
  }

  let applied = 0;

  for (const a of mine) {
    let cells: MemoaCells;

    try {
      const outcome = await handleAiRequest(a.request, { enabled: true, port: 0 }, d.ops);

      cells = resultCells(outcome, d.now(), d.by);

      if (outcome.ok) {
        applied++;
      }
    } catch {
      // Never the row's text in the sheet or a log: only that it failed.
      cells = ["error", "busy", d.now().toISOString(), d.by];
    }

    writes.push({ row: a.row, cells });

    answered.push(a);
  }

  await d.api.write(d.sheetId, writes);

  return {
    state: "idle",
    ledger: answered.length > 0 ? recordDone(d.ledger, d.today, answered) : d.ledger,
    applied,
    rejected: writes.length - applied,
    waiting: plan.decisions.length > 0,
  };
}
