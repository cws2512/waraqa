import { describe, expect, it, vi } from "vitest";
import { parseContent } from "../../editor/content";
import type { Template } from "../settings/settings";
import { SEED_TEMPLATES, seedPlan } from "./seedTemplates";

// Only the pure seedPlan is tested here: the settings store (and the database plugin behind it) stays out.
vi.mock("../settings/settings", () => ({
  savePrefs: vi.fn(),
  useSettings: { getState: () => ({ prefs: { templates: [], seededTemplates: [] } }) },
}));

const own: Template = {
  id: "mine",
  name: "내 템플릿",
  content: "{}",
  contentText: "",
  color: "yellow",
  fontFamily: "Segoe UI",
  fontSize: 14,
};

describe("built-in Korean work templates", () => {
  it("offers the three blank work forms with fixed IDs", () => {
    expect(SEED_TEMPLATES.map((t) => t.name)).toEqual(["업무지시", "회의메모", "보고 초안"]);

    expect(new Set(SEED_TEMPLATES.map((t) => t.id)).size).toBe(3);

    expect(SEED_TEMPLATES.map((t) => t.contentText)).toEqual([
      "요청:\n담당:\n기한:\n확인:",
      "안건:\n결론:\n후속:",
      "□ 핵심\nㅇ 진행\n- 근거\n※ 참고",
    ]);
  });

  it("stores each body as a document the editor can open", () => {
    for (const seed of SEED_TEMPLATES) {
      const doc = parseContent(seed.content) as { type: string; content: { type: string; content?: { text: string }[] }[] };

      expect(doc.type).toBe("doc");

      const lines = doc.content.map((p) => p.content?.[0]?.text ?? "");

      expect(lines.join("\n")).toBe(seed.contentText);

      expect(seed.fontSize).toBeGreaterThan(0);
    }
  });

  it("adds all three once, on an install with no templates", () => {
    const plan = seedPlan([], []);

    expect(plan.add.map((t) => t.id)).toEqual(SEED_TEMPLATES.map((t) => t.id));

    expect(plan.seeded).toEqual(SEED_TEMPLATES.map((t) => t.id));

    // Running again (restart): nothing to add or record.
    const again = seedPlan([...plan.add], plan.seeded);

    expect(again.add).toEqual([]);

    expect(again.seeded).toEqual(plan.seeded);
  });

  it("does not duplicate a seed another device already synced", () => {
    const synced = [own, SEED_TEMPLATES[0]];

    const plan = seedPlan(synced, []);

    expect(plan.add.map((t) => t.id)).toEqual([SEED_TEMPLATES[1].id, SEED_TEMPLATES[2].id]);

    expect(plan.seeded).toEqual(SEED_TEMPLATES.map((t) => t.id));
  });

  it("keeps a seed the user deleted deleted, and leaves their own templates alone", () => {
    const deleted = [SEED_TEMPLATES[0], SEED_TEMPLATES[2]];

    const plan = seedPlan([own, ...deleted], [...SEED_TEMPLATES.map((t) => t.id)]);

    expect(plan.add).toEqual([]);

    expect(plan.seeded).toEqual(SEED_TEMPLATES.map((t) => t.id));
  });
});
