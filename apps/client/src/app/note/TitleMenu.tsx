import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { colorHex, EXTRA_COLORS, PALETTE_NAMES, readableTextColor } from "../../features/notes/colors";
import type { Note } from "../../features/notes/notes";
import { changeNote } from "../../features/notes/undo";
import { useSettings, useT } from "../../features/settings/settings";
import { Icon } from "../../lib/Icon";

type Props = {
  note: Note;
  /** Where the box starts, in px from the note's top: right under its title bar. */
  top: number;
  /** Closes the box; the title is saved only by Enter. */
  onClose: () => void;
  /** Hovering a swatch shows that color on the note (null: back to its own). */
  onPreview: (color: string | null) => void;
  /** Opens the whole note menu (the native one), for everything that isn't title or color. */
  onMore: () => void;
};

/**
 * Right-click on a note's title bar (Memoa 2.0): a box right under the title bar with the title
 * itself to edit and the note's colors, in place of the separate Title and color window. Enter saves
 * the title, Esc or a click elsewhere closes without saving it; both wait while an IME (Korean,
 * Japanese) is composing. A swatch changes the color at once, so it can be undone with Ctrl+Z.
 * It replaces the color button of the formatting bar on Windows.
 */
export function TitleMenu({ note, top, onClose, onPreview, onMore }: Props) {
  const t = useT();

  const dark = useSettings((s) => s.dark);

  const palette = useSettings((s) => s.prefs.palette);

  const [title, setTitle] = useState(note.title);

  const box = useRef<HTMLDivElement>(null);

  // A click anywhere else in the note, or leaving the window, closes the box without saving.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const onBlur = () => onClose();

    window.addEventListener("pointerdown", onDown, true);

    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("pointerdown", onDown, true);

      window.removeEventListener("blur", onBlur);

      onPreview(null);
    };
  }, [onClose, onPreview]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter and Esc belong to the IME while it is composing (Korean: Enter ends the syllable).
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();

      const next = title.trim();

      if (next !== note.title) {
        void changeNote(note, { title: next });
      }

      onClose();
    } else if (e.key === "Escape") {
      e.preventDefault();

      e.stopPropagation();

      onClose();
    }
  };

  const setColor = (color: string) => void changeNote(note, { color });

  const swatch =
    "relative flex size-5 shrink-0 items-center justify-center rounded-full border border-black/25 aria-pressed:ring-2 aria-pressed:ring-black/70 aria-pressed:ring-offset-1";

  const mark = (hex: string) => (
    <span style={{ color: readableTextColor(hex) }}>
      <Icon name="check" className="size-3" />
    </span>
  );

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={t("note.renameColor")}
      className="absolute inset-x-1 z-20 max-h-[calc(100%-2rem)] space-y-1.5 overflow-y-auto rounded-md border border-black/15 bg-white p-2 text-xs text-gray-900 shadow-lg"
      style={{ top }}
    >
      <input
        autoFocus
        dir="auto"
        maxLength={120}
        value={title}
        placeholder={t("note.untitled")}
        aria-label={t("titleMenu.title")}
        onChange={(e) => setTitle(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={onKeyDown}
        className="w-full rounded border border-gray-300 bg-white px-1.5 py-1 text-xs"
      />

      <p className="text-[10px] leading-tight text-gray-500">{t("titleMenu.hint")}</p>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("note.color")}>
        {PALETTE_NAMES.map((name) => {
          const hex = colorHex(name, dark, palette);

          return (
            <button
              key={name}
              type="button"
              title={t(`color.${name}`)}
              aria-label={t(`color.${name}`)}
              aria-pressed={note.color === name}
              onClick={() => setColor(name)}
              onMouseEnter={() => onPreview(name)}
              onMouseLeave={() => onPreview(null)}
              className={swatch}
              style={{ backgroundColor: hex }}
            >
              {note.color === name && mark(hex)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {EXTRA_COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            aria-label={hex}
            aria-pressed={note.color === hex}
            onClick={() => setColor(hex)}
            onMouseEnter={() => onPreview(hex)}
            onMouseLeave={() => onPreview(null)}
            className={swatch}
            style={{ backgroundColor: hex }}
          >
            {note.color === hex && mark(hex)}
          </button>
        ))}

        <label
          title={t("note.customColor")}
          className={`overflow-hidden ${swatch}`}
          style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
        >
          <input
            type="color"
            aria-label={t("note.customColor")}
            value={colorHex(note.color, false, palette)}
            onChange={(e) => setColor(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>

      {/* The text color moved here with the note color from the formatting bar. */}
      <div className="flex items-center gap-1.5">
        <span className="text-gray-600">{t("note.textColor")}</span>

        <button
          type="button"
          aria-pressed={note.text_color === null}
          onClick={() => void changeNote(note, { text_color: null })}
          className="rounded px-1 py-0.5 hover:bg-gray-100 aria-pressed:bg-gray-200"
        >
          {t("note.auto")}
        </button>

        <input
          type="color"
          aria-label={t("note.textColor")}
          value={note.text_color ?? readableTextColor(dark ? "#2c2c2e" : "#ffffff")}
          onChange={(e) => void changeNote(note, { text_color: e.target.value })}
          className="h-5 w-7 cursor-pointer"
        />
      </div>

      <button
        type="button"
        onClick={onMore}
        className="flex w-full items-center gap-1 rounded px-1 py-0.5 text-start hover:bg-gray-100"
      >
        <Icon name="more" className="size-3" />

        {t("titleMenu.more")}
      </button>
    </div>
  );
}
