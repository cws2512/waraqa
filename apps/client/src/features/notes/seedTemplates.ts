import { textToDoc } from "../../editor/content";
import { savePrefs, useSettings, type Template } from "../settings/settings";

/** A template body of one paragraph per line, the same shape the editor saves. */
const body = (lines: string[]) => JSON.stringify(textToDoc(lines.join("\n")));

/**
 * Built-in Korean work templates. Their IDs are fixed and their text is only a blank form, so
 * seeding again (or on another device) never makes a second copy, and no personal or internal
 * content is included.
 */
export const SEED_TEMPLATES: Template[] = [
  {
    id: "memoa-seed-work-order",
    name: "업무지시",
    content: body(["요청:", "담당:", "기한:", "확인:"]),
    contentText: ["요청:", "담당:", "기한:", "확인:"].join("\n"),
    color: "blue",
    fontFamily: "Malgun Gothic",
    fontSize: 14,
  },
  {
    id: "memoa-seed-meeting",
    name: "회의메모",
    content: body(["안건:", "결론:", "후속:"]),
    contentText: ["안건:", "결론:", "후속:"].join("\n"),
    color: "green",
    fontFamily: "Malgun Gothic",
    fontSize: 14,
  },
  {
    id: "memoa-seed-report",
    name: "보고 초안",
    content: body(["□ 핵심", "ㅇ 진행", "- 근거", "※ 참고"]),
    contentText: ["□ 핵심", "ㅇ 진행", "- 근거", "※ 참고"].join("\n"),
    color: "gray",
    fontFamily: "Malgun Gothic",
    fontSize: 14,
  },
];

/**
 * What seeding adds: seeds this device/profile hasn't handled yet (`seeded` is the synced record of
 * them) that aren't already among `templates` (e.g. synced from another device). A seed the user
 * deleted stays deleted because its ID stays in `seeded`.
 */
export function seedPlan(templates: Template[], seeded: string[], seeds = SEED_TEMPLATES) {
  const pending = seeds.filter((s) => !seeded.includes(s.id));

  return {
    add: pending.filter((s) => !templates.some((t) => t.id === s.id)),
    seeded: [...seeded, ...pending.map((s) => s.id)],
  };
}

/** Adds the built-in Korean work templates once; after that the user may edit or delete them freely. */
export async function seedDefaultTemplates() {
  const { prefs } = useSettings.getState();

  const plan = seedPlan(prefs.templates, prefs.seededTemplates);

  if (plan.seeded.length === prefs.seededTemplates.length) {
    return;
  }

  await savePrefs({
    templates: plan.add.length > 0 ? [...prefs.templates, ...plan.add] : prefs.templates,
    seededTemplates: plan.seeded,
  });
}
