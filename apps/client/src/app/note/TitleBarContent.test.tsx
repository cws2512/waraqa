import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TitleBarContent } from "./TitleBarContent";

// Memoa 2.0.2: a rolled-up note's title bar shows the title and nothing else.

const bar = (rolled: boolean) =>
  renderToStaticMarkup(
    <TitleBarContent
      rolled={rolled}
      leading={
        <>
          <button type="button" aria-label="Menu">
            <svg />
          </button>
          <button type="button" aria-label="New note">
            +
          </button>
        </>
      }
      title={<span>Shopping</span>}
      trailing={
        <>
          <span className="badge">2/5</span>
          <button type="button" aria-label="Close">
            x
          </button>
        </>
      }
    />,
  );

describe("the title bar", () => {
  it("shows every button and badge while the note is expanded", () => {
    const html = bar(false);

    expect(html.match(/<button/g)).toHaveLength(3);

    expect(html).toContain("badge");
  });

  it("holds only the title when the note is rolled up: no button, icon or badge in the page", () => {
    expect(bar(true)).toBe("<span>Shopping</span>");
  });
});
