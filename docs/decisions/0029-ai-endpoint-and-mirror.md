# 0029 · AI access: a 127.0.0.1 endpoint, and a Drive mirror folder

Status: accepted (Memoa 2.0.4)

## Context
The owner wants AI assistants to use the notes: one running on the Windows PC, and cloud assistants
that can reach neither this PC's 127.0.0.1 nor the app's hidden `appDataFolder`.
The rules for requests were already in `features/ai/protocol.ts` (Memoa 2.0). CLAUDE.md §12 asks
before adding a dependency.

## Decision
- **Endpoint (Windows):** `src-tauri/src/ai.rs` serves `POST /v1/request` with std's `TcpListener`,
  bound to 127.0.0.1 only, no new crate. Off by default; a random token in Credential Manager; `Host`
  must be the endpoint itself and any `Origin` is refused, so web pages (DNS rebinding, cross-site
  posts) can't use it. The manager window answers with `protocol.ts` and the usual note functions.
- **Mirror (both platforms):** a one-way copy, `Memoa_AI_Bridge/notes.json` + `README.txt`, in the
  user's ordinary Drive, with the `drive.file` scope (only files the app made). On by default at the
  owner's request, one checkbox to turn it off, completely apart from sync. **Changed in Memoa
  2.1.1** ([ADR 0030](0030-ai-off-by-default-and-approval.md)): off by default, turned on only after
  a consent step, for the public release.

## Consequences
- A new scope means signing in once more for the mirror; until then it says so and sync goes on.
  `include_granted_scopes=true` keeps earlier grants.
- The mirror is plain text in Drive: with E2EE on it waits for an explicit go-ahead.
- The endpoint's HTTP parsing is ours (small, tested); only one route and `Content-Length` bodies.
