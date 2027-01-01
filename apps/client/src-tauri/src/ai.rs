//! "Let my AI assistant use my notes" (Memoa 2.0.4, docs/ai-interface.md): a small HTTP endpoint on
//! `127.0.0.1` only, for an assistant that runs on this PC. Off until the user turns it on in Settings.
//!
//! Rust carries requests and checks who may send them: the address (loopback only), the `Host` header
//! (so a web page can't reach it by pointing a domain name at 127.0.0.1), no browser `Origin`, and the
//! Bearer token (compared in constant time, never logged). The request itself goes to the manager
//! window, whose `features/ai` code applies `protocol.ts`'s rules with the app's usual note functions
//! and sends the answer back through `ai_respond`.
//!
//! No new dependency: std's TcpListener, as the Google sign-in's loopback redirect already uses.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{Sender, channel};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use keyring_core::Entry;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Webview};

/// Where the token is kept (Windows Credential Manager); debug builds keep their own.
#[cfg(not(debug_assertions))]
const SERVICE: &str = "Waraqa AI interface";

#[cfg(debug_assertions)]
const SERVICE: &str = "Waraqa AI interface (dev)";

/// The one route: a JSON request as in protocol.ts `AiRequest`.
pub const PATH: &str = "/v1/request";

/// Headers bigger than this are refused.
const MAX_HEAD: usize = 16 * 1024;

/// 100 000 characters of text (protocol.ts MAX_TEXT) in UTF-8, with room for JSON escapes.
const MAX_BODY: usize = 1024 * 1024;

/// A client that sends nothing for this long is dropped.
const READ_TIMEOUT: Duration = Duration::from_secs(5);

/// How long the manager window may take to answer.
const ANSWER_TIMEOUT: Duration = Duration::from_secs(15);

/// The event the manager window listens to (features/ai/bridge.ts).
const EVENT: &str = "ai-request";

/// A wrong token waits this long, so guessing is slow (the token has 256 random bits anyway).
const WRONG_TOKEN_DELAY: Duration = Duration::from_millis(300);

type Answer = (u16, String);

#[derive(Default)]
pub struct Ai {
    running: Mutex<Option<Running>>,
    pending: Arc<Mutex<HashMap<u64, Sender<Answer>>>>,
    next: Arc<AtomicU64>,
}

struct Running {
    port: u16,
    token: String,
    stop: Arc<AtomicBool>,
}

#[derive(Serialize)]
pub struct Endpoint {
    port: u16,
    url: String,
}

#[derive(Clone, Serialize)]
struct Incoming {
    id: u64,
    body: String,
}

/// A request as read off the socket.
#[derive(Debug, PartialEq)]
struct Request {
    method: String,
    path: String,
    headers: Vec<(String, String)>,
    body: String,
}

impl Request {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|(k, _)| k == name).map(|(_, v)| v.as_str())
    }
}

/// Why a request is answered without reaching the app.
#[derive(Debug, PartialEq)]
enum Refusal {
    BadRequest,
    TooLarge,
    LengthRequired,
    Forbidden,
    Unauthorized,
    NoRoute,
    Method,
}

impl Refusal {
    fn answer(&self) -> Answer {
        let (status, error) = match self {
            Refusal::BadRequest => (400, "invalid"),
            Refusal::TooLarge => (413, "too_large"),
            Refusal::LengthRequired => (411, "invalid"),
            Refusal::Forbidden => (403, "forbidden"),
            Refusal::Unauthorized => (401, "unauthorized"),
            Refusal::NoRoute => (404, "no_route"),
            Refusal::Method => (405, "method_not_allowed"),
        };

        (status, serde_json::json!({ "ok": false, "error": error }).to_string())
    }
}

fn token_entry() -> Result<Entry, String> {
    Entry::new(SERVICE, "token").map_err(|e| e.to_string())
}

/// 32 random bytes as hex: easy to copy, nothing to escape.
fn new_token() -> String {
    crate::crypto::random::<32>().iter().map(|b| format!("{b:02x}")).collect()
}

