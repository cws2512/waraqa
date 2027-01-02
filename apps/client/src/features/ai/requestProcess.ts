import type { NoteOps } from "./apply";
import { handleAiRequest } from "./apply";
import { mirrorGate } from "./mirror";
import { expired, locate, needsApproval, room, type PendingDelta, type PendingRequest } from "./requestPending";
import {
  cellsOf,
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
  /**
   * Memoa 2.1.1: the requests waiting on this device (device setting `aiPending`) and whether the
   * user ticked "Apply without approval". Left out, nothing is applied without approval.
   */
  pending?: readonly PendingRequest[];
  autoApply?: boolean;
};

export type ProcessResult =
  | { state: "header_mismatch" }
  | {
      state: "idle";
      ledger: Ledger;
      applied: number;
      rejected: number;
      /** Requests that now wait for the user's Apply or Reject. */
      pended: number;
      waiting: boolean;
      /** What changed in the waiting list (requestPending.ts mergePending). */
      delta: PendingDelta;
    };

/** How long a claim stands before it is read back. */
export const CLAIM_WAIT_MS = 2_000;

/**
 * One round: read the sheet, refuse what the rules refuse, claim the rest and read the claims back.
 * What is still ours waits for the user's approval (requestPending.ts), unless "Apply without
 * approval" is on and it is a create or append: those are applied with the app's note functions
 * (apply.ts → protocol.ts `planRequest`). Answers the user gave since the last round, and requests
 * that expired, are written to their rows. Memoa writes only columns K–N. A header that isn't exactly
 * the columns stops the round before anything is written.
 */
export async function processOnce(d: ProcessDeps): Promise<ProcessResult> {
  const values = await d.api.read(d.sheetId);

  const plan = planSheet(values, d.ledger, d.today);

  if (!plan.ok) {
    return { state: "header_mismatch" };
  }

  const pending = d.pending ?? [];

  const autoApply = d.autoApply ?? false;

  const rejects = plan.decisions.filter((x) => x.kind === "reject");

  const allApplies = plan.decisions.filter((x): x is Extract<Decision, { kind: "apply" }> => x.kind === "apply");

  // Requests that must wait only go as far as the waiting list has room; the rest stay unclaimed
  // (status empty) for a later round.
  let free = room(pending);

  const applies = allApplies.filter((a) => {
    const op = a.request.op as Parameters<typeof needsApproval>[0];

    if (!needsApproval(op, autoApply)) {
      return true;
    }

    if (free <= 0) {
      return false;
    }

    free--;

    return true;
  });

  const answered: Decision[] = [];

  const writes: { row: number; cells: MemoaCells }[] = rejects.map((r) => ({
    row: r.row,
    cells: resultCells({ ok: false, error: r.error }, d.now(), d.by),
  }));

  answered.push(...rejects);

  let mine: typeof applies = [];

  let again: readonly (readonly unknown[])[] = values;

  if (applies.length > 0) {
    const claim = claimCells(d.now(), d.by);

    await d.api.write(
      d.sheetId,
      applies.map((a) => ({ row: a.row, cells: claim })),
    );

    await d.sleep(CLAIM_WAIT_MS);

    again = await d.api.read(d.sheetId);

    mine = applies.filter((a) => stillOurs(again[a.row - 1], claim));
  }

  let applied = 0;

  const added: PendingRequest[] = [];

  const agentOf = (row: number) => cellsOf(values[row - 1] ?? [])[1] ?? "";

  for (const a of mine) {
    const op = a.request.op as Parameters<typeof needsApproval>[0];

    if (needsApproval(op, autoApply)) {
      // Claimed (K = claimed) and kept for the user; the note doesn't change until Apply.
      added.push({
        requestId: a.requestId,
        row: a.row,
        sheetId: d.sheetId,
        agent: agentOf(a.row),
        request: a.request,
        at: d.now().getTime(),
        by: d.by,
      });

      answered.push(a);

      continue;
    }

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

  // The user's answers (and expiries) for requests of this sheet, written to the row that still
  // carries this device's claim. A row that no longer does (edited or removed) gets nothing.
  const expiries = expired(pending, d.now(), d.by);

  const done: string[] = [];

  let answersWritten = 0;

  for (const p of pending) {
    const answer = p.answer ?? expiries.get(p.requestId);

    if (!answer) {
      continue;
    }

    if (p.sheetId !== d.sheetId) {
      // The sheet was made again since: nothing to write to.
      done.push(p.requestId);

      continue;
    }

    const at = locate(again, p);

    if (at !== null) {
      writes.push({ row: at, cells: answer });

      answersWritten++;
    }

    done.push(p.requestId);
  }

  if (writes.length > 0) {
    await d.api.write(d.sheetId, writes);
  }

  const resultsWritten = writes.length - answersWritten;

  return {
    state: "idle",
    ledger: answered.length > 0 ? recordDone(d.ledger, d.today, answered) : d.ledger,
    applied,
    rejected: Math.max(0, resultsWritten - applied),
    pended: added.length,
    waiting: plan.decisions.length > 0,
    delta: { added, done, expired: expiries },
  };
}
