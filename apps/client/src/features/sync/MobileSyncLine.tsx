import { useEffect, useState } from "react";
import { Icon } from "../../lib/Icon";
import { useSettings, useT } from "../settings/settings";
import { syncBanner } from "./resume";
import { resumeSync, useSyncStatus } from "./sync";

/**
 * Android: a thin line under the top bar while a sync takes a moment, takes long, failed, or the last
 * one is a while ago. Quiet otherwise. A tap syncs now (and cuts short a round stuck on a dead
 * connection), the same as pulling the list down (Memoa 2.0.4).
 */
export function MobileSyncLine() {
  const t = useT();

  const lang = useSettings((s) => s.prefs.language);

  const status = useSyncStatus();

  const [now, setNow] = useState(() => Date.now());

  // Ticks only while something could change with time: a running round, or "last synced" growing old.
  useEffect(() => {
    if (status.state === "off") {
      return;
    }

    const timer = setInterval(() => setNow(Date.now()), status.state === "syncing" ? 500 : 30_000);

    return () => clearInterval(timer);
  }, [status.state]);

  // `now` lags by at most a tick: a round that just started shows nothing yet, as intended.
  const banner = syncBanner(status, now);

  if (banner === "none") {
    return null;
  }

  const text =
    banner === "syncing"
      ? t("sync.bar.syncing")
      : banner === "slow"
        ? t("sync.bar.slow")
        : banner === "failed"
          ? t("sync.bar.failed")
          : t("sync.bar.stale", {
              time: new Intl.DateTimeFormat(lang, { timeStyle: "short" }).format(status.lastSyncAt ?? 0),
            });

  const problem = banner === "failed" || banner === "slow";

  return (
    <button
      type="button"
      role="status"
      className={`flex shrink-0 items-center justify-center gap-1.5 border-b px-3 py-1 text-xs ${
        problem ? "border-amber-200 bg-amber-50 text-amber-800" : "border-gray-200 bg-gray-100 text-gray-600"
      }`}
      onClick={resumeSync}
    >
      <Icon
        name={problem ? "warning" : "sync"}
        className={`size-3.5 shrink-0 ${banner === "syncing" ? "animate-spin" : ""}`}
      />

      <span className="truncate">{text}</span>
    </button>
  );
}
