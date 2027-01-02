import { useT } from "../settings/settings";

const button = "rounded border border-gray-300 bg-white px-3 py-1 text-sm active:bg-gray-100";

const primary = "rounded bg-accent px-3 py-1 text-sm font-medium text-on-accent hover:bg-accent/85";

/**
 * What the user agrees to before an AI feature turns on (Memoa 2.1.1): the points, then "Agree and
 * turn on" or Cancel. Nothing is saved until the first button is pressed.
 */
export function ConsentPanel(props: { title: string; points: string[]; onAgree: () => void; onCancel: () => void }) {
  const t = useT();

  return (
    <div
      role="group"
      aria-label={props.title}
      className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
    >
      <p className="font-semibold">{props.title}</p>

      <ul className="list-disc space-y-1 ps-5">
        {props.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={props.onAgree}>
          {t("consent.agree")}
        </button>

        <button type="button" className={button} onClick={props.onCancel}>
          {t("consent.cancel")}
        </button>
      </div>
    </div>
  );
}
