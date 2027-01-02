import { useState } from "react";
import { ConfirmButton } from "../../lib/ConfirmButton";
import { savePrefs, useSettings, useT } from "../settings/settings";
import { signIn } from "../sync/account";
import { MIRROR_FOLDER } from "./mirror";
import { mirrorNow, trashMirrorFolder, useMirror } from "./mirrorRun";
import { ConsentPanel } from "./ConsentPanel";
import { RequestSheetSection } from "./RequestSheetSection";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

/**
 * Settings → Google Drive sync → "Mirror my notes to a Google Drive folder" (features/ai/mirror.ts):
 * off by default. Ticking it opens a consent panel (Memoa 2.1.1): the mirror turns on only after
 * "Agree and turn on". Unticking stops it at once. Apart from sync: turning it off changes nothing
 * about syncing.
 */
export function MirrorSection() {
  const t = useT();

  const { aiMirror, aiMirrorPlaintextOk } = useSettings((s) => s.prefs);

  const hasFolder = useSettings((s) => s.device.aiMirrorIds.folderId !== null);

  const lang = useSettings((s) => s.prefs.language);

  const { state, lastAt } = useMirror();

  const [removed, setRemoved] = useState(false);

  const [problem, setProblem] = useState<string | null>(null);

  // The consent panel is open: the box shows ticked, but nothing is saved until "Agree and turn on".
  const [asking, setAsking] = useState(false);

  async function allow() {
    setProblem(null);

    try {
      await signIn();

      mirrorNow();
    } catch (e) {
      setProblem(String(e));
    }
  }

  async function remove() {
    setProblem(null);

    try {
      await trashMirrorFolder();

      setRemoved(true);
    } catch (e) {
      setProblem(String(e));
    }
  }

  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={aiMirror || asking}
          onChange={(e) => {
            setRemoved(false);

            if (e.target.checked) {
              setAsking(true);
            } else {
              setAsking(false);

              void savePrefs({ aiMirror: false });
            }
          }}
        />

        <span>
          {t("mirror.enable")}

          <span className="block text-sm text-gray-500">{t("mirror.explain", { folder: MIRROR_FOLDER })}</span>
        </span>
      </label>

      {asking && !aiMirror && (
        <ConsentPanel
          title={t("mirror.consent.title")}
          points={[
            t("mirror.consent.copy", { folder: MIRROR_FOLDER }),
            t("mirror.consent.e2ee"),
            t("mirror.consent.stop"),
            t("mirror.consent.default"),
          ]}
          onAgree={() => {
            setAsking(false);

            void savePrefs({ aiMirror: true });
          }}
          onCancel={() => setAsking(false)}
        />
      )}

      {aiMirror && state === "needs_ack" && (
        <div role="alert" className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{t("mirror.encryptedWarning")}</p>

          <button type="button" className={button} onClick={() => void savePrefs({ aiMirrorPlaintextOk: true })}>
            {t("mirror.encryptedGoOn")}
          </button>
        </div>
      )}

      {aiMirror && aiMirrorPlaintextOk && state !== "needs_ack" && (
        <p className="text-sm text-amber-700">{t("mirror.plainNote")}</p>
      )}

      {aiMirror && state === "needs_consent" && (
        <div role="alert" className="space-y-2 rounded border border-gray-300 p-3 text-sm">
          <p>{t("mirror.needsConsent")}</p>

          <button type="button" className={button} onClick={() => void allow()}>
            {t("mirror.allow")}
          </button>
        </div>
      )}

      {aiMirror && state === "error" && <p className="text-sm text-red-700">{t("mirror.error")}</p>}

      {aiMirror && lastAt !== null && state !== "needs_consent" && (
        <p className="text-sm text-gray-500">
          {t("mirror.last", { time: new Intl.DateTimeFormat(lang, { timeStyle: "short" }).format(lastAt) })}
        </p>
      )}

      {!aiMirror && (hasFolder || removed) && (
        <div className="space-y-2 rounded border border-gray-200 p-3 text-sm">
          <p>
            {removed ? t("mirror.removed", { folder: MIRROR_FOLDER }) : t("mirror.stopped", { folder: MIRROR_FOLDER })}
          </p>

          {!removed && (
            <ConfirmButton
              className={button}
              title={t("mirror.remove.title")}
              message={t("mirror.remove.message", { folder: MIRROR_FOLDER })}
              action={t("mirror.remove")}
              onConfirm={() => void remove()}
            >
              {t("mirror.remove")}
            </ConfirmButton>
          )}
        </div>
      )}

      {problem && (
        <p role="alert" className="text-sm break-words text-red-700">
          {problem}
        </p>
      )}

      <RequestSheetSection />
    </div>
  );
}
