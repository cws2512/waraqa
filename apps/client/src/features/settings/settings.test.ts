// @ts-expect-error -- built into Node, but this project has no @types/node
import { DatabaseSync as NodeSqlite } from "node:sqlite";
import { beforeEach, expect, it, vi } from "vitest";

/** The little of node:sqlite used here. */
const DatabaseSync = NodeSqlite as new (path: string) => {
  exec(sql: string): void;
  prepare(sql: string): { all(params: Record<string, unknown>): unknown[] };
};

vi.mock("../../db", () => ({ execute: vi.fn(), select: vi.fn() }));

vi.mock("../../lib/events", () => ({ notifyChange: vi.fn() }));

vi.mock("../../i18n", () => ({ applyDocumentLang: vi.fn(), translate: vi.fn() }));

const db = await import("../../db");

const { mirrorGate } = await import("../ai/mirror");

const { requestGate } = await import("../ai/requestProcess");

const { DEFAULT_HOTKEYS, DeviceSettings, dedupeNewHotkey, Prefs, savePrefs, SMEMO_HOTKEYS, withNewHotkeys } =
  await import("./settings");

let run: (sql: string, params?: unknown[]) => unknown[];

const saved = () => JSON.parse((run("SELECT value FROM settings")[0] as { value: string }).value) as unknown;

beforeEach(() => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false, addEventListener: vi.fn() }) });

  vi.stubGlobal("document", {
    documentElement: {
      classList: { toggle: vi.fn() },
      style: { setProperty: vi.fn(), removeProperty: vi.fn() },
    },
  });

  const sqlite = new DatabaseSync(":memory:");

  sqlite.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");

  run = (sql, params = []) => sqlite.prepare(sql).all(Object.fromEntries(params.map((v, i) => [`$${i + 1}`, v])));

  vi.mocked(db.execute).mockImplementation((sql, params) => Promise.resolve(void run(sql, params)));
});

it("saves only the settings that were changed, so defaults never count as the user's choice", async () => {
  await savePrefs({ language: "ar" });

  await savePrefs({ templates: [] });

  expect(saved()).toEqual({ language: "ar", templates: [] });
});

it("keeps settings of a newer app version", async () => {
  run("INSERT INTO settings VALUES ('all', $1)", [JSON.stringify({ fromNewerApp: [1], theme: "light" })]);

  await savePrefs({ theme: "dark" });

  expect(saved()).toEqual({ fromNewerApp: [1], theme: "dark" });
});

it("replaces a damaged row", async () => {
  run("INSERT INTO settings VALUES ('all', '{oops')");

  await savePrefs({ theme: "dark" });

  expect(saved()).toEqual({ theme: "dark" });
});

it("starts a new hotkey unassigned when the user already gave its key to another action", () => {
  const mine = { ...DEFAULT_HOTKEYS, manager: "Ctrl+Alt+I" };

  expect(dedupeNewHotkey(mine, "quickInbox").quickInbox).toBe("");

  expect(dedupeNewHotkey(DEFAULT_HOTKEYS, "quickInbox").quickInbox).toBe("Ctrl+Alt+I");
});

it("gives Quick Inbox its free default in both presets", () => {
  expect(DEFAULT_HOTKEYS.quickInbox).toBe("Ctrl+Alt+I");

  expect(SMEMO_HOTKEYS.quickInbox).toBe("Ctrl+Alt+I");

  for (const map of [DEFAULT_HOTKEYS, SMEMO_HOTKEYS]) {
    expect(Object.values(map).filter((key) => key === "Ctrl+Alt+I")).toHaveLength(1);
  }
});

it("checks a new hotkey only while it is missing from the saved map", () => {
  const mine = { ...DEFAULT_HOTKEYS, manager: "Ctrl+Alt+I" };

  // Saved before Quick Inbox existed: its default would clash, so it starts unassigned.
  expect(withNewHotkeys({ manager: "Ctrl+Alt+I" }, mine).quickInbox).toBe("");

  // Saved by this version: the user's own value stays as it is.
  const chosen = { ...DEFAULT_HOTKEYS, quickInbox: "Ctrl+Alt+J" };

  expect(withNewHotkeys({ quickInbox: "Ctrl+Alt+J" }, chosen).quickInbox).toBe("Ctrl+Alt+J");
});

