import { useState } from "react";
import license from "../../assets/licenses/LICENSE.txt?raw";
import notices from "../../assets/licenses/THIRD_PARTY_NOTICES.txt?raw";
import { useT } from "./settings";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

/**
 * Settings → "Open-source licenses" (Memoa 2.1.1): the MIT license (LICENSE) and the bundled fonts'
 * licenses (THIRD_PARTY_NOTICES.txt), on Windows and Android alike. The texts are copies of the files
 * at the repository root, bundled with the app; licenses.test.ts checks they stay the same.
 */
export function LicensesSection() {
  const t = useT();

  const [shown, setShown] = useState<"license" | "notices" | null>(null);

  const toggle = (which: "license" | "notices") => setShown((s) => (s === which ? null : which));

  return (
    <section>
      <h2>{t("licenses.title")}</h2>

      <p className="text-sm text-gray-500">{t("licenses.explain")}</p>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} aria-expanded={shown === "license"} onClick={() => toggle("license")}>
          {t("licenses.license")}
        </button>

        <button type="button" className={button} aria-expanded={shown === "notices"} onClick={() => toggle("notices")}>
          {t("licenses.notices")}
        </button>
      </div>

      {shown && (
        <pre
          dir="ltr"
          className="max-h-80 overflow-auto rounded border border-gray-200 bg-gray-50 p-3 text-start text-xs whitespace-pre-wrap text-gray-800"
        >
          {shown === "license" ? license : notices}
        </pre>
      )}
    </section>
  );
}
