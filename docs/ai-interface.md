# AI interface: letting your own AI assistant read and edit notes

Status: **working on Windows** (Memoa 2.0.4). The request format and the safety rules are in
`apps/client/src/features/ai/protocol.ts`; the endpoint is `apps/client/src-tauri/src/ai.rs` (Rust
std only, no new dependency) and `features/ai/bridge.ts` applies requests with the app's usual note
functions. Settings → **AI assistant on this PC** turns it on (off by default). Android has no
endpoint (it can't serve while in the background). For cloud assistants there is also the one-way
**Drive mirror folder** (see below).

## What it is for

An assistant you run yourself (for example an agent on your own PC) should be able to **find,
read, add and change** your notes, the way you would, without getting more power than that and
without anyone else on the network getting in.

## The two ways we looked at

| | ① Files in a Google Drive folder | ② A local endpoint on 127.0.0.1 (REST or MCP) |
|---|---|---|
| How | Memoa writes notes as JSON/Markdown to a folder; the assistant drops request files next to them | The Windows app answers requests on `127.0.0.1` only, with a token |
| Windows + Android | Both, through Drive | Windows (Android can't host it while in the background) |
| Sign-in | A **new Google scope**: today the app only has `drive.appdata`, a folder other apps can't see. A visible folder needs `drive.file`, a new consent screen, and the OAuth app's verification again | None: the token is made on the PC and kept in Windows Credential Manager |
| Speed | Minutes (sync rounds) | Instant |
| Risk | Notes in plain text in a visible Drive folder (undoes end-to-end encryption) | Reachable only from this PC; every request needs the token |

**Chosen: ② first**, Windows only, because it needs no new Google permission, keeps E2EE intact
(it works on the decrypted local database) and can't be reached from another computer.

**Memoa 2.0.4 added ① as a one-way export** (the owner's request: a cloud assistant can't reach
127.0.0.1): `features/ai/mirror.ts`, `mirrorDrive.ts`, `mirrorRun.ts`. **Off by default since
Memoa 2.1.1** (it was on in 2.0.4–2.1.0): the checkbox in Settings → Google Drive sync opens a
consent panel (a plain-text copy of the notes in an ordinary Drive folder that outside AI tools you
allow can read; not encrypted even with E2EE on; turning it off doesn't delete files already made)
and the mirror turns on only after **Agree and turn on**. A value saved before 2.1.1 stays. It writes `Memoa_AI_Bridge/notes.json` and `README.txt`
with the `drive.file` scope only (files the app made, never the whole Drive), skips the trash,
local-only notes and pictures, never reads anything back, and is kept apart from sync (unticking it
stops uploads at once; a missing `drive.file` grant shows a "sign in again to allow" notice and sync
goes on). With E2EE on, it uploads nothing until the user chooses plain text.

**Memoa 2.1 adds the way back in:** the **request sheet** `Memoa_AI_Bridge/Memoa_AI_Requests`, where
a cloud assistant adds edit requests as rows that Memoa checks with the rules below. Since Memoa
2.1.1 it's off by default on every device and, once turned on, applies a request only after the user
taps **Apply** (unless they chose **Apply without approval**, which still asks for trash and
whole-body updates) ([ai-request-sheet.md](ai-request-sheet.md)). The 127.0.0.1 endpoint itself is
unchanged: it answers at once, because the user started the assistant on this PC themselves.

## The rules (all in `protocol.ts`, all tested)

1. **Off by default.** The user turns it on in Settings → AI assistant on this PC. Off means the
   port is closed; a request that slips in while turning off gets `disabled`.
2. **Loopback only.** The endpoint binds to `127.0.0.1` (`isLoopbackHost`); never `0.0.0.0` or a
   LAN address, so no other device can reach it.
3. **A token on every request**, 32 random bytes as hex, made the first time the interface starts,
   and stored only in Windows Credential Manager (`Waraqa AI interface`, like the Google refresh
   token). Settings never shows it; **Copy token** puts it on the clipboard, and **Make a new token**
   stops the old one at once. It's compared in constant time (Rust and `tokenMatches`), a wrong one
   waits 300 ms, and it is **never logged**: log lines go through `redact`.
   Rust also refuses any request whose `Host` isn't `127.0.0.1:<port>` or `localhost:<port>` (a web
   page pointing its own domain at 127.0.0.1) and any request with an `Origin` header (browsers send
   one with every cross-site POST), so no web page can use the endpoint.
4. **What the assistant can see:** notes that aren't in the trash and aren't marked *keep on this
   device only*. It sees the title, plain text, color, group and lock state, not pictures, history,
   window places or settings.
5. **Changes** go through the app's normal functions, so they sync, show in other windows and can be
   undone. **Locked notes are read-only.** An edit names the note's `updatedAt` it was based on;
   if the note changed since, the answer is `conflict` and nothing is overwritten.
6. **No permanent delete.** "Delete" moves the note to the trash (`trash`), where the user can
   restore it; emptying the trash stays a person's click.
7. Strict request shapes: unknown operations or extra fields are refused (`invalid`), text is
   capped at 100 000 characters and titles at 120.

## Requests

`POST http://127.0.0.1:<port>/v1/request`, JSON body, `Authorization: Bearer <token>`. The port is
picked once and kept (Settings shows the full address); if it's taken at start, another is picked.

| `op` | Fields | Answer |
|---|---|---|
| `list` | `groupId?` (null = no group), `limit?` (≤ 200, default 50) | `{ ok, notes }` |
| `get` | `id` | `{ ok, notes: [note] }` |
| `search` | `query` (every word must appear), `limit?` (default 20) | `{ ok, notes }` |
| `create` | `title`, `text`, `color?`, `groupId?` (must exist) | `{ ok, note }` |
| `update` | `id`, `baseUpdatedAt`, `title?`, `text?`, `color?` | `{ ok, note }`, or `conflict` / `locked` |
| `trash` | `id`, `baseUpdatedAt` | `{ ok }`, or `conflict` / `locked` |
| `append` (2.1) | `id`, `baseUpdatedAt`, `text` | `{ ok, note }`: the text is added below the body, whose formatting and pictures stay; `unsupported` when the body can't be added to safely (nothing changes), or `conflict` / `locked` / `empty` |

A note in an answer: `{ id, title, text, color, groupId, locked, updatedAt }`.

Errors are `{ "ok": false, "error": "<code>" }` with these statuses (`AI_STATUS` in protocol.ts;
the ones Rust decides are in ai.rs): `invalid` 400, `unauthorized` 401, `disabled` / `forbidden` 403,
`not_found` / `no_route` 404, `method_not_allowed` 405, `conflict` 409, `too_large` 413, `empty` 422,
`locked` 423, `busy` 503 (the app didn't answer in 15 s).

Example (PowerShell):

```powershell
$h = @{ Authorization = "Bearer <token>" }
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:<port>/v1/request -Headers $h `
  -ContentType "application/json" -Body '{"op":"search","query":"보고서"}'
```

## Not yet

- An MCP wrapper (stdio) for assistants that speak MCP, calling the same endpoint.
- A log of the last requests (operation, note id, result) without any token or note text.
