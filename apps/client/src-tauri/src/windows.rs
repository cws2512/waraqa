//! Frameless note windows (label `note-<id>`) and the desktop-wide actions on them.

use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

#[derive(serde::Deserialize)]
pub struct Geometry {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    always_on_top: bool,
    rolled_up: bool,
    minimized: bool,
}

/// Title bar height in logical px (Memoa 2.0.1: 26 → 18); must match TITLE_H in src/app/note/NoteWindow.tsx.
const TITLE_H: f64 = 18.0;

/// A rolled-up note's width in logical px (Memoa 2.0.1: 260 → 182); must match ROLLUP_W in src/app/note/NoteWindow.tsx.
const ROLLUP_W: f64 = 182.0;

/// A rolled-up window's height in logical px: the title bar plus the note's 1px border top and
/// bottom; must match ROLLUP_H in NoteWindow.tsx.
const ROLLUP_H: f64 = TITLE_H + 2.0;

/// Transparent margin (logical px) around the note for its drop shadow; must match SHADOW in
/// NoteWindow.tsx. Saved geometry is the note itself, so the window is this much bigger all round.
pub const SHADOW: f64 = 8.0;

/// The smallest note (logical px), without its shadow margin.
pub const MIN_W: f64 = 160.0;

pub const MIN_H: f64 = 120.0;

/// A minimized note's dot (logical px); must match DOT in NoteWindow.tsx.
const DOT: f64 = 36.0;

const PREFIX: &str = "note-";

/// Serializes open_note: concurrent calls would both miss the existing-window check and open duplicates.
// Async lock: many notes open at once on startup, and waiting callers must not block runtime threads.
static OPEN_LOCK: tauri::async_runtime::Mutex<()> = tauri::async_runtime::Mutex::const_new(());

pub fn show_manager(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();

        let _ = main.show();

        let _ = main.set_focus();
    }
}

fn note_windows(app: &AppHandle) -> Vec<WebviewWindow> {
    let mut list: Vec<_> = app
        .webview_windows()
        .into_iter()
        .filter(|(label, _)| label.starts_with(PREFIX))
        .collect();

    list.sort_by(|a, b| a.0.cmp(&b.0));

    list.into_iter().map(|(_, w)| w).collect()
}

/// Opens (or shows and focuses) the note window, restoring saved physical geometry.
/// `focus: false` (many notes at once, or one that just synced) shows a new window without activating
/// it, so notes don't pass focus around while they load or take the keyboard from another app.
// async on purpose: building a webview window from a sync command deadlocks on Windows (wry#583).
#[tauri::command]
pub async fn open_note(
    app: AppHandle,
    id: String,
    geometry: Option<Geometry>,
    focus: Option<bool>,
) -> Result<(), String> {
    let label = format!("{PREFIX}{id}");

    let _guard = OPEN_LOCK.lock().await;

    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(|e| e.to_string())?;

        window.set_focus().map_err(|e| e.to_string())?;

        return Ok(());
    }

    let window = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title("Note")
        // Tauri's own file drop handling would keep dropped pictures from the page.
        .disable_drag_drop_handler()
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .resizable(true)
        .maximizable(false)
        .min_inner_size(MIN_W + 2.0 * SHADOW, MIN_H + 2.0 * SHADOW)
        .inner_size(260.0 + 2.0 * SHADOW, 240.0 + 2.0 * SHADOW)
        .always_on_top(geometry.as_ref().is_some_and(|g| g.always_on_top))
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;

    // Subclassing has to happen on the thread that owns the window (the event loop).
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        let hwnd = hwnd.0 as isize;

        let app = app.clone();

        let _ = window.run_on_main_thread(move || {
            let on_fit = move |width: bool, height: bool| {
                let _ = app.emit_to(&label, "note:fit", (width, height));
            };

            crate::snap::attach(hwnd, Box::new(on_fit));
        });
    }

    if let Some(g) = &geometry {
        let scale = window.scale_factor().map_err(|e| e.to_string())?;

        let margin = (SHADOW * scale).round() as u32;

        let (x, y) = clamp_to_monitors(&app, g.x, g.y, g.width);

        window
            .set_size(PhysicalSize::new(g.width + 2 * margin, g.height + 2 * margin))
            .map_err(|e| e.to_string())?;

        window
            .set_position(PhysicalPosition::new(x - margin as i32, y - margin as i32))
            .map_err(|e| e.to_string())?;

        // Rolled and minimized states are applied here, not by the page, so they can't race the restore above.
        if g.minimized || g.rolled_up {
            window
                .set_min_size(None::<PhysicalSize<u32>>)
                .map_err(|e| e.to_string())?;

            window.set_resizable(false).map_err(|e| e.to_string())?;

            window
                .set_size(if g.minimized {
                    let dot = (DOT * scale).round() as u32 + 2 * margin;

                    PhysicalSize::new(dot, dot)
                } else {
                    PhysicalSize::new(
                        (ROLLUP_W * scale).round() as u32 + 2 * margin,
                        (ROLLUP_H * scale).round() as u32 + 2 * margin,
                    )
                })
                .map_err(|e| e.to_string())?;
        }
    }

    if focus == Some(false) {
        // Not focusable while it is shown, so showing doesn't activate it; focusable again right after.
        window.set_focusable(false).map_err(|e| e.to_string())?;

        window.show().map_err(|e| e.to_string())?;

        // Windows may put a background app's new window behind the active one: on top and back raises
        // it without activating it.
        if !geometry.is_some_and(|g| g.always_on_top) {
            window.set_always_on_top(true).map_err(|e| e.to_string())?;

            window.set_always_on_top(false).map_err(|e| e.to_string())?;
        }

        return window.set_focusable(true).map_err(|e| e.to_string());
    }

    window.show().map_err(|e| e.to_string())?;

    window.set_focus().map_err(|e| e.to_string())?;

    Ok(())
}

