# 0030 · AI features off by default, with consent and approval before writing

Status: accepted (Memoa 2.1.1, the first public release)

## Context
Memoa 2.0.4–2.1.0 turned the Drive mirror on by default (the owner's own setup) and applied request
sheet rows on Windows by default, without asking. For a public release that is the wrong default:
the mirror puts a plain-text copy of every note in an ordinary Drive folder (not encrypted even
with E2EE on), and the request sheet lets text written by outside tools change notes.

## Decision
- **Defaults:** `aiMirror` (synced pref) defaults to false; the request sheet (`aiRequests`, device)
  is off on Windows and Android alike (`startRequestSheet(false, platform)`). No migration writes
  true, so a device that never saved a value follows the new default; a saved value stays.
- **Consent:** ticking either box opens a panel (`ConsentPanel.tsx`) that says what is stored where,
  in plain text, who can read it, what E2EE doesn't cover, and that turning off doesn't delete files
  already made. Only **Agree and turn on** saves true. Turning off is immediate.
- **Approval before writing:** valid rows are claimed (K = `claimed`) and kept in the device setting
  `aiPending` (at most 20, never synced, kept across restarts). Settings shows each with a
  before → after preview and **Apply** / **Reject**; Apply runs the same `handleAiRequest` checks
  against the notes as they are then (so a stale request is `conflict`). Reject writes
  `user_rejected`, 7 days without a decision writes `expired`. Answers go to the row that still
  carries the device's claim. Only the claiming device decides. Pure code: `requestPending.ts`.
- **Apply without approval** (`aiAutoApply`, off by default, with a warning) brings back 2.1's
  automatic rounds for `create` and `append` only; `trash` and `update` always wait.
- The 127.0.0.1 endpoint keeps its behavior (off by default, local only, token).

## Consequences
- Users who relied on the old default have to turn the mirror and the sheet on again after
  updating; CHANGELOG, README and the release notes say so.
- A request can wait up to 7 days as `claimed`; assistants read K = `claimed` as "waiting for the
  user" (the sheet's `guide` tab says so).
- New sheet reasons `user_rejected` and `expired`; columns and field names are unchanged.
