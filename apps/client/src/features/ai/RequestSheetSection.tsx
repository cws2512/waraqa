import { useEffect, useState } from "react";
import { saveDevice, useSettings, useT } from "../settings/settings";
import { signIn } from "../sync/account";
import { ConsentPanel } from "./ConsentPanel";
import { REQUEST_SHEET } from "./mirror";
import { mirrorNow } from "./mirrorRun";
import { ops } from "./noteOps";
import type { NoteFacts } from "./protocol";
import { previewOf, waiting, type PendingRequest } from "./requestPending";
import { applyPending, rejectPending, requestsNow, useRequestSheet } from "./requestSheetRun";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

const primary = "rounded bg-accent px-3 py-1 text-sm font-medium text-on-accent hover:bg-accent/85";

/**
 * Settings → Google Drive sync → "AI edit request sheet" (Memoa 2.1, features/ai/requestSheetRun.ts):
 * whether this device acts on the rows AI tools add to the request sheet. Off by default on every
 * device (Memoa 2.1.1); ticking it opens a consent panel. Valid requests wait below ("Waiting for
 * approval") until the user applies or rejects each one, unless "Apply without approval" is ticked.
 */
export function RequestSheetSection() {
  const t = useT();

  const chosen = useSettings((s) => s.device.aiRequests);

  const autoApply = useSettings((s) => s.device.aiAutoApply);

  const pending = useSettings((s) => s.device.aiPending);

  const lang = useSettings((s) => s.prefs.language);

  const { state, lastAt, applied, pended, defaultOn } = useRequestSheet();

  const on = chosen ?? defaultOn;

  const [asking, setAsking] = useState(false);

  const [askingAuto, setAskingAuto] = useState(false);

  async function allow() {
    await signIn();

    mirrorNow();

    requestsNow();
  }

  const note: Partial<Record<typeof state, string>> = {
    mirror_off: t("requests.mirrorOff"),
    waiting_sheet: t("requests.waitingSheet", { sheet: REQUEST_SHEET }),
    needs_ack: t("requests.needsAck"),
    signed_out: t("requests.signedOut"),
    header_mismatch: t("requests.headerMismatch", { sheet: REQUEST_SHEET }),
    sheets_api_off: t("requests.sheetsApiOff"),
    error: t("requests.error"),
  };

  const open = waiting(pending);

  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={on || asking}
          onChange={(e) => {
            if (e.target.checked) {
              setAsking(true);
            } else {
              setAsking(false);

              void saveDevice({ aiRequests: false });
            }
          }}
        />

        <span>
          {t("requests.enable", { sheet: REQUEST_SHEET })}

          <span className="block text-sm text-gray-500">{t("requests.explain")}</span>
        </span>
      </label>

      {asking && !on && (
        <ConsentPanel
          title={t("requests.consent.title")}
          points={[
            t("requests.consent.plain", { sheet: REQUEST_SHEET }),
            t("requests.consent.approval"),
            t("requests.consent.rules"),
          ]}
          onAgree={() => {
            setAsking(false);

            void saveDevice({ aiRequests: true });
          }}
          onCancel={() => setAsking(false)}
        />
      )}

      {on && note[state] && (
        <p
          role="alert"
          className={`text-sm ${state === "error" || state === "header_mismatch" ? "text-red-700" : "text-amber-700"}`}
        >
          {note[state]}
        </p>
      )}

      {on && state === "needs_consent" && (
        <div role="alert" className="space-y-2 rounded border border-gray-300 p-3 text-sm">
          <p>{t("mirror.needsConsent")}</p>

          <button type="button" className={button} onClick={() => void allow()}>
            {t("mirror.allow")}
          </button>
        </div>
      )}

      {on && (
        <label className="flex items-start gap-2 ps-6">
          <input
            type="checkbox"
            className="mt-1"
            checked={autoApply || askingAuto}
            onChange={(e) => {
              if (e.target.checked) {
                setAskingAuto(true);
              } else {
                setAskingAuto(false);

                void saveDevice({ aiAutoApply: false });
              }
            }}
          />

          <span>
            {t("requests.autoApply")}

            <span className="block text-sm text-gray-500">{t("requests.autoApply.explain")}</span>
          </span>
        </label>
      )}

      {on && askingAuto && !autoApply && (
        <div role="alert" className="ms-6 space-y-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <p>{t("requests.autoApply.warning")}</p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              onClick={() => {
                setAskingAuto(false);

                void saveDevice({ aiAutoApply: true });
              }}
            >
              {t("requests.autoApply.confirm")}
            </button>

            <button type="button" className={button} onClick={() => setAskingAuto(false)}>
              {t("consent.cancel")}
            </button>
          </div>
        </div>
      )}

      {(on || open.length > 0) && <PendingList items={open} />}

      {on && lastAt !== null && (
        <p className="text-sm text-gray-500">
          {t("requests.last", {
            time: new Intl.DateTimeFormat(lang, { timeStyle: "short" }).format(lastAt),
            count: String(applied),
            pended: String(pended),
          })}
        </p>
      )}

      {on && (
        <button type="button" className={button} onClick={() => requestsNow()}>
          {t("requests.checkNow")}
        </button>
      )}
    </div>
  );
}

