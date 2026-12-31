import { useState } from "react";
import {
  DEFAULT_HOTKEYS,
  presetHotkeys,
  sameHotkeys,
  saveDevice,
  SMEMO_HOTKEYS,
  useSettings,
  useT,
  type HotkeyPreset,
} from "./settings";

/** The presets Settings offers; "custom" is a state, not a preset. */
type Preset = Exclude<HotkeyPreset, "custom">;

/**
 * Settings → Shortcut preset: Waraqa's defaults, or an optional SMemo (에스메모) style. Applying one
 * keeps the keys it replaced as a backup, so "Restore previous settings" puts them back in one
 * click. Keys the user set by hand are asked about first, never swapped silently.
 */
export function HotkeyPresetSection() {
  const t = useT();

  const device = useSettings((s) => s.device);

  /** A preset waiting for a yes, because some current keys were set by hand. */
  const [pending, setPending] = useState<Preset | null>(null);

  const customized =
    !sameHotkeys(device.hotkeys, DEFAULT_HOTKEYS) && !sameHotkeys(device.hotkeys, SMEMO_HOTKEYS);

  const button =
    "rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-200 aria-pressed:border-gray-500 aria-pressed:bg-gray-200 aria-pressed:font-medium";

  async function apply(preset: Preset) {
    setPending(null);

    const current = useSettings.getState().device;

    const next = presetHotkeys(preset, current.hotkeys);

    await saveDevice({
      hotkeys: next,
      hotkeyPreset: preset,
      // The keys this preset replaces are kept, so "Restore previous settings" brings them back in one click.
      hotkeyBackup: sameHotkeys(current.hotkeys, next) ? current.hotkeyBackup : { ...current.hotkeys },
    });
  }

  async function restore() {
    const backup = useSettings.getState().device.hotkeyBackup;

    if (!backup) {
      return;
    }

    const preset: HotkeyPreset = sameHotkeys(backup, DEFAULT_HOTKEYS)
      ? "waraqa"
      : sameHotkeys(backup, SMEMO_HOTKEYS)
        ? "smemo"
        : "custom";

    await saveDevice({ hotkeys: backup, hotkeyPreset: preset, hotkeyBackup: null });
  }

  function choose(preset: Preset) {
    if (customized) {
      setPending(preset);

      return;
    }

    void apply(preset);
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t("settings.hotkeyPresets")}</h2>

      <p className="text-sm text-gray-500">{t("settings.hotkeyPresetHint")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={device.hotkeyPreset === "waraqa"}
          className={button}
          onClick={() => choose("waraqa")}
        >
          {t("settings.hotkeyPresetWaraqa")}
        </button>

        <button
          type="button"
          aria-pressed={device.hotkeyPreset === "smemo"}
          className={button}
          onClick={() => choose("smemo")}
        >
          {t("settings.hotkeyPresetSmemo")}
        </button>

        {device.hotkeyBackup && (
          <button type="button" className={button} onClick={() => void restore()}>
            {t("settings.hotkeyPresetRestore")}
          </button>
        )}
      </div>

      <p className="text-sm text-gray-500">
        {t("settings.hotkeyPresetCurrent", { name: t(`hotkeyPreset.${device.hotkeyPreset}`) })}
      </p>

      {pending && (
        <div
          role="alertdialog"
          aria-label={t("settings.hotkeyPresets")}
          className="space-y-2 rounded border border-amber-600/40 bg-amber-500/10 p-3 text-sm"
        >
          <p>{t("settings.hotkeyPresetConfirm", { name: t(`hotkeyPreset.${pending}`) })}</p>

          <div className="flex gap-2">
            <button
              type="button"
              className="rounded bg-accent px-3 py-1 text-on-accent hover:bg-accent/85"
              onClick={() => void apply(pending)}
            >
              {t("settings.hotkeyPresetApply")}
            </button>

            <button type="button" className={button} onClick={() => setPending(null)}>
              {t("confirm.cancel")}
            </button>
          </div>
        </div>
      )}

      <p role="note" className="text-sm text-amber-700">
        {t("settings.hotkeyPresetConflict")}
      </p>
    </section>
  );
}
