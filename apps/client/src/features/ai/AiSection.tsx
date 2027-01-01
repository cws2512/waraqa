import { useEffect, useState } from "react";
import { ConfirmButton } from "../../lib/ConfirmButton";
import { saveDevice, useSettings, useT } from "../settings/settings";
import { copyToken, currentEndpoint, newToken, type Endpoint } from "./bridge";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

/**
 * Settings → AI assistant (Windows): the 127.0.0.1 endpoint an assistant on this PC can use to read
 * and edit notes (docs/ai-interface.md). Off by default; when on, shows the address and the token
 * to copy into the assistant.
 */
export function AiSection() {
  const t = useT();

  const ai = useSettings((s) => s.device.aiInterface);

  const [endpoint, setEndpoint] = useState<Endpoint | null>(null);

  const [copied, setCopied] = useState<"url" | "token" | null>(null);

  const [failed, setFailed] = useState(false);

  // The manager starts and stops the endpoint (app/manager/controller.ts); this only shows where it is.
  useEffect(() => {
    let live = true;

    const read = () =>
      void currentEndpoint()
        .then((e) => live && (setEndpoint(e), setFailed(ai.enabled && e === null)))
        .catch(() => live && setFailed(ai.enabled));

    read();

    // Starting takes a moment after the box is ticked.
    const timer = setTimeout(read, 800);

    return () => {
      live = false;

      clearTimeout(timer);
    };
  }, [ai.enabled, ai.port]);

  async function copy(what: "url" | "token") {
    const text = what === "url" ? (endpoint?.url ?? "") : await copyToken();

    await navigator.clipboard.writeText(text);

    setCopied(what);

    setTimeout(() => setCopied(null), 2_000);
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t("ai.title")}</h2>

      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={ai.enabled}
          onChange={(e) => void saveDevice({ aiInterface: { ...ai, enabled: e.target.checked } })}
        />

        <span>
          {t("ai.enable")}

          <span className="block text-sm text-gray-500">{t("ai.explain")}</span>
        </span>
      </label>

      {ai.enabled && endpoint && (
        <div className="space-y-2 rounded border border-gray-200 p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-gray-500">{t("ai.address")}</span>

            <code dir="ltr" className="rounded bg-gray-100 px-1.5 py-0.5">
              {endpoint.url}
            </code>

            <button type="button" className={button} onClick={() => void copy("url")}>
              {copied === "url" ? t("ai.copied") : t("ai.copy")}
            </button>
          </p>

          <p className="flex flex-wrap items-center gap-2">
            <span className="text-gray-500">{t("ai.token")}</span>

            <code dir="ltr" className="rounded bg-gray-100 px-1.5 py-0.5">
              ••••••••••••
            </code>

            <button type="button" className={button} onClick={() => void copy("token")}>
              {copied === "token" ? t("ai.copied") : t("ai.copyToken")}
            </button>

            <ConfirmButton
              className={button}
              title={t("ai.newToken.title")}
              message={t("ai.newToken.message")}
              action={t("ai.newToken")}
              onConfirm={() => void newToken()}
            >
              {t("ai.newToken")}
            </ConfirmButton>
          </p>

          <p className="text-gray-500">{t("ai.rules")}</p>
        </div>
      )}

      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {t("ai.failed")}
        </p>
      )}
    </section>
  );
}
