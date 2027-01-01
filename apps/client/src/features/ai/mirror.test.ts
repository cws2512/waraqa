import { describe, expect, it } from "vitest";
import {
  MIRROR_FOLDER,
  mirrorFile,
  mirrorGate,
  mirrorKey,
  mirrorReadme,
  REQUEST_SHEET,
  REQUEST_SHEET_CSV,
  SHEET_TYPE,
  type MirrorNoteRow,
} from "./mirror";
import { mirrorDrive, NeedsConsent } from "./mirrorDrive";

const row = (id: string, extra: Partial<MirrorNoteRow> = {}): MirrorNoteRow => ({
  id,
  title: `T ${id}`,
  content_text: `text ${id}`,
  color: "yellow",
  group_id: null,
  pinned: 0,
  locked: 0,
  local_only: 0,
  archived_at: null,
  trashed_at: null,
  created_at: 1_000,
  updated_at: 2_000,
  ...extra,
});

describe("the AI mirror's settings", () => {
  it("uploads only while on and signed in", () => {
    const base = { enabled: true, signedIn: true, encrypted: false, plaintextOk: false };

    expect(mirrorGate(base)).toBe("go");

    expect(mirrorGate({ ...base, enabled: false })).toBe("off");

    expect(mirrorGate({ ...base, signedIn: false })).toBe("signed_out");
  });

  it("waits for the user's go-ahead before putting encrypted notes in Drive as plain text", () => {
    const encrypted = { enabled: true, signedIn: true, encrypted: true, plaintextOk: false };

    expect(mirrorGate(encrypted)).toBe("needs_ack");

    expect(mirrorGate({ ...encrypted, plaintextOk: true })).toBe("go");
  });
});

describe("what the mirror writes", () => {
  const groups = [
    { id: "w", name: "Work", parent_id: null },
    { id: "r", name: "Reports", parent_id: "w" },
  ];

  it("writes the notes and groups in a stable, readable shape", () => {
    const file = mirrorFile([row("a", { group_id: "r", pinned: 1, archived_at: 5 })], groups, Date.UTC(2027, 0, 2));

    expect(file).toMatchObject({ app: "memoa", kind: "ai-bridge", version: 1, exportedAt: "2027-01-02T00:00:00.000Z" });

    expect(file.notes).toEqual([
      {
        id: "a",
        title: "T a",
        text: "text a",
        color: "yellow",
        groupId: "r",
        groupPath: ["Work", "Reports"],
        pinned: true,
        locked: false,
        archived: true,
        createdAt: "1970-01-01T00:00:01.000Z",
        updatedAt: "1970-01-01T00:00:02.000Z",
      },
    ]);

    expect(file.groups.map((g) => g.name)).toEqual(["Reports", "Work"]);
  });

  it("leaves out the trash, notes kept on this device only, and everything that isn't the note", () => {
    const file = mirrorFile([row("keep"), row("gone", { trashed_at: 9 }), row("private", { local_only: 1 })], [], 0);

    expect(file.notes.map((n) => n.id)).toEqual(["keep"]);

    // No device-local or secret fields: window places, conflicts, tokens, devices.
    const text = JSON.stringify(file);

    for (const word of ["local_only", "has_conflict", "note_windows", "token", "device", "keyring", 'content"']) {
      expect(text).not.toContain(word);
    }
  });

  it("survives a folder loop", () => {
    const loop = [
      { id: "x", name: "X", parent_id: "y" },
      { id: "y", name: "Y", parent_id: "x" },
    ];

    expect(mirrorFile([row("a", { group_id: "x" })], loop, 0).notes[0].groupPath).toEqual(["Y", "X"]);
  });

  it("counts as unchanged when only the export time moved", () => {
    expect(mirrorKey(mirrorFile([row("a")], [], 1))).toBe(mirrorKey(mirrorFile([row("a")], [], 2)));

    expect(mirrorKey(mirrorFile([row("a")], [], 1))).not.toBe(
      mirrorKey(mirrorFile([row("a", { content_text: "edited" })], [], 1)),
    );
  });

  it("explains itself in the README, and the notes are plain text", () => {
    expect(mirrorReadme(null)).toContain("notes.json");

    expect(mirrorReadme(null)).toContain("NOT encrypted");
  });
});

