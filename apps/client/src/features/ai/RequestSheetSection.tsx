import { saveDevice, useSettings, useT } from "../settings/settings";
import { signIn } from "../sync/account";
import { REQUEST_SHEET } from "./mirror";
import { mirrorNow } from "./mirrorRun";
import { requestsNow, useRequestSheet } from "./requestSheetRun";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

/**
 * Settings → Google Drive sync → "AI edit request sheet" (Memoa 2.1, features/ai/requestSheetRun.ts):
 * whether this device acts on the rows AI assistants add to the request sheet. On for Windows and off
 * for Android until ticked or unticked, so one device applies each request.
 */
export function RequestSheetSection() {
  const t = useT();

  const chosen = useSettings((s) => s.device.aiRequests);

  const lang = useSettings((s) => s.prefs.language);

  const { state, lastAt, applied, defaultOn } = useRequestSheet();

  const on = chosen ?? defaultOn;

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

  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={on}
          onChange={(e) => void saveDevice({ aiRequests: e.target.checked })}
        />

        <span>
          {t("requests.enable", { sheet: REQUEST_SHEET })}

          <span className="block text-sm text-gray-500">{t("requests.explain")}</span>
        </span>
      </label>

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

      {on && lastAt !== null && (
        <p className="text-sm text-gray-500">
          {t("requests.last", {
            time: new Intl.DateTimeFormat(lang, { timeStyle: "short" }).format(lastAt),
            count: String(applied),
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