/** "Waiting for approval: N": each request with what it would change, and Apply / Reject. */
function PendingList({ items }: { items: PendingRequest[] }) {
  const t = useT();

  const [notes, setNotes] = useState<NoteFacts[]>([]);

  const [busy, setBusy] = useState<string | null>(null);

  const [outcome, setOutcome] = useState<string | null>(null);

  const key = items.map((p) => p.requestId).join(",");

  useEffect(() => {
    if (!key) {
      return;
    }

    void ops
      .list()
      .then(setNotes)
      .catch(() => setNotes([]));
  }, [key]);

  async function act(p: PendingRequest, apply: boolean) {
    setBusy(p.requestId);

    setOutcome(null);

    try {
      if (apply) {
        const answer = await applyPending(p.requestId);

        setOutcome(
          answer?.[0] === "done" ? t("requests.applied") : t("requests.notApplied", { reason: answer?.[1] ?? "error" }),
        );
      } else {
        await rejectPending(p.requestId);

        setOutcome(t("requests.rejected"));
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2 rounded border border-gray-200 p-3 text-sm">
      <p className="font-semibold">{t("requests.pending.title", { count: String(items.length) })}</p>

      {items.length === 0 && <p className="text-gray-500">{t("requests.pending.empty")}</p>}

      {items.length > 0 && <p className="text-gray-500">{t("requests.pending.explain")}</p>}

      {items.map((p) => {
        const view = previewOf(p.request, notes.find((n) => n.id === ("id" in p.request ? p.request.id : "")));

        return (
          <div key={p.requestId} className="space-y-1 rounded border border-gray-200 p-2">
            <p>
              <span className="font-medium">{t(`requests.op.${view.op}`)}</span>{" "}
              <span className="text-gray-500">{t("requests.pending.from", { agent: p.agent || "?" })}</span>
            </p>

            <p dir="auto" className="break-words text-gray-700">
              {view.op === "create"
                ? t("requests.pending.newNote")
                : t("requests.pending.note", { title: view.noteTitle || t("note.untitled"), id: view.noteId ?? "" })}
            </p>

            {view.missing && <p className="text-amber-700">{t("requests.pending.missing")}</p>}

            {view.replacesBody && <p className="text-amber-700">{t("requests.pending.replaces")}</p>}

            {view.toTrash && <p className="text-amber-700">{t("requests.pending.toTrash")}</p>}

            {view.title && (
              <Change label={t("requests.pending.titleLabel")} before={view.title.before} after={view.title.after} />
            )}

            {view.text && (
              <Change
                label={view.appends ? t("requests.pending.added") : t("requests.pending.textLabel")}
                before={view.appends ? null : view.text.before}
                after={view.text.after}
              />
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={primary} disabled={busy !== null} onClick={() => void act(p, true)}>
                {t("requests.apply")}
              </button>

              <button type="button" className={button} disabled={busy !== null} onClick={() => void act(p, false)}>
                {t("requests.reject")}
              </button>
            </div>
          </div>
        );
      })}

      {outcome && (
        <p role="status" className="text-gray-600">
          {outcome}
        </p>
      )}
    </div>
  );
}

function Change({ label, before, after }: { label: string; before: string | null; after: string }) {
  const t = useT();

  return (
    <div className="space-y-0.5">
      <p className="text-xs text-gray-500">{label}</p>

      {before !== null && (
        <p dir="auto" className="rounded bg-red-50 px-2 py-1 break-words whitespace-pre-wrap text-red-900">
          <span className="text-xs">{t("requests.pending.before")} </span>
          {before || "—"}
        </p>
      )}

      <p dir="auto" className="rounded bg-green-50 px-2 py-1 break-words whitespace-pre-wrap text-green-900">
        <span className="text-xs">{t("requests.pending.after")} </span>
        {after || "—"}
      </p>
    </div>
  );
}
