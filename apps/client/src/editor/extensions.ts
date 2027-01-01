import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import Highlight from "@tiptap/extension-highlight";
import { BulletList, TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import { Extension } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";
import { BlockStyleAttrs } from "./blockStyle";
import { CopyCode } from "./copyCode";
import { ExternalLink } from "./externalLink";
import { FindHighlight } from "./find";
import { GridTable } from "./gridTable";
import { NoteImage } from "./image";
import { ListDirection } from "./listDirection";
import { NestedChecks } from "./nestedChecks";
import { NoteLink, noteIdOf, type NoteLinkHandlers } from "./noteLink";
import { MultiCursor } from "./multiCursor";
import { IgnoredWords } from "./spelling";
import { SymbolShortcuts } from "./symbolShortcuts";
import { TableKeys } from "./tableKeys";
import { VscodeKeys } from "./vscodeKeys";
import { WrapSelection } from "./wrapSelection";
import type { Key } from "../i18n";

/** Editor setup shared by every note. Paragraph direction comes from the editor's `textDirection: "auto"`. */
export function noteExtensions(
  placeholder: () => string,
  links?: NoteLinkHandlers,
  text?: (key: Key) => string,
  wrapPairs?: () => string[],
  symbolShortcuts?: () => { key: string; text: string }[],
) {
  return [
    // shortcut: links aren't opened on click (the webview would navigate away); opening them in the browser needs the opener plugin.
    StarterKit.configure({
      link: {
        openOnClick: false,
        isAllowedUri: (url, { defaultValidate }) => defaultValidate(url) || noteIdOf(url) !== null,
      },
      codeBlock: false,
      // Added below without its typing shortcut.
      bulletList: false,
    }),
    PlainDashBulletList,
    NoteLink.configure(links),
    // Web links open in the system browser (http/https only) instead of navigating the note's webview.
    ExternalLink.configure(text && { text }),
    // ```js + Enter (or just ```) makes a code block; with no language the code is auto-detected.
    CodeBlockLowlight.configure({ lowlight: createLowlight(common) }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    Placeholder.configure({ placeholder }),
    TableKit.configure({ table: { resizable: true } }),
    GridTable,
    NoteImage,
    CopyCode.configure(text && { text }),
    TabIndent,
    VscodeKeys,
    TableKeys,
    MultiCursor,
    WrapSelection.configure(wrapPairs && { pairs: wrapPairs }),
    SymbolShortcuts.configure(symbolShortcuts && { shortcuts: symbolShortcuts }),
    FindHighlight,
    IgnoredWords,
    ListDirection,
    NestedChecks,
    BlockStyleAttrs,
  ];
}

/**
 * Bulleted lists without the Markdown shortcut (Memoa 2.0.3): `- `, `* ` or `+ ` at the start of a line stays
 * plain text. The toolbar button (`toggleBulletList`), Ctrl+Shift+8 and lists already in notes work as before;
 * the node keeps its name, so saved notes, sync and the other list extensions don't change.
 */
export const PlainDashBulletList = BulletList.extend({
  addInputRules() {
    return [];
  },
});

/**
 * Tab inserts a tab character instead of leaving the editor; Shift+Tab removes one. Lowest priority,
 * so lists (indent / outdent the item) and tables (next / previous cell) handle them first.
 */
const TabIndent = Extension.create({
  name: "tabIndent",
  // Not 0: TipTap reads that as unset (100), which put this before tables and lists.
  priority: 1,
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.insertContent({ type: "text", text: "\t" }),
      "Shift-Tab": () =>
        this.editor.commands.command(({ state, tr, dispatch }) => {
          const { $from, empty } = state.selection;

          // The tab just before the cursor, else the one at the start of the line.
          const before = empty && $from.parentOffset > 0 ? $from.pos - 1 : null;

          const at =
            before !== null && state.doc.textBetween(before, $from.pos) === "\t"
              ? before
              : $from.parent.textContent.startsWith("\t")
                ? $from.start()
                : null;

          if (at !== null && dispatch) {
            tr.delete(at, at + 1);
          }

          // Handled either way, so focus stays in the note.
          return true;
        }),
    };
  },
});
