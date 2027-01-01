import { getSchema, getText, getTextSerializersFromSchema } from "@tiptap/react";
import { describe, expect, it, vi } from "vitest";
import { textToDoc } from "../../editor/content";
import { noteExtensions } from "../../editor/extensions";
import { appendText, fromImage } from "./notes";

vi.mock("../../db", () => ({}));

const schema = getSchema(noteExtensions(() => ""));

const src = "data:image/webp;base64,AAAA";

describe("fromImage", () => {
  it.each(["milk\nخبز", ""])("puts the picture first and the text %j below it", (text) => {
    const { content, content_text } = fromImage(src, text);

    const body = JSON.parse(content) as { content: object[] };

    expect(body.content).toEqual([{ type: "image", attrs: { src, alt: "" } }, ...textToDoc(text).content]);

    const node = schema.nodeFromJSON(body);

    node.check();

    // The same plain text the editor saves, or opening the note would look like an edit.
    expect(content_text).toBe(
      getText(node, { blockSeparator: "\n", textSerializers: getTextSerializersFromSchema(schema) }),
    );
  });
});

describe("appendText (an AI's append, Memoa 2.1)", () => {
  it("adds paragraphs below the body and keeps what was there, pictures and formatting included", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "image", attrs: { src: "data:image/png;base64,AA", alt: "" } },
        { type: "paragraph", content: [{ type: "text", text: "bold", marks: [{ type: "bold" }] }] },
      ],
    };

    const out = appendText(JSON.stringify(doc), "🖼\nbold\n", "line 1\r\nline 2");

    expect(out).not.toBeNull();

    const after = JSON.parse(out?.content ?? "{}") as { content: unknown[] };

    expect(after.content.slice(0, 2)).toEqual(doc.content);

    expect(after.content.slice(2)).toEqual(textToDoc("line 1\nline 2").content);

    expect(out?.content_text).toBe("🖼\nbold\nline 1\nline 2");
  });

  it("changes nothing when the body isn't a document it can add to", () => {
    expect(appendText("not json", "x", "y")).toBeNull();

    expect(appendText('{"type":"paragraph"}', "x", "y")).toBeNull();

    expect(appendText('{"type":"doc"}', "x", "y")).toBeNull();
  });
});