/** Just enough of Drive for the mirror: files by id in folders, and a switch for the missing scope. */
function fakeDrive() {
  const files = new Map<
    string,
    { name: string; parents: string[]; body: string; trashed: boolean; folder: boolean; mimeType?: string }
  >();

  const state = { noScope: false, calls: [] as string[] };

  let next = 0;

  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));

    const method = init.method ?? "GET";

    state.calls.push(`${method} ${url.pathname}`);

    if (state.noScope) {
      return json(
        {
          error: { code: 403, message: "Request had insufficient authentication scopes.", status: "PERMISSION_DENIED" },
        },
        403,
      );
    }

    const id = url.pathname.split("/").at(-1) ?? "";

    if (method === "GET" && url.pathname.endsWith("/files")) {
      const q = url.searchParams.get("q") ?? "";

      const name = /name = '([^']+)'/.exec(q)?.[1];

      const parent = /'([^']+)' in parents/.exec(q)?.[1];

      const type = /mimeType = '([^']+)'/.exec(q)?.[1];

      const found = [...files.entries()]
        .filter(
          ([, f]) =>
            !f.trashed &&
            f.name === name &&
            (!parent || f.parents.includes(parent)) &&
            (!type || f.mimeType === type || (type.endsWith(".folder") && f.folder)),
        )
        .map(([id, f]) => ({ id, name: f.name }));

      return json({ files: found });
    }

    if (method === "GET") {
      const f = files.get(id);

      return f ? json({ id, trashed: f.trashed, mimeType: f.mimeType }) : json({}, 404);
    }

    if (method === "POST" && url.pathname === "/drive/v3/files") {
      const meta = JSON.parse(String(init.body)) as { name: string };

      const newId = `id${next++}`;

      files.set(newId, { name: meta.name, parents: [], body: "", trashed: false, folder: true });

      return json({ id: newId });
    }

    if (method === "POST") {
      const parts = String(init.body).split("--memoa-mirror");

      const meta = JSON.parse(parts[1].split("\r\n\r\n")[1]) as { name: string; parents: string[]; mimeType?: string };

      const body = parts[2].split("\r\n\r\n").slice(1).join("\r\n\r\n").replace(/\r\n$/, "");

      const newId = `id${next++}`;

      files.set(newId, {
        name: meta.name,
        parents: meta.parents,
        body,
        trashed: false,
        folder: false,
        mimeType: meta.mimeType,
      });

      return json({ id: newId });
    }

    if (method === "PATCH" && url.pathname.startsWith("/upload/")) {
      const f = files.get(id);

      if (!f) {
        return json({}, 404);
      }

      f.body = String(init.body);

      return json({ id });
    }

    if (method === "PATCH") {
      const f = files.get(id);

      if (f) {
        f.trashed = true;
      }

      return json({ id });
    }

    return json({}, 400);
  };

  return { files, state, fetch: fetch as typeof globalThis.fetch };
}

const empty = { folderId: null, notesId: null, readmeId: null, requestsId: null };

