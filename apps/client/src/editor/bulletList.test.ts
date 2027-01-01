import { Editor, getExtensionField, getSchemaTypeByName, type InputRule } from "@tiptap/react";
import { afterEach, describe, expect, it } from "vitest";
import { noteExtensions } from "./extensions";

let editor: Editor | null = null;

afterEach(() => {
  editor?.destroy();

  editor = null;
});

/** A note holding `doc`, the cursor at the end of its first paragraph. */
function noteWith(content: object[]) {
  editor = new Editor({
    element: null,
    extensions: noteExtensions(() => ""),
    content: { type: "doc", content },
  });

  let end = 0;

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "paragraph" && !end) {
      end = pos + 1 + node.content.size;
    }
  });

  editor.commands.setTextSelection(end);

  return editor;
}

/**
 * Every typing shortcut (input rule) of the note's extensions, by extension. The tests run without a DOM, so the
 * rules are read where the editor gets them (ExtensionManager) instead of through a mounted view.
 */
function inputRules(e: Editor) {
  return e.extensionManager.extensions.flatMap((extension) => {
    const rules = getExtensionField<(() => InputRule[]) | undefined>(extension, "addInputRules", {
      name: extension.name,
      options: extension.options,
      storage: extension.storage,
      editor: e,
      type: getSchemaTypeByName(extension.name, e.schema),
    });

    return (rules?.() ?? []).map((rule) => ({ name: extension.name, rule }));
  });
}

/** The rules that fire when `text` is typed at the start of an empty paragraph. */
const firing = (e: Editor, text: string) =>
  inputRules(e)
    .filter(({ rule }) => rule.find instanceof RegExp && new RegExp(rule.find.source, rule.find.flags).test(text))
    .map(({ name }) => name);

/** Block types and text of the note, without attributes. */
const shape = (e: Editor) => {
  const out: string[] = [];

  e.state.doc.descendants((node) => {
    out.push(node.isText ? JSON.stringify(node.text) : node.type.name);
  });

  return out;
};

const paragraph = (text: string) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });

const bullets = (...texts: string[]) => ({
  type: "bulletList",
  content: texts.map((text) => ({ type: "listItem", content: [paragraph(text)] })),
});

describe("bulleted lists (Memoa 2.0.3)", () => {
  it.each(["- ", "* ", "+ ", "  - "])("no typing shortcut turns '%s' at the start of a line into a list", (text) => {
    const e = noteWith([paragraph("")]);

    expect(firing(e, text)).toEqual([]);
  });

  it("has no typing shortcut on bulleted lists at all", () => {
    const e = noteWith([paragraph("")]);

    expect(inputRules(e).filter(({ name }) => name === "bulletList")).toEqual([]);
  });

  it("still turns '1. ' into a numbered list and '[ ] ' into a checklist", () => {
    const e = noteWith([paragraph("")]);

    expect(firing(e, "1. ")).toContain("orderedList");

    expect(firing(e, "[ ] ")).toContain("taskItem");
  });

  it("makes a bulleted list from the toolbar button's command and removes it again", () => {
    const e = noteWith([paragraph("milk")]);

    expect(e.commands.toggleBulletList()).toBe(true);

    expect(shape(e)).toEqual(["bulletList", "listItem", "paragraph", '"milk"']);

    expect(e.isActive("bulletList")).toBe(true);

    expect(e.commands.toggleBulletList()).toBe(true);

    expect(shape(e)).toEqual(["paragraph", '"milk"']);
  });

  it("keeps the Ctrl+Shift+8 key for bulleted lists", () => {
    const e = noteWith([paragraph("")]);

    const list = e.extensionManager.extensions.find((x) => x.name === "bulletList");

    const keys = list
      ? getExtensionField<(() => Record<string, unknown>) | undefined>(list, "addKeyboardShortcuts", {
          name: list.name,
          options: list.options,
          storage: list.storage,
          editor: e,
        })
      : undefined;

    expect(Object.keys(keys?.() ?? {})).toContain("Mod-Shift-8");
  });

  it("keeps bulleted lists already saved in a note, and the text typed into them", () => {
    const e = noteWith([bullets("حليب", "eggs")]);

    expect(shape(e)).toEqual(["bulletList", "listItem", "paragraph", '"حليب"', "listItem", "paragraph", '"eggs"']);

    // Text typed into an item stays in it, and the other list commands still work on the same node.
    e.commands.insertContent({ type: "text", text: " - x" });

    expect(e.state.doc.firstChild?.firstChild?.textContent).toBe("حليب - x");

    expect(e.commands.toggleOrderedList()).toBe(true);

    expect(e.state.doc.firstChild?.type.name).toBe("orderedList");
  });

  it("reads and writes saved list JSON unchanged (sync and backups)", () => {
    const saved = bullets("a", "b");

    const e = noteWith([saved]);

    const list = e.state.doc.firstChild;

    expect(list?.type.name).toBe("bulletList");

    expect(list?.toJSON()).toMatchObject(saved);

    expect(e.schema.nodeFromJSON(e.getJSON()).eq(e.state.doc)).toBe(true);
  });
});
