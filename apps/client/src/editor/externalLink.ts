import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import type { Key } from "../i18n";
import { isWebUrl, openExternalUrl } from "../lib/externalUrl";
import { isMobile } from "../lib/platform";
import { noteIdOf } from "./noteLink";

/** Space between the popup and its link, and between the popup and the window's sides. */
const GAP = 4;

/** How much of a long address the popup shows. */
const MAX_URL = 72;

/** The web link an event happened on; null for a note link (noteLink.ts opens those) or anything else. */
function linkOf(target: EventTarget | null): { href: string; anchor: Element } | null {
  const anchor = target instanceof Element ? target.closest("a") : null;

  const href = anchor?.getAttribute("href");

  return anchor && href && href.trim() && noteIdOf(href) === null ? { href: href.trim(), anchor } : null;
}

/** A small "Open in browser" popup beside a clicked web link; the note's webview never follows it. */
class LinkPopup {
  private box = document.createElement("div");

  private url = document.createElement("span");

  private open = document.createElement("button");

  private href: string | null = null;

  private anchor: Element | null = null;

  private listeners = new AbortController();

  private text: (key: Key) => string;

  constructor(
    view: EditorView,
    text: (key: Key) => string,
  ) {
    this.text = text;

    const { box, url, open } = this;

    box.className = "link-popup";

    box.setAttribute("role", "dialog");

    box.hidden = true;

    url.className = "link-popup-url";

    url.dir = "ltr";

    open.type = "button";

    open.className = "link-popup-open";

    box.append(url, open);

    document.body.append(box);

    const { signal } = this.listeners;

    // Keeps the cursor and the focus in the note.
    box.addEventListener("mousedown", (event) => event.preventDefault());

    open.addEventListener("click", () => {
      if (this.href) {
        void openExternalUrl(this.href);
      }

      this.close();
    });

    // A click anywhere else closes it; Esc closes it too (NoteWindow's Esc roll-up stands aside for it).
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!box.contains(event.target as Node)) {
          this.close();
        }
      },
      { signal, capture: true },
    );

    document.addEventListener("keydown", (event) => event.key === "Escape" && this.close(), { signal, capture: true });

    document.addEventListener("scroll", () => this.close(), { signal, capture: true });

    window.addEventListener("resize", () => this.close(), { signal });

    view.dom.addEventListener("click", (event) => this.onClick(event), { signal });

    // Middle click would open the link in a new webview tab; keep the note where it is.
    view.dom.addEventListener(
      "auxclick",
      (event) => {
        if (linkOf(event.target)) {
          event.preventDefault();
        }
      },
      { signal },
    );
  }

  destroy() {
    this.close();

    this.box.remove();

    this.listeners.abort();
  }

  private onClick(event: MouseEvent) {
    const link = linkOf(event.target);

    if (!link) {
      return;
    }

    // Never let the webview follow a link itself: a locked note would leave the app for that page.
    event.preventDefault();

    if (!isWebUrl(link.href)) {
      this.show(link, this.text("link.openBlocked"), false);

      return;
    }

    // Desktop: Ctrl+click (Cmd+click on macOS) opens it right away.
    if (!isMobile && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.button === 0) {
      this.close();

      void openExternalUrl(link.href);

      return;
    }

    // Alt+click adds a cursor (multiCursor.ts), Shift+click selects.
    if (event.altKey || event.shiftKey) {
      return;
    }

    this.show(link, link.href, true);
  }

  private show(link: { href: string; anchor: Element }, label: string, openable: boolean) {
    this.href = openable ? link.href : null;

    this.anchor = link.anchor;

    const shown = label.length > MAX_URL ? `${label.slice(0, MAX_URL - 1)}…` : label;

    this.url.textContent = shown;

    this.url.title = label;

    this.open.textContent = this.text("link.openInBrowser");

    this.open.hidden = !openable;

    this.box.hidden = false;

    this.place();
  }

  private place() {
    if (!this.anchor || this.box.hidden) {
      return;
    }

    const rect = this.anchor.getBoundingClientRect();

    const size = this.box.getBoundingClientRect();

    const left = Math.min(Math.max(rect.left, GAP), Math.max(GAP, window.innerWidth - size.width - GAP));

    const below = rect.bottom + GAP;

    const top = below + size.height <= window.innerHeight - GAP ? below : Math.max(GAP, rect.top - size.height - GAP);

    this.box.style.left = `${Math.round(left)}px`;

    this.box.style.top = `${Math.round(top)}px`;
  }

  private close() {
    this.href = null;

    this.anchor = null;

    this.box.hidden = true;
  }
}

/**
 * Web links in a note open in the system browser, never inside the note's own webview: clicking one
 * shows a small "Open in browser" popup (Ctrl/Cmd+click on desktop opens it directly). Only http and
 * https are opened; other schemes are blocked with a short notice. Note links are left to noteLink.ts.
 */
export const ExternalLink = Extension.create<{ text: (key: Key) => string }>({
  name: "externalLink",

  addOptions() {
    return { text: (key) => key };
  },

  addProseMirrorPlugins() {
    return [new Plugin({ view: (view) => new LinkPopup(view, this.options.text) })];
  },
});