describe("the mirror folder in Drive", () => {
  it("makes the folder once, then rewrites the same files", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, '{"v":1}', () => "readme");

    const folder = drive.files.get(ids.folderId ?? "");

    expect(folder?.name).toBe(MIRROR_FOLDER);

    expect(drive.files.get(ids.notesId ?? "")?.body).toBe('{"v":1}');

    const again = await mirror.upload(ids, '{"v":2}', () => "readme");

    expect(again).toEqual(ids);

    expect(drive.files.get(ids.notesId ?? "")?.body).toBe('{"v":2}');

    expect([...drive.files.values()].filter((f) => f.folder)).toHaveLength(1);
  });

  it("finds its folder again on another device (or after the ids were lost)", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const first = await mirror.upload(empty, "{}", () => "r");

    const second = await mirror.upload(empty, "{}", () => "r");

    expect(second.folderId).toBe(first.folderId);

    expect(second.notesId).toBe(first.notesId);
  });

  it("makes a file again when it was deleted in Drive", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", () => "r");

    drive.files.delete(ids.notesId ?? "");

    const after = await mirror.upload(ids, '{"back":true}', () => "r");

    expect(after.notesId).not.toBe(ids.notesId);

    expect(drive.files.get(after.notesId ?? "")?.body).toBe('{"back":true}');
  });

  it("says so when the sign-in doesn't allow the folder yet (no drive.file scope)", async () => {
    const drive = fakeDrive();

    drive.state.noScope = true;

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    await expect(mirror.upload(empty, "{}", () => "r")).rejects.toBeInstanceOf(NeedsConsent);
  });

  it("moves the folder to Drive's trash, never deletes it for good", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", () => "r");

    await mirror.trashFolder(ids);

    expect(drive.files.get(ids.folderId ?? "")?.trashed).toBe(true);

    expect(drive.state.calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  });

  it("only ever asks Drive about the files it made, in the user's ordinary Drive", async () => {
    const drive = fakeDrive();

    const urls: string[] = [];

    const mirror = mirrorDrive({
      fetch: (input, init) => {
        urls.push(String(input));

        return drive.fetch(input, init);
      },
      token: async () => "t",
    });

    await mirror.upload(empty, "{}", () => "r");

    expect(urls.every((u) => u.startsWith("https://www.googleapis.com/"))).toBe(true);

    expect(urls.some((u) => u.includes("appDataFolder"))).toBe(false);
  });
});

describe("the request sheet (first step: made, not read yet)", () => {
  it("makes one Google Sheet in the mirror folder, with the header row", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", () => "r");

    const sheet = drive.files.get(ids.requestsId ?? "");

    expect(sheet?.name).toBe(REQUEST_SHEET);

    expect(sheet?.mimeType).toBe(SHEET_TYPE);

    expect(sheet?.parents).toEqual([ids.folderId]);

    expect(sheet?.body).toBe(REQUEST_SHEET_CSV);

    expect(REQUEST_SHEET_CSV.trim().split(",")).toHaveLength(14);
  });

  it("never rewrites the sheet once it is there, so assistants' rows stay", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", () => "r");

    const sheet = drive.files.get(ids.requestsId ?? "");

    if (sheet) {
      sheet.body = "header\nrow from an assistant";
    }

    drive.state.calls.length = 0;

    const again = await mirror.upload(ids, '{"v":2}', () => "r");

    expect(again.requestsId).toBe(ids.requestsId);

    expect(drive.files.get(ids.requestsId ?? "")?.body).toBe("header\nrow from an assistant");

    expect(drive.state.calls).not.toContain(`PATCH /upload/drive/v3/files/${ids.requestsId}`);

    expect([...drive.files.values()].filter((f) => f.name === REQUEST_SHEET)).toHaveLength(1);
  });

  it("finds the sheet again on another device instead of making a second one", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const first = await mirror.upload(empty, "{}", () => "r");

    const second = await mirror.upload(empty, "{}", () => "r");

    expect(second.requestsId).toBe(first.requestsId);

    expect([...drive.files.values()].filter((f) => f.name === REQUEST_SHEET)).toHaveLength(1);
  });

  it("makes a new sheet when the old one was moved to Drive's trash", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", () => "r");

    const old = drive.files.get(ids.requestsId ?? "");

    if (old) {
      old.trashed = true;
    }

    const after = await mirror.upload(ids, "{}", () => "r");

    expect(after.requestsId).not.toBe(ids.requestsId);

    expect(drive.files.get(after.requestsId ?? "")?.body).toBe(REQUEST_SHEET_CSV);
  });

  it("writes the sheet's name and id into the README", async () => {
    const drive = fakeDrive();

    const mirror = mirrorDrive({ fetch: drive.fetch, token: async () => "t" });

    const ids = await mirror.upload(empty, "{}", mirrorReadme);

    const readme = drive.files.get(ids.readmeId ?? "")?.body ?? "";

    expect(readme).toContain(REQUEST_SHEET);

    expect(readme).toContain(`id ${ids.requestsId}`);

    expect(readme).toContain("guide");
  });
});
