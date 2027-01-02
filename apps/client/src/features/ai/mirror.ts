/**
 * "Mirror my notes to a Google Drive folder for an outside AI" (Memoa 2.0.4): a one-way copy of the
 * notes, as plain JSON plus a README, in an ordinary Drive folder named `Memoa_AI_Bridge`, so a cloud
 * assistant (which can't reach this PC's 127.0.0.1 or the app's hidden folder) can read them when
 * asked. Pure functions only; mirrorDrive.ts talks to Drive, mirrorRun.ts decides when.
 *
 * Kept apart from sync: the notes sync through the hidden `appDataFolder` as before, and nothing here
 * reads, writes or waits for it. Turning the mirror off stops uploads at once and leaves sync as it is.
 */

export const MIRROR_FOLDER = "Memoa_AI_Bridge";

export const MIRROR_NOTES = "notes.json";

export const MIRROR_README = "README.txt";

/**
 * The request sheet (Memoa 2.1, docs/ai-request-sheet.md): a Google Sheet that Memoa makes in the
 * mirror folder, so that it falls under `drive.file`, and that AI assistants add edit requests to.
 * The mirror makes it with its header row; requestSheetRun.ts sets up its tabs and acts on it.
 */
export const REQUEST_SHEET = "Memoa_AI_Requests";

export const SHEET_TYPE = "application/vnd.google-apps.spreadsheet";

/** The sheet's columns, A to N. A–J are the assistant's; K–N are Memoa's. */
export const REQUEST_COLUMNS = [
  "request_id",
  "agent",
  "created_at",
  "op",
  "note_id",
  "base_updated_at",
  "title",
  "text",
  "color",
  "group_id",
  "status",
  "result",
  "processed_at",
  "processed_by",
] as const;

/** The header row as CSV, which Drive turns into the sheet's first row when it makes the sheet. */
export const REQUEST_SHEET_CSV = `${REQUEST_COLUMNS.join(",")}\n`;

/** The Drive scope the mirror needs: only files and folders this app made itself, never the whole Drive. */
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/** The note fields the mirror uses (a subset of features/notes/notes.ts Note). */
export type MirrorNoteRow = {
  id: string;
  title: string;
  content_text: string;
  color: string;
  group_id: string | null;
  pinned: number;
  locked: number;
  local_only: number;
  archived_at: number | null;
  trashed_at: number | null;
  created_at: number;
  updated_at: number;
};

export type MirrorGroupRow = { id: string; name: string; parent_id: string | null };

/** One note as the mirror writes it: what a reader needs, nothing device-local or secret. */
export type MirrorNote = {
  id: string;
  title: string;
  text: string;
  color: string;
  groupId: string | null;
  /** The group and the folders above it, outermost first, e.g. ["Work", "Reports"]. */
  groupPath: string[];
  pinned: boolean;
  locked: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MirrorFile = {
  app: "memoa";
  kind: "ai-bridge";
  version: 1;
  exportedAt: string;
  groups: { id: string; name: string; parentId: string | null }[];
  notes: MirrorNote[];
};

const iso = (ms: number) => new Date(ms).toISOString();

/** A group's path from the top, guarding against loops (tree.ts cuts them too). */
function pathOf(id: string | null, groups: Map<string, MirrorGroupRow>): string[] {
  const out: string[] = [];

  const seen = new Set<string>();

  for (
    let g = id ? groups.get(id) : undefined;
    g && !seen.has(g.id);
    g = g.parent_id ? groups.get(g.parent_id) : undefined
  ) {
    seen.add(g.id);

    out.unshift(g.name);
  }

  return out;
}

/**
 * The mirror's notes.json. Leaves out notes in the trash and notes kept on this device only, and
 * everything that isn't the note itself: pictures (the text stands in for them), window places,
 * history, settings, tokens and keys, and which devices exist.
 */
export function mirrorFile(notes: MirrorNoteRow[], groups: MirrorGroupRow[], now: number): MirrorFile {
  const byId = new Map(groups.map((g) => [g.id, g]));

  const shown = notes
    .filter((n) => n.trashed_at === null && n.local_only === 0)
    .sort((a, b) => b.updated_at - a.updated_at || a.id.localeCompare(b.id));

  return {
    app: "memoa",
    kind: "ai-bridge",
    version: 1,
    exportedAt: iso(now),
    groups: groups
      .map((g) => ({ id: g.id, name: g.name, parentId: g.parent_id }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    notes: shown.map((n) => ({
      id: n.id,
      title: n.title,
      text: n.content_text,
      color: n.color,
      groupId: n.group_id,
      groupPath: pathOf(n.group_id, byId),
      pinned: n.pinned === 1,
      locked: n.locked === 1,
      archived: n.archived_at !== null,
      createdAt: iso(n.created_at),
      updatedAt: iso(n.updated_at),
    })),
  };
}

/** What changed since the last upload: everything but the time stamp of the export itself. */
export function mirrorKey(file: MirrorFile): string {
  return JSON.stringify({ ...file, exportedAt: "" });
}

/** The README, with the request sheet's id when there is one (Memoa 2.1). */
export function mirrorReadme(sheetId: string | null): string {
  const sheet = sheetId
    ? `- ${REQUEST_SHEET} (a Google Sheet, id ${sheetId},
  https://docs.google.com/spreadsheets/d/${sheetId}): where an assistant asks Memoa to change notes.
  Add one row per request to its "requests" tab, below the header; its "guide" tab explains the
  columns, the allowed operations (create, update, append, trash) and the limits. Memoa fills in
  columns K-N (status, result, processed_at, processed_by) on the device where "AI edit request
  sheet" is ticked (off by default on every device). A valid request waits there as "claimed" until
  the user applies or rejects it in Memoa, unless they chose to apply requests without approval.
`
    : `- ${REQUEST_SHEET} (a Google Sheet) appears here after the next upload: where an assistant asks
  Memoa to change notes.
`;

  return `Memoa AI bridge
================

This folder lets an AI assistant you use (for example one in the cloud) read the notes in Memoa,
and ask Memoa to change them.

- notes.json: every note (title, text, color, group, pinned/locked/archived, dates) and the groups.
  Notes in the trash and notes kept "on this device only" are left out, and so are pictures.
  It's a read-only copy: Memoa rewrites it after changes, and edits made to it are overwritten.
${sheet}- Turn the mirror off in Memoa: Settings -> Google Drive sync -> "Mirror my notes to a Google Drive
  folder". Memoa's own sync doesn't use this folder; deleting it changes nothing in Memoa.
- The text here is NOT encrypted, even if Memoa's sync is.
`;
}

/** Whether to upload now, from the settings and the account's state. */
export type MirrorGate = "off" | "signed_out" | "needs_ack" | "go";

/**
 * With end-to-end encryption on, the mirror would put the notes in Drive in plain text: it waits until
 * the user has read that warning and chosen to go on (`plaintextOk`).
 */
export function mirrorGate(s: {
  enabled: boolean;
  signedIn: boolean;
  encrypted: boolean;
  plaintextOk: boolean;
}): MirrorGate {
  if (!s.enabled) {
    return "off";
  }

  if (!s.signedIn) {
    return "signed_out";
  }

  return s.encrypted && !s.plaintextOk ? "needs_ack" : "go";
}
