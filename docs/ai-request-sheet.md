# Request sheet: letting cloud assistants edit notes (Memoa 2.1, approval since 2.1.1)

Status: **working** (Memoa 2.1; off by default, with consent and approval before writing since
Memoa 2.1.1). Code: `features/ai/requestSheet.ts` (rules, pure), `requestProcess.ts` (one round,
pure with injected sheet and notes), `requestPending.ts` (the waiting list, pure),
`requestSheetApi.ts` (Sheets API), `requestSheetRun.ts` (when, Apply / Reject),
`RequestSheetSection.tsx` (Settings). No new dependency.

## Why

The Drive mirror (`Memoa_AI_Bridge/notes.json`, [ai-interface.md](ai-interface.md)) lets a cloud
assistant *read* the notes. To let it *edit* them without a wider Google permission,
the assistant writes requests into a Google Sheet that Memoa made itself, so `drive.file` covers it
(Google lists `drive.file` as a supported, non-sensitive scope for the Sheets API). Memoa checks
each row with the same rules as the 127.0.0.1 endpoint (`protocol.ts` `planRequest`, through
`apply.ts`) and writes the outcome back in the row.

## The sheet

`Memoa_AI_Bridge/Memoa_AI_Requests`. The mirror makes it once (a CSV header row that Drive turns
into a Google Sheet) and never rewrites it; a sheet moved to Drive's trash is made again. The device
that acts on it renames its first tab to `requests` and adds a `guide` tab (rewritten each time the
app starts) the first time it opens it. `README.txt` in the folder gives the sheet's name, id and
link. Memoa never changes its sharing.

| Column | Name | Written by | Content |
|---|---|---|---|
| A | request_id | assistant | unique, e.g. `agent-20270102-0001` |
| B | agent | assistant | one of the labels in `AGENTS` (`requestSheet.ts`; the sheet's `guide` tab lists them). A label, not proof: every assistant signs in as the owner |
| C | created_at | assistant | ISO time |
| D | op | assistant | `create`, `update`, `append`, `trash` |
| E | note_id | assistant | empty for `create` |
| F | base_updated_at | assistant | the note's `updatedAt` from notes.json as written (or epoch ms) |
| G | title | assistant | `create`, `update` |
| H | text | assistant | up to 40 000 characters; `update` replaces the body as plain text, `append` adds below it |
| I | color | assistant | name or `#RRGGBB`, `create`, `update` |
| J | group_id | assistant | `create` only, an existing group |
| K | status | Memoa | empty = not read yet, `claimed` (waiting for the user's approval), `done`, `rejected`, `error` |
| L | result | Memoa | `done`: note id and its new updatedAt; `rejected`: the reason (`user_rejected` when the user tapped Reject, `expired` after 7 days without a decision) |
| M | processed_at | Memoa | time |
| N | processed_by | Memoa | device name and a short device id |

Assistants only ever append rows, with `valueInputOption=RAW` so times stay as written. A cell an
operation doesn't take must stay empty (otherwise `invalid`).

## A round (requestProcess.ts)

About once a minute while the app runs (every 5 minutes after 30 minutes without requests; **Check
now** in Settings), on the device where **AI edit request sheet** is on. Since Memoa 2.1.1 it's
**off by default on Windows and Android alike** (device setting `aiRequests`, null = off); turning
it on opens a consent panel (what the sheet holds, that it's plain text, that edits wait for
approval, that rows are untrusted) and it turns on only after **Agree and turn on**. A value saved
before 2.1.1 stays as it was:

1. Gate: the mirror must be on and signed in, and with E2EE on the mirror's plain-text go-ahead must
   be given (`requestGate`); the sheet must exist.
2. Read `requests!A1:N`. If row 1 isn't exactly the 14 columns, stop: nothing is written or applied
   (Settings says so).
3. Pick rows with an empty status whose `request_id` this device hasn't answered (the device's
   ledger decides, not the sheet's status, which anyone can clear or fake). Refuse a `request_id`
   used by an earlier row (`duplicate`), unknown agents (`agent_not_allowed`), malformed rows
   (`invalid`), text over 40 000 characters (`too_large`) and rows past a daily limit (`limit`).
4. Claim the rest (K = `claimed`, M = time, N = this device), wait 2 s, read again, and act only on
   rows that still carry this device's claim, so two devices don't apply the same request.
5. **Approval mode (the default):** nothing changes in the notes. Each claimed request goes to
   this device's waiting list (device setting `aiPending`, at most 20, never synced, kept across
   restarts) and the row keeps K = `claimed`. When the list is full, further rows stay unclaimed
   (status empty) for a later round. Settings → Google Drive sync → AI edit request sheet shows
   **Waiting for approval: N**: the operation, the agent label, the note (title and id) and a
   before → after preview (title, first lines of the text; `update` says it replaces the whole body
   as plain text, `trash` says it moves the note to the trash), with **Apply** and **Reject**.
   - **Apply** checks the request against the notes as they are now and applies it with the app's
     note functions (saved, synced, kept in the note's history, shown like any other edit). A note
     changed since the request was written refuses it as `conflict`. Protocol errors: `not_found`,
     `locked`, `conflict`, `empty`, `unsupported` (an `append` to a body that isn't a document
     Memoa can add to; nothing changes).
   - **Reject** changes nothing; the row gets `rejected` / `user_rejected`.
   - A request nobody decides within **7 days** expires: the note stays as it is, the row gets
     `rejected` / `expired`.
   - The answer is written (K–N) in the next round, to the row that still carries this device's
     claim (found again by `request_id` if rows moved); a row whose claim was changed or removed
     gets nothing. Only the device that claimed a request can approve it.
6. **Apply without approval** (device setting `aiAutoApply`, off by default; turning it on shows
   "Edits requested by AI will be applied to your notes right away, without your approval"):
   `create` and `append` are applied in the round, as in Memoa 2.1, and K–N written. `trash` and
   `update` (which replaces the whole body) still wait for approval. Unticking it goes back to
   approval mode at once.

No note text goes into the sheet or the log beyond what Memoa 2.1 wrote: K–N hold only the status,
the note id and time (or the reason), the time and the device.

Limits (this device): 20 rows a read, 100 a day; trash 3 a read (the rest wait for the next read)
and 10 a day. "Delete" is always the trash; emptying it stays a person's click.

## Setup

1. Google Cloud console → APIs & Services → Library → **Google Sheets API** → **Enable** (same
   project as Memoa's OAuth client). Until then Settings shows a notice and retries hourly.
2. `drive.file` in Data access, and signing in again once per device, as for the mirror
   ([google-drive-setup.md](google-drive-setup.md)); no new scope.

Preserved as is: `com.waraqa.app`, the OAuth redirect, `waraqa://note/`, the keyring names, the
backup schema, `productName`, the MIT notice.
