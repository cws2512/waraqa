import { Plugin } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";

/** Modifier names in the order a shortcut is stored and shown. */
const MODIFIERS = ["Ctrl", "Alt", "Shift", "Meta"] as const;

type Modifier = (typeof MODIFIERS)[number];

const MODIFIER_ALIASES: Record<string, Modifier> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  meta: "Meta",
  super: "Meta",
  cmd: "Meta",
  win: "Meta",
};

const KEY_ALIASES: Record<string, string> = {
  enter: "Enter",
  return: "Enter",
  esc: "Escape",
  escape: "Escape",
  space: " ",
  spacebar: " ",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Delete",
  insert: "Insert",
  arrowleft: "ArrowLeft",
  left: "ArrowLeft",
  arrowright: "ArrowRight",
  right: "ArrowRight",
  arrowup: "ArrowUp",
  up: "ArrowUp",
  arrowdown: "ArrowDown",
  down: "ArrowDown",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  period: ".",
  comma: ",",
  slash: "/",
  backslash: "\\",
  semicolon: ";",
  quote: "'",
  minus: "-",
  equal: "=",
  backquote: "`",
};

/** Keys named by `KeyboardEvent.code` (the physical key, so an input method or layout can't change them). */
const CODE_KEYS: Record<string, string> = {
  Enter: "Enter",
  NumpadEnter: "Enter",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  Period: ".",
  Comma: ",",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  Space: " ",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Escape: "Escape",
};

const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "ShiftLeft",
  "ShiftRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
]);

/** A key as stored in a shortcut: a single character (letters in upper case) or a named key. */
export function normalizeKey(key: string): string {
  if (key.length === 1) {
    return key.toUpperCase();
  }

  if (/^f\d{1,2}$/i.test(key)) {
    return key.toUpperCase();
  }

  return KEY_ALIASES[key.toLowerCase()] ?? key;
}

/**
 * A shortcut in its one written form, e.g. "Ctrl+Shift+Enter": modifiers in a fixed order and a
 * single-character key in upper case. Empty when there is no key. A "+" key keeps its form
 * ("Ctrl++").
 */
export function normalizeShortcut(combo: string): string {
  let rest = combo.trim();

  if (!rest) {
    return "";
  }

  const mods = new Set<Modifier>();

  for (;;) {
    const match = /^([A-Za-z]+)\+(.+)$/.exec(rest);

    const mod = match && MODIFIER_ALIASES[match[1].toLowerCase()];

    if (!match || !mod) {
      break;
    }

    mods.add(mod);

    rest = match[2];
  }

  return [...MODIFIERS.filter((m) => mods.has(m)), normalizeKey(rest)].join("+");
}

/** The key of an event: its physical key where it has a name of its own, else `key`. */
function keyFromEvent(e: Pick<KeyboardEvent, "key" | "code">): string {
  const code = e.code ?? "";

  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(3);
  }

  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(5);
  }

  if (/^Numpad[0-9]$/.test(code)) {
    return code.slice(6);
  }

  if (CODE_KEYS[code]) {
    return CODE_KEYS[code];
  }

  if (/^F\d{1,2}$/.test(code)) {
    return code;
  }

  return normalizeKey(e.key);
}

/** The key combination a keyboard event makes, in the same written form; null while only modifiers are held. */
export function shortcutFromEvent(
  e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">,
): string | null {
  const onlyModifier =
    ["Control", "Alt", "Shift", "Meta", "OS", "AltGraph", "Unidentified"].includes(e.key) ||
    MODIFIER_CODES.has(e.code);

  if (onlyModifier) {
    return null;
  }

  const parts = [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.metaKey && "Meta",
    keyFromEvent(e),
  ];

  return parts.filter(Boolean).join("+");
}

/** The shortcut in `shortcuts` that `combo` matches, if any. */
export function findSymbolShortcut<T extends { key: string; text: string }>(shortcuts: T[], combo: string) {
  const wanted = normalizeShortcut(combo);

  return wanted ? shortcuts.find((s) => s.text !== "" && normalizeShortcut(s.key) === wanted) : undefined;
}

/**
 * Keyboard shortcuts that insert a symbol (Settings → Symbol shortcuts). The list is read on every
 * key, so a change in Settings applies to notes that are already open.
 */
export const SymbolShortcuts = Extension.create<{ shortcuts: () => { key: string; text: string }[] }>({
  name: "symbolShortcuts",
  // Above VscodeKeys (1000), so a shortcut like Ctrl+Enter inserts its symbol instead of a new line.
  priority: 1100,

  addOptions() {
    return { shortcuts: () => [] };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleKeyDown: (view, event) => {
            if (!view.editable || event.isComposing) {
              return false;
            }

            const combo = shortcutFromEvent(event);

            if (!combo) {
              return false;
            }

            const entry = findSymbolShortcut(this.options.shortcuts(), combo);

            if (!entry) {
              return false;
            }

            event.preventDefault();

            view.dispatch(view.state.tr.insertText(entry.text).scrollIntoView());

            return true;
          },
        },
      }),
    ];
  },
});