fn load_token() -> Result<Option<String>, String> {
    match token_entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring_core::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn save_token(token: &str) -> Result<(), String> {
    token_entry()?.set_password(token).map_err(|e| e.to_string())
}

/// The token, made the first time.
fn token() -> Result<String, String> {
    if let Some(token) = load_token()? {
        return Ok(token);
    }

    let token = new_token();

    save_token(&token)?;

    Ok(token)
}

/// Compares without stopping at the first difference (protocol.ts `tokenMatches` does the same).
fn token_matches(given: &str, expected: &str) -> bool {
    if expected.is_empty() {
        return false;
    }

    let (given, expected) = (given.as_bytes(), expected.as_bytes());

    let mut diff = given.len() ^ expected.len();

    for (i, e) in expected.iter().enumerate() {
        diff |= (given.get(i).copied().unwrap_or(0) ^ e) as usize;
    }

    diff == 0
}

/// `Host` must name this endpoint itself: a web page that points its own domain at 127.0.0.1 (DNS
/// rebinding) sends its domain here, and is refused.
fn host_ok(host: Option<&str>, port: u16) -> bool {
    host.is_some_and(|h| h == format!("127.0.0.1:{port}") || h == format!("localhost:{port}"))
}

/// Reads one request: the head up to MAX_HEAD, then a body of exactly Content-Length bytes.
fn read_request(stream: &mut impl Read) -> Result<Request, Refusal> {
    let mut got = Vec::new();

    let mut buffer = [0u8; 8192];

    let head_end = loop {
        if let Some(i) = got.windows(4).position(|w| w == b"\r\n\r\n") {
            break i;
        }

        if got.len() > MAX_HEAD {
            return Err(Refusal::TooLarge);
        }

        match stream.read(&mut buffer) {
            Ok(n) if n > 0 => got.extend_from_slice(&buffer[..n]),
            _ => return Err(Refusal::BadRequest),
        }
    };

    let head = std::str::from_utf8(&got[..head_end]).map_err(|_| Refusal::BadRequest)?;

    let mut lines = head.split("\r\n");

    let mut first = lines.next().unwrap_or_default().split(' ');

    let (Some(method), Some(path), Some(version)) = (first.next(), first.next(), first.next()) else {
        return Err(Refusal::BadRequest);
    };

    if !version.starts_with("HTTP/1.") {
        return Err(Refusal::BadRequest);
    }

    let mut headers = Vec::new();

    for line in lines {
        let (name, value) = line.split_once(':').ok_or(Refusal::BadRequest)?;

        headers.push((name.trim().to_ascii_lowercase(), value.trim().to_string()));
    }

    let mut request =
        Request { method: method.to_string(), path: path.to_string(), headers, body: String::new() };

    if request.header("transfer-encoding").is_some() {
        return Err(Refusal::LengthRequired);
    }

    let length: usize = match request.header("content-length") {
        Some(v) => v.parse().map_err(|_| Refusal::BadRequest)?,
        None => 0,
    };

    if length > MAX_BODY {
        return Err(Refusal::TooLarge);
    }

    let mut body = got[head_end + 4..].to_vec();

    while body.len() < length {
        match stream.read(&mut buffer) {
            Ok(n) if n > 0 => body.extend_from_slice(&buffer[..n]),
            _ => return Err(Refusal::BadRequest),
        }
    }

    body.truncate(length);

    request.body = String::from_utf8(body).map_err(|_| Refusal::BadRequest)?;

    Ok(request)
}

/// Everything Rust checks before the app sees a request.
fn admit(request: &Request, port: u16, token: &str) -> Result<(), Refusal> {
    // A browser always sends Origin with a cross-site POST: no web page may use the endpoint.
    if request.header("origin").is_some() || !host_ok(request.header("host"), port) {
        return Err(Refusal::Forbidden);
    }

    let presented = request
        .header("authorization")
        .and_then(|v| v.strip_prefix("Bearer "))
        .unwrap_or_default();

    if !token_matches(presented.trim(), token) {
        return Err(Refusal::Unauthorized);
    }

    if request.path != PATH {
        return Err(Refusal::NoRoute);
    }

    if request.method != "POST" {
        return Err(Refusal::Method);
    }

    Ok(())
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        409 => "Conflict",
        411 => "Length Required",
        413 => "Payload Too Large",
        422 => "Unprocessable Content",
        423 => "Locked",
        503 => "Service Unavailable",
        _ => "Error",
    }
}

