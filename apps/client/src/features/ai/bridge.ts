import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { error as logError } from "@tauri-apps/plugin-log";
import { z } from "zod";
import { listGroups } from "../groups/groups";
import { createNote, fromText, listNotes, updateNote, type NotePatch } from "../notes/notes";
import { saveDevice, useSettings } from "../settings/settings";
import { handleAiRequest, type NoteOps } from "./apply";
import { aiReply, parseBody, redact } from "./protocol";

/**
 * Windows: connects the 127.0.0.1 endpoint (src-tauri/src/ai.rs) to the notes. Runs in the manager
 * window, the one that syncs, so a change an assistant makes is saved and synced like any other.
 */

export const Endpoint = z.object({ port: z.number().int(), url: z.string() });

export type Endpoint = z.infer<typeof Endpoint>;

const Incoming = z.object({ id: z.number().int(), body: z.string() });

const ops: NoteOps = {
  list: listNotes,
  create: async ({ title, text, color, groupId }) => {
    const { prefs } = useSettings.getState();

    return createNote({
      title,
      color: color ?? prefs.noteColor,
      font_family: prefs.noteFontFamily,
      font_size: prefs.noteFontSize,
      group_id: groupId,
      ...fromText(text),
    });
  },
  update: async (id, { title, text, color }) => {
    const patch: NotePatch = {};

    if (title !== undefined) {
      patch.title = title;
    }

    if (text !== undefined) {
      Object.assign(patch, fromText(text));
    }

    if (color !== undefined) {
      patch.color = color;
    }

    await updateNote(id, patch);
  },
  trash: (id) => updateNote(id, { trashed_at: Date.now() }),
  groupIds: async () => (await listGroups()).map((g) => g.id),
};

let listening = false;

/** Answers the requests ai.rs forwards. Set up once, in the manager. */
async function listenForRequests() {
  if (listening) {
    return;
  }

  listening = true;

  await listen("ai-request", (e) => {
    const parsed = Incoming.safeParse(e.payload);

    if (!parsed.success) {
      return;
    }

    const { id, body } = parsed.data;

    void (async () => {
      let reply: { status: number; body: string };

      try {
        reply = aiReply(await handleAiRequest(parseBody(body), useSettings.getState().device.aiInterface, ops));
      } catch (err) {
        // Never the body: it can hold note text. redact takes out anything token-like.
        void logError(redact(`AI interface request failed: ${String(err)}`));

        reply = { status: 503, body: JSON.stringify({ ok: false, error: "busy" }) };
      }

      await invoke("ai_respond", { id, status: reply.status, body: reply.body });
    })();
  });
}

/** Starts or stops the endpoint to match Settings; the port it got is kept for next time. */
export async function applyAiInterface(): Promise<Endpoint | null> {
  const { aiInterface } = useSettings.getState().device;

  if (!aiInterface.enabled) {
    await invoke("ai_stop");

    return null;
  }

  await listenForRequests();

  const endpoint = Endpoint.parse(await invoke("ai_start", { port: aiInterface.port }));

  if (endpoint.port !== aiInterface.port) {
    await saveDevice({ aiInterface: { ...aiInterface, port: endpoint.port } });
  }

  return endpoint;
}

export async function currentEndpoint(): Promise<Endpoint | null> {
  return Endpoint.nullable().parse(await invoke("ai_endpoint"));
}

export function copyToken(): Promise<string> {
  return invoke<string>("ai_token");
}

/** A new token: the old one stops working once the endpoint restarts with the new one (right away). */
export async function newToken() {
  await invoke("ai_new_token");

  await applyAiInterface();
}