it("keeps the Drive mirror off until the user turns it on, and keeps a value already saved (Memoa 2.1.1)", () => {
  expect(Prefs.parse({}).aiMirror).toBe(false);

  expect(Prefs.parse({ aiMirror: false }).aiMirror).toBe(false);

  // A device that turned it on before 2.1.1 keeps it on: nothing rewrites saved values.
  expect(Prefs.parse({ aiMirror: true }).aiMirror).toBe(true);

  // A damaged value falls back to the default (off) instead of failing.
  expect(Prefs.parse({ aiMirror: "no" }).aiMirror).toBe(false);

  // Encrypted accounts still have to say yes to plain text in Drive.
  expect(Prefs.parse({}).aiMirrorPlaintextOk).toBe(false);
});

it("keeps the AI interface on 127.0.0.1 off until it's turned on (Memoa 2.0.4)", () => {
  expect(DeviceSettings.parse({}).aiInterface).toEqual({ enabled: false, port: 0 });

  expect(DeviceSettings.parse({ aiInterface: "on" }).aiInterface.enabled).toBe(false);
});

it("keeps the mirror's Drive ids saved by 2.0.4 and adds the request sheet's as null (Memoa 2.1)", () => {
  const old = { folderId: "f", notesId: "n", readmeId: "r" };

  expect(DeviceSettings.parse({ aiMirrorIds: old }).aiMirrorIds).toEqual({ ...old, requestsId: null });

  expect(DeviceSettings.parse({}).aiMirrorIds.requestsId).toBeNull();
});

it("asks before applying AI requests, with an empty waiting list (Memoa 2.1.1)", () => {
  expect(DeviceSettings.parse({}).aiAutoApply).toBe(false);

  expect(DeviceSettings.parse({ aiAutoApply: "yes" }).aiAutoApply).toBe(false);

  expect(DeviceSettings.parse({}).aiPending).toEqual([]);

  expect(DeviceSettings.parse({ aiPending: "x" }).aiPending).toEqual([]);

  const item = {
    requestId: "r1",
    row: 2,
    sheetId: "s",
    agent: "agent",
    request: { op: "trash", id: "a", baseUpdatedAt: 1 },
    at: 1,
    by: "Windows · ab12",
  };

  // Kept after a restart (the setting is saved and read back as JSON).
  expect(DeviceSettings.parse(JSON.parse(JSON.stringify({ aiPending: [item] }))).aiPending).toEqual([item]);
});

it("leaves the request sheet to the platform's default until it's ticked, with an empty ledger (Memoa 2.1)", () => {
  expect(DeviceSettings.parse({}).aiRequests).toBeNull();

  expect(DeviceSettings.parse({ aiRequests: false }).aiRequests).toBe(false);

  expect(DeviceSettings.parse({ aiRequests: "yes" }).aiRequests).toBeNull();

  expect(DeviceSettings.parse({ aiRequestsLedger: "x" }).aiRequestsLedger).toEqual({
    done: [],
    day: "",
    total: 0,
    trash: 0,
  });
});

it("acts on nothing and uploads nothing with the settings of a new install (Memoa 2.1.1)", () => {
  const device = DeviceSettings.parse({});

  const prefs = Prefs.parse({});

  const common = { signedIn: true, encrypted: false, plaintextOk: false };

  expect(mirrorGate({ enabled: prefs.aiMirror, ...common })).toBe("off");

  expect(requestGate({ enabled: device.aiRequests ?? false, mirrorOn: prefs.aiMirror, ...common, sheetId: "s" })).toBe(
    "off",
  );

  // Even ticked on this device, the sheet waits for the mirror (which needs its own consent).
  expect(requestGate({ enabled: true, mirrorOn: prefs.aiMirror, ...common, sheetId: "s" })).toBe("mirror_off");
});
