import { invoke } from "@tauri-apps/api/core";

/** True for an http(s) web address with a host; anything else (javascript:, file:, a local path) is refused. */
export function isWebUrl(href: string): boolean {
  try {
    const url = new URL(href.trim());

    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

/** Opens a web address in the system browser (src-tauri/src/links.rs opens http/https only). */
export async function openExternalUrl(href: string): Promise<void> {
  const url = href.trim();

  if (!isWebUrl(url)) {
    return;
  }

  await invoke("open_external_url", { url });
}