fn write_answer(stream: &mut impl Write, (status, body): Answer) {
    let unauthorized = if status == 401 { "WWW-Authenticate: Bearer\r\n" } else { "" };

    let _ = write!(
        stream,
        "HTTP/1.1 {status} {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\n{unauthorized}Connection: close\r\n\r\n{body}",
        reason(status),
        body.len()
    );
}

/// Sends the request to the manager window and waits for its answer.
type Forward = dyn Fn(String) -> Answer + Send + Sync;

fn serve(mut stream: TcpStream, port: u16, token: &str, forward: &Forward) {
    // Bound to 127.0.0.1 already; checked again, as this is what keeps other computers out.
    if !stream.peer_addr().is_ok_and(|a| a.ip().is_loopback()) {
        return;
    }

    let _ = stream.set_read_timeout(Some(READ_TIMEOUT));

    let answer = match read_request(&mut stream).and_then(|r| admit(&r, port, token).map(|()| r)) {
        Ok(request) => forward(request.body),
        Err(refusal) => {
            if refusal == Refusal::Unauthorized {
                std::thread::sleep(WRONG_TOKEN_DELAY);
            }

            refusal.answer()
        }
    };

    write_answer(&mut stream, answer);
}

/// Binds 127.0.0.1 only: `port` 0 picks a free one; a port that's taken falls back to a free one.
fn bind(port: u16) -> std::io::Result<TcpListener> {
    let loopback = |p| SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), p);

    TcpListener::bind(loopback(port)).or_else(|_| TcpListener::bind(loopback(0)))
}

/// Accepts connections until `stop`; each one gets a thread of its own (an assistant sends few).
fn accept_loop(listener: TcpListener, stop: Arc<AtomicBool>, token: String, forward: Arc<Forward>) {
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);

    if listener.set_nonblocking(true).is_err() {
        return;
    }

    let token = Arc::new(token);

    while !stop.load(Ordering::SeqCst) {
        match listener.accept() {
            Ok((stream, _)) => {
                let _ = stream.set_nonblocking(false);

                let (token, forward) = (token.clone(), forward.clone());

                std::thread::spawn(move || serve(stream, port, &token, &*forward));
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(50)),
            Err(e) => {
                log::warn!("AI interface: accept failed: {e}");

                std::thread::sleep(Duration::from_millis(200));
            }
        }
    }
}

impl Ai {
    fn stop(&self) {
        if let Some(running) = self.running.lock().unwrap().take() {
            running.stop.store(true, Ordering::SeqCst);
        }
    }

    /// Starts listening with `forward`; the port actually bound.
    fn start(&self, port: u16, token: String, forward: Arc<Forward>) -> Result<u16, String> {
        // Already listening there with this token: nothing to do (a restart could lose the port).
        if let Some(running) = self.running.lock().unwrap().as_ref()
            && (port == 0 || port == running.port)
            && running.token == token
        {
            return Ok(running.port);
        }

        self.stop();

        let listener = bind(port).map_err(|e| e.to_string())?;

        let bound = listener.local_addr().map_err(|e| e.to_string())?;

        if !bound.ip().is_loopback() {
            return Err("not loopback".into());
        }

        let stop = Arc::new(AtomicBool::new(false));

        let flag = stop.clone();

        std::thread::spawn({
            let token = token.clone();

            move || accept_loop(listener, flag, token, forward)
        });

        *self.running.lock().unwrap() = Some(Running { port: bound.port(), token, stop });

        Ok(bound.port())
    }
}

fn main_only(webview: &Webview) -> Result<(), String> {
    if webview.label() != "main" { Err("forbidden".into()) } else { Ok(()) }
}

fn endpoint(port: u16) -> Endpoint {
    Endpoint { port, url: format!("http://127.0.0.1:{port}{PATH}") }
}

