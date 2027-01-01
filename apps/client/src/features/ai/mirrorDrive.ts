import { z } from "zod";
import { MIRROR_FOLDER } from "./mirror";

const API = "https://www.googleapis.com/drive/v3/files";

const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

const FOLDER_TYPE = "application/vnd.google-apps.folder";

const Found = z.object({ files: z.array(z.object({ id: z.string(), name: z.string() })) });

const Created = z.object({ id: z.string() });

/** Google refused because the sign-in lacks the `drive.file` scope: the user has to allow it once. */
export class NeedsConsent extends Error {
  constructor() {
    super("needs_consent");
  }
}

/** Where the mirror's files are in Drive (ids; all made by this app). */
export type MirrorIds = { folderId: string | null; notesId: string | null; readmeId: string | null };

type Options = { fetch: typeof globalThis.fetch; token: (force: boolean) => Promise<string> };

const quote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/**
 * The mirror folder in the user's ordinary Drive, through the `drive.file` scope: Google lets the app
 * see and change only what it made itself, never the rest of the Drive. Separate from the sync
 * transport (sync/transport/gdrive.ts), which only ever touches the hidden `appDataFolder`.
 */
export function mirrorDrive({ fetch, token }: Options) {
  /** `allowed`: statuses handed back instead of thrown (a 404 for a file deleted in Drive meanwhile). */
  async function call(url: string, init: RequestInit = {}, allowed: number[] = [], retried = false): Promise<Response> {
    const res = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${await token(retried)}` },
    });

    if (res.status === 401 && !retried) {
      return call(url, init, allowed, true);
    }

    if (res.status === 403) {
      const text = await res.clone().text();

      if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|scope/i.test(text)) {
        throw new NeedsConsent();
      }
    }

    if (!res.ok && !allowed.includes(res.status)) {
      throw new Error(`Google Drive mirror failed: HTTP ${res.status}`, { cause: await res.text() });
    }

    return res;
  }

  /** The folder (made by this app, not trashed), creating it when there is none. */
  async function folder(known: string | null): Promise<string> {
    if (known) {
      const res = await call(`${API}/${encodeURIComponent(known)}?fields=id,trashed`, {}, [404]);

      if (res.ok && !z.object({ trashed: z.boolean().optional() }).parse(await res.json()).trashed) {
        return known;
      }
    }

    const params = new URLSearchParams({
      q: `name = ${quote(MIRROR_FOLDER)} and mimeType = ${quote(FOLDER_TYPE)} and trashed = false`,
      spaces: "drive",
      fields: "files(id,name)",
      orderBy: "createdTime",
    });

    const found = Found.parse(await (await call(`${API}?${params}`)).json()).files;

    if (found[0]) {
      return found[0].id;
    }

    const res = await call(`${API}?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: MIRROR_FOLDER, mimeType: FOLDER_TYPE }),
    });

    return Created.parse(await res.json()).id;
  }

  /** The id of `name` in the folder, if this app made one there. */
  async function fileIn(folderId: string, name: string): Promise<string | null> {
    const params = new URLSearchParams({
      q: `name = ${quote(name)} and ${quote(folderId)} in parents and trashed = false`,
      spaces: "drive",
      fields: "files(id,name)",
      orderBy: "createdTime",
    });

    return Found.parse(await (await call(`${API}?${params}`)).json()).files[0]?.id ?? null;
  }

  /** Writes `body` into the file `id`, or makes the file when it's gone or was never made. */
  async function write(folderId: string, name: string, type: string, body: string, id: string | null): Promise<string> {
    const existing = id ?? (await fileIn(folderId, name));

    if (existing) {
      const res = await call(
        `${UPLOAD}/${encodeURIComponent(existing)}?uploadType=media&fields=id`,
        { method: "PATCH", headers: { "Content-Type": type }, body },
        [404],
      );

      // A 404: deleted in Drive meanwhile, so it's made again below.
      if (res.ok) {
        return existing;
      }
    }

    const boundary = "memoa-mirror";

    const multipart = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify({ name, parents: [folderId], mimeType: type }),
      `--${boundary}`,
      `Content-Type: ${type}`,
      "",
      body,
      `--${boundary}--`,
    ].join("\r\n");

    const res = await call(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: multipart,
    });

    return Created.parse(await res.json()).id;
  }

  return {
    /** Uploads the README and notes.json; returns where they are now. */
    async upload(ids: MirrorIds, notesJson: string, readme: string): Promise<MirrorIds> {
      const folderId = await folder(ids.folderId);

      const same = folderId === ids.folderId;

      const readmeId = await write(folderId, "README.txt", "text/plain", readme, same ? ids.readmeId : null);

      const notesId = await write(folderId, "notes.json", "application/json", notesJson, same ? ids.notesId : null);

      return { folderId, notesId, readmeId };
    },

    /** Moves the folder to Drive's trash (the user can still restore it there for 30 days). */
    async trashFolder(ids: MirrorIds): Promise<void> {
      const folderId = ids.folderId ?? (await folderIfAny());

      if (!folderId) {
        return;
      }

      await call(`${API}/${encodeURIComponent(folderId)}?fields=id`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trashed: true }),
      });
    },
  };

  async function folderIfAny(): Promise<string | null> {
    const params = new URLSearchParams({
      q: `name = ${quote(MIRROR_FOLDER)} and mimeType = ${quote(FOLDER_TYPE)} and trashed = false`,
      spaces: "drive",
      fields: "files(id,name)",
    });

    return Found.parse(await (await call(`${API}?${params}`)).json()).files[0]?.id ?? null;
  }
}
