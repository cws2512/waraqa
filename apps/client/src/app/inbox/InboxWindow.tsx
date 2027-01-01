import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listGroups } from "../../features/groups/groups";
import { INBOX_CAPTURE, INBOX_MAX, INBOX_RESET, inboxGroupOf, inboxKey, inboxText } from "../../features/inbox/inbox";
import { useSettings, useT } from "../../features/settings/settings";

/**
 * Quick Inbox (windows.rs open_inbox): type one line, Enter saves it into the Inbox group (the
 * manager does the saving), Esc closes. Enter and Esc belong to the IME while it is composing
 * Korean. The clipboard is never read here; only the user's own Ctrl+V in the box pastes.
 */
export default function InboxWindow() {
  const t = useT();

  const inboxGroupId = useSettings((s) => s.device.inboxGroupId);

  const loaded = useSettings((s) => s.loaded);

  // undefined until the groups have loaded; null = no Inbox group (or it was deleted).
  const [groupName, setGroupName] = useState<string | null | undefined>(undefined);

  const input = useRef<HTMLInputElement>(null);

  // Set once a line is on its way, so a second Enter doesn't save it twice.
  const sending = useRef(false);

  useEffect(() => {
    if (!loaded) {
      return;
    }

    void listGroups().then((groups) => {
      const id = inboxGroupOf(inboxGroupId, groups);

      setGroupName(groups.find((g) => g.id === id)?.name ?? null);
    });
  }, [inboxGroupId, loaded]);

  useEffect(() => {
    // Opened again from the hotkey: an empty box, ready to type.
    const un = listen(INBOX_RESET, () => {
      sending.current = false;

      if (input.current) {
        input.current.value = "";

        input.current.focus();
      }
    });

    return () => void un.then((f) => f());
  }, []);

  useEffect(() => {
    // Leaving an empty box closes it; with text in it, it stays so the line can be finished later.
    const un = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (!focused && !sending.current && !(input.current?.value ?? "").trim()) {
        void getCurrentWindow().close();
      }
    });

    return () => void un.then((f) => f());
  }, []);

  const close = () => void getCurrentWindow().close();

  async function submit() {
    // The box itself, not React state: a composition that ended without its own event still counts.
    const text = inboxText(input.current?.value ?? "");

    if (text === null || sending.current) {
      return;
    }

    sending.current = true;

    await emit(INBOX_CAPTURE, { text });

    close();
  }

  return (
    <div className="flex h-full flex-col justify-center gap-1.5 bg-white px-3 text-start text-gray-900">
      <input
        ref={input}
        autoFocus
        dir="auto"
        maxLength={INBOX_MAX}
        placeholder={t("inbox.placeholder")}
        aria-label={t("inbox.title")}
        className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-sm"
        onKeyDown={(e) => {
          // keyCode 229: WebView2 reports a key the IME takes that way, sometimes without isComposing.
          const action = inboxKey(e.key, e.nativeEvent.isComposing || e.keyCode === 229);

          if (action === "submit") {
            e.preventDefault();

            void submit();
          } else if (action === "close") {
            e.preventDefault();

            close();
          }
        }}
      />

      <p className="truncate text-xs text-gray-500">
        {groupName === undefined
          ? "\u00a0"
          : groupName === null
            ? t("inbox.noGroup")
            : t("inbox.savesTo", { group: groupName })}
      </p>
    </div>
  );
}