/// Destroys note windows without touching their saved state (used for trash and group switching).
#[tauri::command]
pub fn close_notes(app: AppHandle, ids: Vec<String>) {
    for id in ids {
        if let Some(window) = app.get_webview_window(&format!("{PREFIX}{id}")) {
            let _ = window.destroy();
        }
    }
}

/// "Hide all": hides the windows but keeps them (and their `visible` flag), so they come back as they were.
/// `except` keeps one note up ("Hide other notes").
#[tauri::command]
pub fn hide_notes(app: AppHandle, except: Option<String>) {
    let keep = except.map(|id| format!("{PREFIX}{id}"));

    for window in note_windows(&app) {
        if keep.as_deref() != Some(window.label()) {
            let _ = window.hide();
        }
    }
}

/// "Show all open notes": shows the note windows that are hidden (after Hide all) without opening
/// any note that has no window, and without touching the saved state of any note.
#[tauri::command]
pub fn show_notes(app: AppHandle) {
    for window in note_windows(&app) {
        let _ = window.show();
    }
}

/// Opens a web search for the text in the default browser. The address is built here, so a page
/// can't make the app open anything else.
#[tauri::command]
pub fn search_web(app: AppHandle, text: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    let url = tauri::Url::parse_with_params("https://www.google.com/search", &[("q", text)])
        .map_err(|e| e.to_string())?;

    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Note menu → Send by email / Send to WhatsApp: opens the mail app or WhatsApp with the note's
/// text. Like `search_web`, the address is built here so a page can't open anything else.
#[tauri::command]
pub fn share_to(app: AppHandle, target: String, title: String, text: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    let url = share_url(&target, &title, &text).ok_or("unknown share target")?;

    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

/// Windows refuses longer addresses (INTERNET_MAX_URL_LENGTH is 2083), so long notes are cut.
const MAX_SHARE_URL: usize = 2000;

fn share_url(target: &str, title: &str, text: &str) -> Option<String> {
    let start = match target {
        "email" => format!("mailto:?subject={}&body=", encode(title)),
        "whatsapp" => "https://wa.me/?text=".to_string(),
        _ => return None,
    };

    let body = if target == "whatsapp" && !title.is_empty() {
        format!("{title}\n\n{text}")
    } else {
        text.to_string()
    };

    let mut url = start;

    for c in body.chars() {
        let piece = encode(c.encode_utf8(&mut [0; 4]));

        if url.len() + piece.len() > MAX_SHARE_URL {
            break;
        }

        url.push_str(&piece);
    }

    Some(url)
}

/// Percent-encodes all but unreserved characters (spaces become %20, not `+`: mail apps show `+`).
fn encode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// Rename (F2, or right-click on the title bar): a small window of its own in the middle of the
/// screen, so a small note doesn't squeeze it. It holds the title and the note's color palette, and
/// sends both back with a `note:rename` event (src/app/note/RenameWindow.tsx).
/// Async: on Windows, a window built in a synchronous command never loads its page.
#[tauri::command]
pub async fn open_rename(app: AppHandle, id: String, window_title: String) -> Result<(), String> {
    let label = format!("rename-{id}");

    if let Some(window) = app.get_webview_window(&label) {
        return window.set_focus().map_err(|e| e.to_string());
    }

    // The page reads the note's current title itself: an App URL is a file path, so a #fragment
    // or ?query added here would be escaped into the file name.
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
    .title(window_title)
    .inner_size(360.0, 320.0)
    .center()
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .skip_taskbar(true)
    .always_on_top(true)
    .focused(true)
    .build()
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Fill in and copy (ADR 0024) in a window of its own, since a note can be too small for the form.
/// The text goes straight to the page (src/app/note/FillWindow.tsx) and is stored nowhere.
/// Quick Inbox: one line in a small window of its own in the middle of the screen, on top of
/// other apps (src/app/inbox/InboxWindow.tsx). It never reads the clipboard; the text goes to the
/// manager as an `inbox:capture` event, which saves it. An open one comes back with an empty box.
/// Async: on Windows, a window built in a synchronous command never loads its page.
#[tauri::command]
pub async fn open_inbox(app: AppHandle, window_title: String) -> Result<(), String> {
    const LABEL: &str = "inbox";

    if let Some(window) = app.get_webview_window(LABEL) {
        app.emit_to(LABEL, "inbox:reset", ())
            .map_err(|e| e.to_string())?;

        window.show().map_err(|e| e.to_string())?;

        return window.set_focus().map_err(|e| e.to_string());
    }

    WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html".into()))
        .title(window_title)
        .inner_size(480.0, 120.0)
        .center()
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(true)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_fill(
    app: AppHandle,
    id: String,
    window_title: String,
    text: String,
) -> Result<(), String> {
    let label = format!("fill-{id}");

    if let Some(window) = app.get_webview_window(&label) {
        app.emit_to(&label, "fill:text", text)
            .map_err(|e| e.to_string())?;

        return window.set_focus().map_err(|e| e.to_string());
    }

    let json = serde_json::to_string(&text).map_err(|e| e.to_string())?;

    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .initialization_script(format!("window.__FILL_TEXT__ = {json};"))
        .title(window_title)
        .inner_size(420.0, 480.0)
        .min_inner_size(320.0, 300.0)
        .center()
        .maximizable(false)
        .minimizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(true)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Note info: a message box with no owner window, so Windows centers it on the screen, not on the note.
#[tauri::command]
pub fn show_info(app: AppHandle, title: String, text: String) {
    use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

    app.dialog()
        .message(text)
        .title(title)
        .kind(MessageDialogKind::Info)
        .show(|_| {});
}

/// True when a note window has focus. Visible alone isn't enough: notes covered by another app
/// count as visible, so the toggle hotkey would hide them instead of bringing them up.
#[tauri::command]
pub fn note_focused(app: AppHandle) -> bool {
    note_windows(&app)
        .iter()
        .any(|w| w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false))
}

#[tauri::command]
pub fn bring_notes_to_front(app: AppHandle) {
    for window in note_windows(&app) {
        let _ = window.show();

        let _ = window.set_focus();
    }
}

/// The "next note" hotkey: focuses the visible note after the focused one (creation order, wrapping
/// around), or the first one when no note has focus.
#[tauri::command]
pub fn focus_next_note(app: AppHandle) {
    let visible: Vec<_> = note_windows(&app)
        .into_iter()
        .filter(|w| w.is_visible().unwrap_or(false))
        .collect();

    let focused = visible.iter().position(|w| w.is_focused().unwrap_or(false));

    if let Some(window) = next_index(visible.len(), focused).map(|i| &visible[i]) {
        let _ = window.set_focus();
    }
}

fn next_index(count: usize, focused: Option<usize>) -> Option<usize> {
    if count == 0 {
        return None;
    }

    Some(focused.map_or(0, |i| (i + 1) % count))
}

/// Stacks every note window diagonally from the primary monitor's top-left corner.
#[tauri::command]
pub fn cascade_notes(app: AppHandle) {
    let (ox, oy, scale) = app
        .primary_monitor()
        .ok()
        .flatten()
        .map_or((0, 0, 1.0), |m| {
            (m.position().x, m.position().y, m.scale_factor())
        });

    for (i, window) in note_windows(&app).iter().enumerate() {
        let step = ((40 + 32 * i as i32) as f64 * scale) as i32;

        let _ = window.set_position(PhysicalPosition::new(ox + step, oy + step));

        let _ = window.show();

        let _ = window.set_focus();
    }
}

/// A note's rectangle (the note itself, without the shadow margin), in physical px.
#[derive(serde::Serialize)]
pub struct NoteRect {
    id: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

#[derive(serde::Serialize)]
pub struct Area {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

/// What a grid arrangement works on: the monitor under the mouse (or the primary one), its work
/// area (without the taskbar) and scale, and the note windows shown on it now, by their centers.
/// Closed, hidden and minimized windows are left out; the page leaves out rolled-up and dot notes,
/// whose flags are in the database.
#[derive(serde::Serialize)]
pub struct GridScope {
    monitor: String,
    area: Area,
    scale: f64,
    notes: Vec<NoteRect>,
}

#[tauri::command]
pub fn grid_targets(app: AppHandle) -> Option<GridScope> {
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())?;

    let (mx, my) = (monitor.position().x, monitor.position().y);

    let (mw, mh) = (monitor.size().width as i32, monitor.size().height as i32);

    let work = *monitor.work_area();

    let notes = note_windows(&app)
        .into_iter()
        .filter(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false))
        .filter_map(|w| {
            let pos = w.outer_position().ok()?;

            let size = w.inner_size().ok()?;

            let m = (SHADOW * w.scale_factor().ok()?).round() as i32;

            let (x, y) = (pos.x + m, pos.y + m);

            let (width, height) = (size.width as i32 - 2 * m, size.height as i32 - 2 * m);

            let (cx, cy) = (x + width / 2, y + height / 2);

            let on_monitor = cx >= mx && cx < mx + mw && cy >= my && cy < my + mh;

            (on_monitor && width > 0 && height > 0).then(|| NoteRect {
                id: w.label().trim_start_matches(PREFIX).to_string(),
                x,
                y,
                width: width as u32,
                height: height as u32,
            })
        })
        .collect();

    Some(GridScope {
        monitor: monitor.name().cloned().unwrap_or_default(),
        area: Area {
            x: work.position.x,
            y: work.position.y,
            width: work.size.width,
            height: work.size.height,
        },
        scale: monitor.scale_factor(),
        notes,
    })
}

/// Where place_notes puts one note (the note itself, physical px). `moveOnly` keeps its size, for a
/// rolled-up or dot note.
#[derive(serde::Deserialize)]
pub struct Place {
    id: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    #[serde(default, rename = "moveOnly")]
    move_only: bool,
}

/// Moves and resizes open note windows for the grid arrangement and its Undo. A window that is gone
/// or hidden is skipped, and its id comes back so the page can restore the saved geometry instead.
/// Position first, then size with the margin of the monitor it landed on. Creates no window, so it
/// can be synchronous.
#[tauri::command]
pub fn place_notes(app: AppHandle, places: Vec<Place>) -> Vec<String> {
    let mut skipped = Vec::new();

    let margin = |w: &WebviewWindow| (SHADOW * w.scale_factor().unwrap_or(1.0)).round() as i32;

    for p in places {
        let Some(window) = app.get_webview_window(&format!("{PREFIX}{}", p.id)) else {
            skipped.push(p.id);

            continue;
        };

        if !window.is_visible().unwrap_or(false) {
            skipped.push(p.id);

            continue;
        }

        let (x, y) = clamp_to_monitors(&app, p.x, p.y, p.width);

        let m = margin(&window);

        let _ = window.set_position(PhysicalPosition::new(x - m, y - m));

        if p.move_only {
            continue;
        }

        // Moved onto a monitor of another scale: Windows rescaled it, so read the scale again.
        let scale = window.scale_factor().unwrap_or(1.0);

        let m = margin(&window) as u32;

        let width = p.width.max((MIN_W * scale).round() as u32);

        let height = p.height.max((MIN_H * scale).round() as u32);

        let _ = window.set_size(PhysicalSize::new(width + 2 * m, height + 2 * m));
    }

    skipped
}

/// A rectangle in physical px: x, y, width, height.
type Span = (i32, i32, i32, i32);

/// A monitor's whole screen and its work area (without the taskbar), physical px.
#[derive(Clone, Copy)]
struct MonitorArea {
    bounds: Span,
    work: Span,
}

fn overlap((ax, ay, aw, ah): Span, (bx, by, bw, bh): Span) -> i64 {
    let w = ((ax + aw).min(bx + bw) - ax.max(bx)).max(0) as i64;

    let h = ((ay + ah).min(by + bh) - ay.max(by)).max(0) as i64;

    w * h
}

/// The work area a note belongs to: the monitor holding most of the note (without its shadow
/// margin, which reaches onto the next monitor at a screen's edge), else the one nearest to it, else
/// `fallback` (Windows' own answer, then the primary monitor). Same as pickArea in placement.ts.
fn pick_area(note: Span, monitors: &[MonitorArea], fallback: Option<Span>) -> Option<Span> {
    let best = monitors
        .iter()
        .map(|m| (overlap(note, m.bounds), m))
        .filter(|(o, _)| *o > 0)
        .max_by_key(|(o, _)| *o)
        .map(|(_, m)| m.work);

    if best.is_some() {
        return best;
    }

    let middle = |(x, y, w, h): Span| (x as f64 + w as f64 / 2.0, y as f64 + h as f64 / 2.0);

    let (cx, cy) = middle(note);

    monitors
        .iter()
        .map(|m| {
            let (mx, my) = middle(m.bounds);

            ((mx - cx).hypot(my - cy), m.work)
        })
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, work)| work)
        .or(fallback)
}

fn clamp_axis(value: i32, low: i32, high: i32) -> i32 {
    value.min(high).max(low)
}

/// `(x, y)` for a note of `(width, height)` slid inside `area` as little as needed, lined up with the
/// edge it would cross. Same as keepInside in placement.ts.
fn keep_inside((x, y): (i32, i32), (width, height): (i32, i32), (ax, ay, aw, ah): Span) -> (i32, i32) {
    (
        clamp_axis(x, ax, ax + aw - width),
        clamp_axis(y, ay, ay + ah - height),
    )
}

/// Where a note at `note` goes when it changes to `(width, height)` with its top-right corner held
/// still (Memoa 2.0.2): the right edge and the top stay, then it is kept inside `area` (left when it
/// would cross the left edge, up when it would run below the bottom). Same as anchorTopRight in
/// placement.ts.
fn anchor_top_right((x, y, w, _): Span, (width, height): (i32, i32), area: Span) -> (i32, i32) {
    keep_inside((x + w - width, y), (width, height), area)
}

/// Where the note sat rolled up and where it went when it expanded (physical px, without the
/// shadow margin), so the page can roll it back there (rollMemory.ts).
#[derive(serde::Serialize)]
pub struct Expanded {
    rolled: (i32, i32),
    expanded: (i32, i32),
}

/// Expands a rolled-up note to `width` × `height` (logical px, without the shadow margin) about its
/// top-right corner (Memoa 2.0.2) and inside its monitor's work area, in one go (Memoa 2.0.1). The page used to set the size and then the position
/// in two calls, each handed on to the window thread, from a measurement taken before the window
/// grew; a note rolled up at the screen's right edge could stay partly off the screen. Here size and
/// position are worked out from the window's real outer rectangle and set together, then read back
/// and corrected once if the note still sticks out. A plain (not async) command, so it runs on the
/// thread that owns the window.
#[tauri::command]
pub fn expand_note_inside(window: WebviewWindow, width: f64, height: f64) -> Result<Expanded, String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;

    let m = (SHADOW * scale).round() as i32;

    let pos = window.outer_position().map_err(|e| e.to_string())?;

    let outer = window.outer_size().map_err(|e| e.to_string())?;

    let note: Span = (
        pos.x + m,
        pos.y + m,
        outer.width as i32 - 2 * m,
        outer.height as i32 - 2 * m,
    );

    let area_of = |mon: &tauri::Monitor| MonitorArea {
        bounds: (
            mon.position().x,
            mon.position().y,
            mon.size().width as i32,
            mon.size().height as i32,
        ),
        work: (
            mon.work_area().position.x,
            mon.work_area().position.y,
            mon.work_area().size.width as i32,
            mon.work_area().size.height as i32,
        ),
    };

    let monitors: Vec<MonitorArea> = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(area_of)
        .collect();

    let fallback = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
        .map(|mon| area_of(&mon).work);

    let size = (
        (width * scale).round().max(1.0) as i32,
        (height * scale).round().max(1.0) as i32,
    );

    let Some(area) = pick_area(note, &monitors, fallback) else {
        // No monitor at all: grow about the top-right corner, with nothing to keep it inside.
        let at = (note.0 + note.2 - size.0, note.1);

        set_rect(&window, (at.0 - m, at.1 - m), (size.0 + 2 * m, size.1 + 2 * m))?;

        return Ok(Expanded {
            rolled: (note.0, note.1),
            expanded: at,
        });
    };

    let (x, y) = anchor_top_right(note, size, area);

    set_rect(&window, (x - m, y - m), (size.0 + 2 * m, size.1 + 2 * m))?;

    // Read back what Windows did (a frame or the DPI of another monitor can change it) and put the
    // note inside once more if it still sticks out.
    let mut at = (x, y);

    if let (Ok(p), Ok(s)) = (window.outer_position(), window.outer_size()) {
        let shown = (s.width as i32 - 2 * m, s.height as i32 - 2 * m);

        let fixed = keep_inside((p.x + m, p.y + m), shown, area);

        if fixed != (p.x + m, p.y + m) {
            set_rect(&window, (fixed.0 - m, fixed.1 - m), (s.width as i32, s.height as i32))?;
        }

        at = fixed;
    }

    Ok(Expanded {
        rolled: (note.0, note.1),
        expanded: at,
    })
}

/// Rolls this note window up to its title bar with the note's top-left corner at `(x, y)` (physical
/// px, without the shadow margin), size and place in one step (Memoa 2.0.2). The page works out
/// `(x, y)` about the note's top-right corner (placement.ts rollUpTo); setting the size and then the
/// position in two calls would show the note shrinking toward its left side before it jumps right.
#[tauri::command]
pub fn roll_up_note_at(window: WebviewWindow, x: i32, y: i32) -> Result<(), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;

    let m = (SHADOW * scale).round() as i32;

    let size = (
        (ROLLUP_W * scale).round() as i32 + 2 * m,
        (ROLLUP_H * scale).round() as i32 + 2 * m,
    );

    set_rect(&window, (x - m, y - m), size)
}

