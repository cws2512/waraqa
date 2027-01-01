//! Opening a web address from a note in the system browser. Only http and https pass: a note's text
//! or a pasted link can't make the app open a `javascript:`, `file:` or local address.

use tauri::AppHandle;

/// The address as a URL string when it is http or https and has a host; None for anything else.
fn web_url(raw: &str) -> Option<String> {
    let url = tauri::Url::parse(raw.trim()).ok()?;

    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
        return None;
    }

    Some(url.to_string())
}

/// Opens an http(s) address in the default browser (editor/externalLink.ts). Shared by desktop and
/// Android: tauri-plugin-opener hands it to the system browser on both.
#[tauri::command]
pub fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    let url = web_url(&url).ok_or("only http and https addresses open in the browser")?;

    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::web_url;

    #[test]
    fn opens_only_web_addresses() {
        assert_eq!(
            web_url(" https://example.com/a?b=1 ").as_deref(),
            Some("https://example.com/a?b=1")
        );

        assert_eq!(
            web_url("http://example.com").as_deref(),
            Some("http://example.com/")
        );
    }

    #[test]
    fn refuses_other_schemes_and_local_paths() {
        for bad in [
            "javascript:alert(1)",
            "file:///C:/Windows/System32/calc.exe",
            "C:\\Windows\\System32\\calc.exe",
            "\\\\server\\share\\file.txt",
            "data:text/html,<script>alert(1)</script>",
            "mailto:someone@example.com",
            "waraqa://note/abc",
            "https://",
            "",
        ] {
            assert_eq!(web_url(bad), None, "{bad}");
        }
    }
}
