import { z } from "zod";
import type { RollMemory } from "./placement";

/**
 * Where a note sat rolled up before it expanded (Memoa 2.0, placement.ts rollUpTo), kept per note in
 * this device's web storage: device-local like note_windows, never synced or backed up, so no
 * database change. Lost storage only means the note rolls up where it is.
 */
const KEY = "memoa.rollMemory.";

const Point = z.object({ x: z.number(), y: z.number() });

const Stored = z.object({ rolled: Point, expanded: Point });

export function loadRollMemory(noteId: string): RollMemory | null {
  try {
    const raw = localStorage.getItem(KEY + noteId);

    if (raw === null) {
      return null;
    }

    const parsed = Stored.safeParse(JSON.parse(raw));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveRollMemory(noteId: string, memory: RollMemory | null) {
  try {
    if (memory) {
      localStorage.setItem(KEY + noteId, JSON.stringify(memory));
    } else {
      localStorage.removeItem(KEY + noteId);
    }
  } catch {
    // Storage full or unavailable: the note just rolls up where it is.
  }
}
