import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "../../lib/Icon";
import { normalizeShortcut, shortcutFromEvent } from "../../editor/symbolShortcuts";
import { DEFAULT_SYMBOL_SHORTCUTS, savePrefs, useSettings, useT } from "./settings";

type Shortcut = { key: string; text: string };

/** A shortcut needs a modifier, so a plain key stays free for typing in the note. */
const HAS_MODIFIER = /^(Ctrl|Alt|Shift|Meta)\+/;

/** Captures a key combination in a read-only box; Tab still moves focus to the next field. */
function capture(e: KeyboardEvent<HTMLInputElement>, onKey: (combo: string) => void) {
  if (e.key === "Tab") {
    return;
  }

  e.preventDefault();

  e.stopPropagation();

  const combo = shortcutFromEvent(e);

  if (combo && HAS_MODIFIER.test(combo)) {
    onKey(combo);
  }
}

function ShortcutRow({
  shortcut,
  onKey,
  onText,
  onRemove,
}: {
  shortcut: Shortcut;
  onKey: (combo: string) => void;
  onText: (text: string) => void;
  onRemove: () => void;
}) {
  const t = useT();

  // Typed locally and saved when the field is left, so each letter doesn't write (and sync) the list.
  // The row is keyed by its saved symbol, so a reset or a synced change puts the new text in the box.
  const [text, setText] = useState(shortcut.text);

  const field = "rounded border border-gray-300 bg-white px-2 py-1";

  return (
    <li className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        dir="ltr"
        value={shortcut.key}
        title={t("settings.symbolShortcutsKey")}
        aria-label={t("settings.symbolShortcutsKey")}
        onKeyDown={(e) => capture(e, onKey)}
        className={`${field} w-36 cursor-pointer text-center font-mono`}
      />

      <input
        dir="auto"
        value={text}
        title={t("settings.symbolShortcutsText")}
        aria-label={t("settings.symbolShortcutsText")}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text !== shortcut.text) {
            onText(text);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          }
        }}
        className={`${field} w-20 text-center`}
      />

      <button
        type="button"
        title={t("settings.symbolShortcutsRemove", { key: shortcut.key })}
        aria-label={t("settings.symbolShortcutsRemove", { key: shortcut.key })}
        onClick={onRemove}
        className="rounded p-1.5 hover:bg-gray-200"
      >
        <Icon name="close" className="size-3" />
      </button>
    </li>
  );
}

/** Settings: key combos that insert a symbol while typing in a note (editor/symbolShortcuts.ts). */
export function SymbolShortcutsSection() {
  const t = useT();

  const shortcuts = useSettings((s) => s.prefs.symbolShortcuts);

  const [newKey, setNewKey] = useState("");

  const [newText, setNewText] = useState("");

  const save = (list: Shortcut[]) => void savePrefs({ symbolShortcuts: list });

  const field = "rounded border border-gray-300 bg-white px-2 py-1";

  function add(e: FormEvent) {
    e.preventDefault();

    const key = normalizeShortcut(newKey);

    if (!key || !newText) {
      return;
    }

    // A key combo has one symbol, so a new shortcut takes the old one's place.
    save([...shortcuts.filter((s) => normalizeShortcut(s.key) !== key), { key, text: newText }]);

    setNewKey("");

    setNewText("");
  }

  function changeKey(index: number, combo: string) {
    const key = normalizeShortcut(combo);

    if (!key) {
      return;
    }

    save(
      shortcuts
        .map((s, i) => (i === index ? { ...s, key } : s))
        .filter((s, i) => i === index || normalizeShortcut(s.key) !== key),
    );
  }

  function changeText(index: number, text: string) {
    save(shortcuts.map((s, i) => (i === index ? { ...s, text } : s)));
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t("settings.symbolShortcuts")}</h2>

      <p className="text-sm text-gray-500">{t("settings.symbolShortcutsHint")}</p>

      <ul className="space-y-2">
        {shortcuts.map((shortcut, index) => (
          <ShortcutRow
            key={`${index}-${shortcut.text}`}
            shortcut={shortcut}
            onKey={(combo) => changeKey(index, combo)}
            onText={(text) => changeText(index, text)}
            onRemove={() => save(shortcuts.filter((_, i) => i !== index))}
          />
        ))}
      </ul>

      <form onSubmit={add} className="flex flex-wrap items-center gap-2">
        <input
          readOnly
          dir="ltr"
          value={newKey}
          placeholder={t("settings.symbolShortcutsPress")}
          title={t("settings.symbolShortcutsNew")}
          aria-label={t("settings.symbolShortcutsNew")}
          onKeyDown={(e) => capture(e, setNewKey)}
          className={`${field} w-36 cursor-pointer text-center font-mono placeholder:font-sans`}
        />

        <input
          dir="auto"
          value={newText}
          placeholder={t("settings.symbolShortcutsText")}
          title={t("settings.symbolShortcutsText")}
          aria-label={t("settings.symbolShortcutsText")}
          onChange={(e) => setNewText(e.target.value)}
          className={`${field} w-20 text-center`}
        />

        <button
          type="submit"
          disabled={!normalizeShortcut(newKey) || !newText}
          className="rounded border border-gray-300 px-3 py-1 hover:bg-gray-200 disabled:opacity-50"
        >
          {t("settings.symbolShortcutsAdd")}
        </button>

        <button
          type="button"
          onClick={() => save(DEFAULT_SYMBOL_SHORTCUTS.map((s) => ({ ...s })))}
          className="ms-auto rounded border border-gray-300 px-3 py-1 hover:bg-gray-200"
        >
          {t("settings.symbolShortcutsReset")}
        </button>
      </form>
    </section>
  );
}
