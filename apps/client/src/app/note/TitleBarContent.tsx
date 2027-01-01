import type { ReactNode } from "react";

/**
 * What a note's title bar holds: the buttons and badges before and after the title, and the title.
 * Rolled up (Memoa 2.0.2), only the title is rendered: the buttons and badges are left out of the
 * page altogether, not hidden with a class a style could override, so the bar shows nothing but the
 * title. Double-click and Esc still expand it, and a right-click still opens the title box, because
 * those are handled by the bar itself.
 */
export function TitleBarContent({
  rolled,
  leading,
  title,
  trailing,
}: {
  rolled: boolean;
  leading: ReactNode;
  title: ReactNode;
  trailing: ReactNode;
}) {
  return (
    <>
      {!rolled && leading}
      {title}
      {!rolled && trailing}
    </>
  );
}