/// Moves and sizes a window (physical px, outer rectangle) in one step.
#[cfg(windows)]
fn set_rect(window: &WebviewWindow, (x, y): (i32, i32), (width, height): (i32, i32)) -> Result<(), String> {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    }

    const SWP_NOZORDER: u32 = 0x0004;

    const SWP_NOACTIVATE: u32 = 0x0010;

    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as isize;

    // SAFETY: a plain Win32 call on this live window, from the thread that owns it; not
    // SWP_ASYNCWINDOWPOS, so the window has its new place when this returns.
    let ok = unsafe { SetWindowPos(hwnd, 0, x, y, width, height, SWP_NOZORDER | SWP_NOACTIVATE) };

    if ok == 0 {
        return Err("SetWindowPos failed".into());
    }

    Ok(())
}

#[cfg(not(windows))]
fn set_rect(window: &WebviewWindow, (x, y): (i32, i32), (width, height): (i32, i32)) -> Result<(), String> {
    window
        .set_size(PhysicalSize::new(width.max(1) as u32, height.max(1) as u32))
        .map_err(|e| e.to_string())?;

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())
}

fn clamp_to_monitors(app: &AppHandle, x: i32, y: i32, width: u32) -> (i32, i32) {
    let rect = |m: &tauri::Monitor| {
        (
            m.position().x,
            m.position().y,
            m.size().width,
            m.size().height,
        )
    };

    let monitors: Vec<_> = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(rect)
        .collect();

    let primary = app.primary_monitor().ok().flatten().map(|m| rect(&m));

    clamp(x, y, width, &monitors, primary)
}

