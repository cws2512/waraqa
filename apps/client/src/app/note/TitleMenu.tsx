import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { colorHex, EXTRA_COLORS, PALETTE_NAMES, readableTextColor } from "../../features/notes/colors";
import type { Note } from "../../features/notes/notes";
import { changeNote } from "../../features/notes/undo";
import { useSettings, useT } from "../../features/settings/settings";
import type { MenuItem } from "../../lib/ContextMenu";
import { Icon, type IconName } from "../../lib/Icon";

/** A note command, or a group of them (Font, Export…); `checked` marks the current choice. */
export type BoxEntry =
  (MenuItem & { checked?: boolean }) | { label: string; icon: IconName; items: (MenuItem & { checked?: boolean })[] };

type Props = {
  note: Note;
  /** Where the box starts, in px from the note's top: right under its title bar. */
  top: number;
  /** Closes the box; the title is saved only by Enter. */
  onClose: () => void;
  /** Hovering a swatch shows that color on the note (null: back to its own). */
  onPreview: (color: string | null) => void;
  /** The note's other commands, in groups, listed right in the box (Memoa 2.0.1). */
  commands: BoxEntry[][];
};

/**
 * Right-click on a note's title bar (Memoa 2.0): a box right under the title bar with the title
 * itself to edit and the note's colors, in place of the separate Title and color window. Enter saves
 * the title, Esc or a click elsewhere closes without saving it; both wait while an IME (Korean,
 * Japanese) is composing. A swatch changes the color at once, so it can be undone with Ctrl+Z.
 * It replaces the color button of the formatting bar on Windows. Under the colors, every other note
 * command is listed in the box itself (Memoa 2.0.1), one click each; a group such as Font or Export
 * opens in place. The box scrolls when the note is too short to show it all.
 */
export function TitleMenu({ note, top, onClose, onPreview, commands }: Props) {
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

  /** Runs a command after the box has closed, so a command that opens something (find, options) gets the note. */
  const run = (item: MenuItem) => {
    onClose();

    item.onSelect();
  };

  const row =
    "flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-start hover:bg-gray-100 focus-visible:bg-gray-100 focus-visible:outline-none";

  const commandRow = (item: MenuItem & { checked?: boolean }) => (
    <button
      key={item.label}
      type="button"
      role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={item.checked}
      onClick={() => run(item)}
      className={`${row} ${item.danger ? "text-red-700" : ""}`}
    >
      {item.checked === undefined ? (
        <Icon name={item.icon} className="size-3" />
      ) : (
        <span className="flex size-3 items-center justify-center">
          {item.checked && <Icon name="check" className="size-3" />}
        </span>
      )}

      <span className="flex-1 truncate">{item.label}</span>

      {item.shortcut && <span className="shrink-0 text-[10px] text-gray-400 tabular-nums">{item.shortcut}</span>}
    </button>
  );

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
      onKeyDown={(e) => {
        // Esc on a command closes the box too (the title field handles its own keys first).
        if (e.key === "Escape" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
          e.preventDefault();

          e.stopPropagation();

          onClose();
        }
      }}
      className="absolute inset-x-1 z-20 max-h-[calc(100%-1.75rem)] space-y-1.5 overflow-y-auto overscroll-contain rounded-md border border-black/15 bg-white p-2 text-xs text-gray-900 shadow-lg"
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

      {/* Every other note command, right here (Memoa 2.0.1). */}
      <div role="menu" aria-label={t("titleMenu.commands")} className="border-t border-gray-200 pt-1">
        {commands.map((group, i) => (
          <div key={i} className={i > 0 ? "mt-1 border-t border-gray-100 pt-1" : ""}>
            {group.map((entry) =>
              "items" in entry ? (
                <details key={entry.label} className="group/sub">
                  <summary className={`${row} cursor-default list-none`}>
                    <Icon name={entry.icon} className="size-3" />

                    <span className="flex-1 truncate">{entry.label}</span>

                    <Icon name="down" className="size-3 opacity-50 group-open/sub:rotate-180" />
                  </summary>

                  <div className="ms-3">{entry.items.map(commandRow)}</div>
                </details>
              ) : (
                commandRow(entry)
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
