import { useEffect, useState } from "react";
import { emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { RENAME } from "../../features/desktop/desktop";
import { colorHex, EXTRA_COLORS, PALETTE_NAMES, readableTextColor } from "../../features/notes/colors";
import { getNote } from "../../features/notes/notes";
import { useSettings, useT } from "../../features/settings/settings";

/**
 * Rename (F2, or right-click on the title bar) on Windows: a small window of its own in the middle
 * of the screen (windows.rs open_rename). It holds the title and the note's color palette, so both
 * change at once. The note window saves them, so Ctrl+Z there still undoes it. Esc closes without
 * saving.
 */
export default function RenameWindow({ id }: { id: string }) {
  const t = useT();

  const dark = useSettings((s) => s.dark);

  const palette = useSettings((s) => s.prefs.palette);

  // null until the note's current title and color have loaded.
  const [title, setTitle] = useState<string | null>(null);

  const [color, setColor] = useState("yellow");

  const close = () => void getCurrentWindow().close();

  useEffect(() => {
    void getNote(id).then((note) => {
      setTitle(note?.title ?? "");

      setColor(note?.color ?? "yellow");
    });
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc belongs to an IME while it is composing.
      if (e.key === "Escape" && !e.isComposing) {
        close();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (title === null) {
    return <div className="h-full bg-white" />;
  }

  const swatch = "size-6 shrink-0 rounded-full border border-black/25 aria-pressed:ring-2 aria-pressed:ring-black/60";

  return (
    <form
      className="flex h-full flex-col bg-white text-start text-gray-900"
      onSubmit={(e) => {
        e.preventDefault();

        void emit(RENAME, { id, title: title.trim(), color }).then(close);
      }}
    >
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <label htmlFor="rename-input" className="block text-sm font-semibold">
          {t("note.renameTitle")}
        </label>

        <input
          id="rename-input"
          autoFocus
          dir="auto"
          maxLength={120}
          value={title}
          placeholder={t("note.untitled")}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm"
        />

        {/* The same palette as the formatting bar (features/notes/colors.ts): presets, stronger colors, any color. */}
        <div className="space-y-1.5 pt-1">
          <span className="block text-sm font-semibold">{t("note.color")}</span>

          <div className="flex flex-wrap gap-1.5">
            {PALETTE_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                title={t(`color.${name}`)}
                aria-label={t(`color.${name}`)}
                aria-pressed={color === name}
                onClick={() => setColor(name)}
                className={swatch}
                style={{ backgroundColor: colorHex(name, dark, palette) }}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {EXTRA_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                title={hex}
                aria-label={hex}
                aria-pressed={color === hex}
                onClick={() => setColor(hex)}
                className={swatch}
                style={{ backgroundColor: hex }}
              />
            ))}

            <label
              title={t("note.customColor")}
              className={`relative overflow-hidden ${swatch}`}
              style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
            >
              <input
                type="color"
                aria-label={t("note.customColor")}
                value={colorHex(color, false, palette)}
                onChange={(e) => setColor(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>

        {/* A quick look at the note's title bar in the chosen color. */}
        <div
          dir="auto"
          className="truncate rounded px-2 py-1 text-xs"
          style={{ backgroundColor: colorHex(color, dark, palette), color: readableTextColor(colorHex(color, dark, palette)) }}
        >
          {title.trim() || t("note.untitled")}
        </div>
      </div>

      <div className="flex justify-end gap-2 bg-gray-50 px-3 py-2">
        <button type="button" className="rounded px-3 py-1 text-sm hover:bg-gray-200" onClick={close}>
          {t("confirm.cancel")}
        </button>

        <button type="submit" className="rounded bg-accent px-3 py-1 text-sm font-medium text-on-accent hover:bg-accent/85">
          {t("note.renameSave")}
        </button>
      </div>
    </form>
  );
}