/// Turns the endpoint on (Settings, or at start when it was left on). `port` 0 picks a free one.
#[tauri::command]
pub fn ai_start(app: AppHandle, webview: Webview, ai: tauri::State<'_, Ai>, port: u16) -> Result<Endpoint, String> {
    main_only(&webview)?;

    let pending = ai.pending.clone();

    let next = ai.next.clone();

    let forward: Arc<Forward> = Arc::new(move |body: String| {
        let id = next.fetch_add(1, Ordering::SeqCst);

        let (send, receive) = channel();

        pending.lock().unwrap().insert(id, send);

        let answer = if app.emit_to("main", EVENT, Incoming { id, body }).is_ok() {
            receive.recv_timeout(ANSWER_TIMEOUT).ok()
        } else {
            None
        };

        pending.lock().unwrap().remove(&id);

        answer.unwrap_or_else(|| (503, serde_json::json!({ "ok": false, "error": "busy" }).to_string()))
    });

    let port = ai.start(port, token()?, forward)?;

    Ok(endpoint(port))
}

#[tauri::command]
pub fn ai_stop(webview: Webview, ai: tauri::State<'_, Ai>) -> Result<(), String> {
    main_only(&webview)?;

    ai.stop();

    Ok(())
}

/// Where the endpoint listens now, or null while it's off.
#[tauri::command]
pub fn ai_endpoint(webview: Webview, ai: tauri::State<'_, Ai>) -> Result<Option<Endpoint>, String> {
    main_only(&webview)?;

    Ok(ai.running.lock().unwrap().as_ref().map(|r| endpoint(r.port)))
}

/// The token, for Settings' Copy button only (never logged, never sent anywhere else).
#[tauri::command]
pub fn ai_token(webview: Webview) -> Result<String, String> {
    main_only(&webview)?;

    token()
}

/// A new token; the old one stops working at once (the endpoint restarts with the new one).
#[tauri::command]
pub fn ai_new_token(webview: Webview) -> Result<(), String> {
    main_only(&webview)?;

    save_token(&new_token())
}

