import { describe, expect, it, vi } from "vitest";
import { openColorPicker } from "./colorPicker";

const input = (showPicker?: () => void) => ({ showPicker, click: vi.fn() }) as unknown as HTMLInputElement;

describe("openColorPicker (the toolbar's text color button)", () => {
  it("opens the picker with showPicker", () => {
    const show = vi.fn();

    const el = input(show);

    openColorPicker(el);

    expect(show).toHaveBeenCalledOnce();

    expect(el.click).not.toHaveBeenCalled();
  });

  it("falls back to a click when showPicker is missing or refused", () => {
    const old = input(undefined);

    openColorPicker(old);

    expect(old.click).toHaveBeenCalledOnce();

    const refused = input(() => {
      throw new DOMException("no gesture", "NotAllowedError");
    });

    openColorPicker(refused);

    expect(refused.click).toHaveBeenCalledOnce();
  });

  it("does nothing before the input is mounted", () => {
    expect(() => openColorPicker(null)).not.toThrow();
  });
});