type Rect = (i32, i32, u32, u32);

/// Keeps a saved position if the window's title bar is on some monitor, else moves it onto the primary one.
fn clamp(x: i32, y: i32, width: u32, monitors: &[Rect], primary: Option<Rect>) -> (i32, i32) {
    // Probe a point inside the title bar, so the note stays grabbable.
    let (px, py) = (x + (width as i32).min(80), y + 10);

    let visible = monitors.iter().any(|&(mx, my, mw, mh)| {
        px >= mx && px < mx + mw as i32 && py >= my && py < my + mh as i32
    });

    if visible {
        return (x, y);
    }

    match primary {
        Some((mx, my, _, _)) => (mx + 60, my + 60),
        None => (60, 60),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        MAX_SHARE_URL, MonitorArea, ROLLUP_H, ROLLUP_W, TITLE_H, anchor_top_right, clamp, keep_inside, next_index,
        pick_area, share_url,
    };

    #[test]
    fn share_links_encode_text_and_stay_short() {
        assert_eq!(
            share_url("email", "Hi there", "a+b\nسلام").as_deref(),
            Some("mailto:?subject=Hi%20there&body=a%2Bb%0A%D8%B3%D9%84%D8%A7%D9%85")
        );

        assert_eq!(
            share_url("whatsapp", "T", "x").as_deref(),
            Some("https://wa.me/?text=T%0A%0Ax")
        );

        assert_eq!(share_url("ftp", "", ""), None);

        let long = share_url("email", "", &"س".repeat(5000)).unwrap_or_default();

        assert!(long.len() <= MAX_SHARE_URL && long.ends_with("%D8%B3"));
    }

    #[test]
    fn next_note_wraps_and_starts_at_the_first() {
        assert_eq!(next_index(0, None), None);

        assert_eq!(next_index(3, None), Some(0));

        assert_eq!(next_index(3, Some(1)), Some(2));

        assert_eq!(next_index(3, Some(2)), Some(0));
    }

    fn screen(x: i32, scale: f64) -> MonitorArea {
        let (w, h) = ((1920.0 * scale) as i32, (1080.0 * scale) as i32);

        MonitorArea {
            bounds: (x, 0, w, h),
            work: (x, 0, w, h - (40.0 * scale) as i32),
        }
    }

    #[test]
    fn title_and_rolled_sizes_are_the_2_0_1_ones() {
        assert_eq!(TITLE_H, 18.0);

        assert_eq!(ROLLUP_H, 20.0);

        assert_eq!(ROLLUP_W, 182.0);
    }

    #[test]
    fn right_edge_note_expands_inside_at_every_scale() {
        for scale in [1.0, 1.25, 1.5, 2.0] {
            let area = screen(0, scale).work;

            let rolled_w = (182.0 * scale).round() as i32;

            let size = ((260.0 * scale).round() as i32, (240.0 * scale).round() as i32);

            let (x, _) = anchor_top_right((area.2 - rolled_w, 100, rolled_w, 20), size, area);

            assert_eq!(x + size.0, area.2, "scale {scale}");
        }
    }

    /// Memoa 2.0.2: expanding and rolling up hold the top-right corner still, at the left edge, in
    /// the middle and at the right edge, at 100, 125, 150 and 200 %.
    #[test]
    fn expanding_and_rolling_up_keep_the_top_right_corner() {
        for scale in [1.0, 1.25, 1.5, 2.0] {
            let area = screen(0, scale).work;

            let rolled = ((182.0 * scale).round() as i32, (20.0 * scale).round() as i32);

            let size = ((260.0 * scale).round() as i32, (240.0 * scale).round() as i32);

            let y = (100.0 * scale).round() as i32;

            for (where_, x) in [("left", area.0), ("middle", area.2 / 2), ("right", area.2 - rolled.0)] {
                let note = (x, y, rolled.0, rolled.1);

                let (ex, ey) = anchor_top_right(note, size, area);

                assert_eq!(ey, y, "{where_} at {scale}");

                if where_ == "left" {
                    // Widening to the left would leave the screen: it stops at the left edge.
                    assert_eq!(ex, area.0, "{where_} at {scale}");
                } else {
                    assert_eq!(ex + size.0, x + rolled.0, "{where_} at {scale}");
                }

                assert!(ex >= area.0 && ex + size.0 <= area.0 + area.2, "{where_} at {scale}");

                // Rolling up again about the expanded note's top-right corner.
                let (rx, ry) = anchor_top_right((ex, ey, size.0, size.1), rolled, area);

                assert_eq!((rx + rolled.0, ry), (ex + size.0, ey), "{where_} at {scale}");
            }
        }
    }

    #[test]
    fn expanding_near_the_bottom_moves_up() {
        let area = screen(0, 1.0).work;

        let (x, y) = anchor_top_right((900, area.3 - 20, 182, 20), (260, 240), area);

        assert_eq!((x + 260, y + 240), (900 + 182, area.3));
    }

    #[test]
    fn the_check_after_expanding_slides_a_note_back_inside() {
        let area = screen(0, 1.0).work;

        assert_eq!(keep_inside((1920 - 182, 100), (260, 240), area), (1920 - 260, 100));

        assert_eq!(keep_inside((300, 100), (260, 240), area), (300, 100));
    }

    #[test]
    fn picks_the_monitor_holding_the_note_not_its_shadow() {
        let (left, right) = (screen(0, 1.0), screen(1920, 1.0));

        // The note's right edge on the left screen's edge; only its shadow margin is on the right one.
        let note = (1920 - 182, 100, 182, 20);

        assert_eq!(pick_area(note, &[right, left], None), Some(left.work));
    }

    #[test]
    fn picks_the_nearest_monitor_then_the_fallback() {
        let (left, right) = (screen(0, 1.0), screen(1920, 1.0));

        assert_eq!(pick_area((6000, 100, 182, 20), &[left, right], None), Some(right.work));

        assert_eq!(
            pick_area((0, 0, 182, 20), &[], Some(left.work)),
            Some(left.work)
        );

        assert_eq!(pick_area((0, 0, 182, 20), &[], None), None);
    }

    #[test]
    fn expanding_clamps_on_a_monitor_left_of_the_primary() {
        let area = (-1280, 0, 1280, 984);

        assert_eq!(anchor_top_right((-182, 10, 182, 20), (400, 300), area), (-400, 10));

        assert_eq!(anchor_top_right((-1250, 10, 182, 20), (400, 300), area), (-1280, 10));
    }

    const PRIMARY: (i32, i32, u32, u32) = (0, 0, 1920, 1080);

    const LEFT: (i32, i32, u32, u32) = (-1280, 0, 1280, 1024);

    #[test]
    fn keeps_position_on_any_monitor() {
        assert_eq!(
            clamp(100, 100, 260, &[PRIMARY, LEFT], Some(PRIMARY)),
            (100, 100)
        );

        assert_eq!(
            clamp(-900, 50, 260, &[PRIMARY, LEFT], Some(PRIMARY)),
            (-900, 50)
        );
    }

    #[test]
    fn moves_onto_primary_when_monitor_is_gone() {
        assert_eq!(clamp(-900, 50, 260, &[PRIMARY], Some(PRIMARY)), (60, 60));

        assert_eq!(
            clamp(50000, 50000, 260, &[PRIMARY], Some(PRIMARY)),
            (60, 60)
        );
    }

    #[test]
    fn title_bar_mostly_off_the_edge_counts_as_gone() {
        assert_eq!(clamp(1900, 100, 260, &[PRIMARY], Some(PRIMARY)), (60, 60));
    }
}
