# AI interface: letting your own AI assistant read and edit notes

Status: **design + safe first part** (Memoa 2.0). The request format and the safety rules are in
the app (`apps/client/src/features/ai/protocol.ts`, with tests). Nothing listens on the network yet
and there is no switch in Settings: the part that carries requests comes in a later change, and
it needs a new dependency, which needs the owner's OK first (CLAUDE.md §12).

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
(it works on the decrypted local database) and can't be reached from another computer. ① can come
later as a one-way export for phones, if wanted.

## The rules (all in `protocol.ts`, all tested)

1. **Off by default.** The user turns it on in Settings → This computer (later change). Off means
   every request gets `disabled`.
2. **Loopback only.** The endpoint binds to `127.0.0.1` (`isLoopbackHost`); never `0.0.0.0` or a
   LAN address, so no other device can reach it.
3. **A token on every request**, a random value made when the user turns the interface on, shown
   once to copy into the assistant, and stored only in Windows Credential Manager (like the Google
   refresh token). It's compared in constant time (`tokenMatches`) and **never logged**: every log
   line goes through `redact`, which also removes anything that looks like a token.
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

JSON, one per call, `Authorization: Bearer <token>`:

| `op` | Fields | Answer |
|---|---|---|
| `list` | `groupId?` (null = no group), `limit?` (≤ 200, default 50) | notes |
| `get` | `id` | one note |
| `search` | `query` (every word must appear), `limit?` (default 20) | notes |
| `create` | `title`, `text`, `color?`, `groupId?` | the new note |
| `update` | `id`, `baseUpdatedAt`, `title?`, `text?`, `color?` | the note, or `conflict` / `locked` |
| `trash` | `id`, `baseUpdatedAt` | ok, or `conflict` / `locked` |

A note in an answer: `{ id, title, text, color, groupId, locked, updatedAt }`.

## Next change (proposed PR)

- Rust: a small HTTP server on `127.0.0.1:<port>` started only while the setting is on (candidate
  crate: `tiny_http` or `axum`; **needs the owner's OK** as a new dependency), forwarding each
  request body to the manager window, which runs `planRequest` and applies the action with the
  existing note functions.
- An MCP wrapper (stdio) for assistants that speak MCP, calling the same endpoint.
- Settings → This computer: *Let my AI assistant use my notes* (off), the token with Copy and
  Make a new one (the old one stops working), and the address to paste.
- A log of the last requests (operation, note id, result) without any token or note text.