/// The manager window's answer to request `id` (features/ai/bridge.ts).
#[tauri::command]
pub fn ai_respond(webview: Webview, ai: tauri::State<'_, Ai>, id: u64, status: u16, body: String) -> Result<(), String> {
    main_only(&webview)?;

    if let Some(send) = ai.pending.lock().unwrap().remove(&id) {
        let _ = send.send((status, body));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    fn raw(text: &str) -> Result<Request, Refusal> {
        read_request(&mut text.as_bytes())
    }

    fn post(port: u16, token: &str, body: &str) -> String {
        format!(
            "POST {PATH} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        )
    }

    #[test]
    fn reads_a_request_with_its_body() {
        let request = raw(&post(5000, TOKEN, r#"{"op":"list"}"#)).unwrap();

        assert_eq!((request.method.as_str(), request.path.as_str()), ("POST", PATH));

        assert_eq!(request.header("host"), Some("127.0.0.1:5000"));

        assert_eq!(request.body, r#"{"op":"list"}"#);

        assert_eq!(admit(&request, 5000, TOKEN), Ok(()));
    }

    #[test]
    fn refuses_a_wrong_or_missing_token() {
        let wrong = raw(&post(5000, "nope", "{}")).unwrap();

        assert_eq!(admit(&wrong, 5000, TOKEN), Err(Refusal::Unauthorized));

        let missing = raw(&format!("POST {PATH} HTTP/1.1\r\nHost: 127.0.0.1:5000\r\n\r\n")).unwrap();

        assert_eq!(admit(&missing, 5000, TOKEN), Err(Refusal::Unauthorized));

        // No token made yet never lets anything in.
        assert_eq!(admit(&raw(&post(5000, "", "{}")).unwrap(), 5000, ""), Err(Refusal::Unauthorized));
    }

    #[test]
    fn refuses_web_pages() {
        // A page that points its own domain at 127.0.0.1.
        let rebinding = raw(&post(5000, TOKEN, "{}").replace("Host: 127.0.0.1:5000", "Host: evil.example:5000")).unwrap();

        assert_eq!(admit(&rebinding, 5000, TOKEN), Err(Refusal::Forbidden));

        let from_a_page =
            raw(&post(5000, TOKEN, "{}").replace("Content-Type", "Origin: https://evil.example\r\nContent-Type")).unwrap();

        assert_eq!(admit(&from_a_page, 5000, TOKEN), Err(Refusal::Forbidden));

        // Another port's endpoint is someone else's.
        assert_eq!(admit(&raw(&post(5001, TOKEN, "{}")).unwrap(), 5000, TOKEN), Err(Refusal::Forbidden));
    }

    #[test]
    fn has_one_route_for_posts() {
        let other = raw(&post(5000, TOKEN, "{}").replace(PATH, "/v1/other")).unwrap();

        assert_eq!(admit(&other, 5000, TOKEN), Err(Refusal::NoRoute));

        let get = raw(&format!("GET {PATH} HTTP/1.1\r\nHost: 127.0.0.1:5000\r\nAuthorization: Bearer {TOKEN}\r\n\r\n")).unwrap();

        assert_eq!(admit(&get, 5000, TOKEN), Err(Refusal::Method));
    }

    #[test]
    fn refuses_oversized_and_chunked_requests() {
        let big = format!("POST {PATH} HTTP/1.1\r\nHost: 127.0.0.1:1\r\nContent-Length: {}\r\n\r\n", MAX_BODY + 1);

        assert_eq!(raw(&big), Err(Refusal::TooLarge));

        let chunked = format!("POST {PATH} HTTP/1.1\r\nHost: 127.0.0.1:1\r\nTransfer-Encoding: chunked\r\n\r\n");

        assert_eq!(raw(&chunked), Err(Refusal::LengthRequired));

        assert_eq!(raw(&format!("{}\r\n\r\n", "X".repeat(MAX_HEAD + 10))), Err(Refusal::BadRequest));

        assert_eq!(raw("garbage"), Err(Refusal::BadRequest));
    }

    #[test]
    fn answers_refusals_in_protocol_shape() {
        let (status, body) = Refusal::Unauthorized.answer();

        assert_eq!(status, 401);

        assert_eq!(body, r#"{"error":"unauthorized","ok":false}"#);
    }

    #[test]
    fn compares_tokens_fully() {
        assert!(token_matches(TOKEN, TOKEN));

        assert!(!token_matches(&TOKEN[..63], TOKEN));

        assert!(!token_matches(&format!("{TOKEN}0"), TOKEN));

        assert!(!token_matches("", ""));

        assert_eq!(new_token().len(), 64);

        assert_ne!(new_token(), new_token());
    }

    /// Sends `text` to the endpoint and returns the whole reply.
    fn exchange(port: u16, text: &str) -> String {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();

        stream.write_all(text.as_bytes()).unwrap();

        let mut reply = String::new();

        stream.read_to_string(&mut reply).unwrap();

        reply
    }

    #[test]
    fn listens_on_loopback_and_forwards_admitted_requests() {
        let ai = Ai::default();

        let forward: Arc<Forward> = Arc::new(|body: String| (200, format!(r#"{{"ok":true,"echo":{body}}}"#)));

        let port = ai.start(0, TOKEN.into(), forward).unwrap();

        let listening = ai.running.lock().unwrap().as_ref().map(|r| r.port);

        assert_eq!(listening, Some(port));

        // Starting again with the same token keeps the same listener.
        assert_eq!(ai.start(port, TOKEN.into(), Arc::new(|_| (500, String::new()))).unwrap(), port);

        let ok = exchange(port, &post(port, TOKEN, r#"{"op":"list"}"#));

        assert!(ok.starts_with("HTTP/1.1 200 OK\r\n"), "{ok}");

        assert!(ok.ends_with(r#"{"ok":true,"echo":{"op":"list"}}"#), "{ok}");

        let refused = exchange(port, &post(port, "wrong", "{}"));

        assert!(refused.starts_with("HTTP/1.1 401 Unauthorized\r\n"), "{refused}");

        // The token never comes back in an answer.
        assert!(!refused.contains(TOKEN));

        ai.stop();

        // Stopped: the listener closes within its next poll.
        std::thread::sleep(Duration::from_millis(300));

        assert!(TcpStream::connect(("127.0.0.1", port)).is_err());
    }

    #[test]
    fn binds_only_the_loopback_address() {
        let listener = bind(0).unwrap();

        assert_eq!(listener.local_addr().unwrap().ip(), IpAddr::V4(Ipv4Addr::LOCALHOST));

        // A port that's taken falls back to a free one.
        let taken = listener.local_addr().unwrap().port();

        let other = bind(taken).unwrap();

        assert_ne!(other.local_addr().unwrap().port(), taken);
    }
}
