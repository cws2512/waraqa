/**
 * Opens a color input's picker from another control. `showPicker` where the webview has it (WebView2, Android
 * System WebView 99+); a plain click otherwise.
 */
export function openColorPicker(input: HTMLInputElement | null) {
  if (!input) {
    return;
  }

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();

      return;
    } catch {
      // Not allowed here (no user gesture, or an older webview): fall back to a click.
    }
  }

  input.click();
}
