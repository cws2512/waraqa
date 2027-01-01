//! Google Drive requests for the sync engine (features/sync/driveFetch.ts). They share one client, so
//! its connection stays open between requests: opening a new one takes several round trips, which on
//! slow mobile internet cost more than the request itself.

use std::future::{Future, poll_fn};
use std::pin::pin;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::task::{Poll, Waker};
use std::time::Duration;

use serde::Serialize;
use tauri_plugin_http::reqwest::{self, Client, ClientBuilder, Method, Url, redirect};
use tokio::time::timeout;

/// How long a request may go without an answer, and a download without new data.
const IDLE: Duration = Duration::from_secs(60);

/// An upload gives no progress, so it gets 1 ms more per this many bytes: enough at 200 kbit/s.
const UPLOAD_BYTES_PER_MS: u64 = 25;

/// While a request waits, ping this often and give a ping this long: a phone that changed network is
/// left with a connection that looks open but is dead.
const PING: Duration = Duration::from_secs(15);

/// A bigger body goes over a connection of its own, without pings: on a slow line a ping would wait
/// behind the queued upload until it counts as lost, and end the upload every time.
const PINGED_MAX_BYTES: usize = 100_000;

/// driveFetch.ts tells this from a lost network.
const TIMEOUT: &str = "timeout";

/// driveFetch.ts: the app cut the request short (`drive_interrupt`), not a network problem.
const INTERRUPTED: &str = "interrupted";

#[derive(Default)]
pub struct Drive {
    /// The client requests share; None until the first one, and after a failure.
    client: Mutex<Option<Client>>,
    cut: Cut,
}

/// Ends every request in flight at once. A phone that slept through a request is left waiting on a
/// connection that died meanwhile: without this, the round waits out the time limit (up to a minute)
/// before the app can sync again (Memoa 2.0.4).
#[derive(Default)]
struct Cut {
    /// Goes up by one on every interrupt; a request started under an older value ends.
    epoch: AtomicU64,
    /// The tasks waiting on a request, woken on an interrupt.
    wakers: Mutex<Vec<Waker>>,
}

impl Cut {
    fn interrupt(&self) {
        self.epoch.fetch_add(1, Ordering::SeqCst);

        for waker in std::mem::take(&mut *self.wakers.lock().unwrap()) {
            waker.wake();
        }
    }

    /// Runs `work` until it's done, or until the next interrupt.
    async fn guard<T>(&self, work: impl Future<Output = T>) -> Result<T, String> {
        let start = self.epoch.load(Ordering::SeqCst);

        let mut work = pin!(work);

        poll_fn(|cx| {
            if self.epoch.load(Ordering::SeqCst) != start {
                return Poll::Ready(Err(INTERRUPTED.to_string()));
            }

            if let Poll::Ready(value) = work.as_mut().poll(cx) {
                return Poll::Ready(Ok(value));
            }

            let mut wakers = self.wakers.lock().unwrap();

            if !wakers.iter().any(|w| w.will_wake(cx.waker())) {
                wakers.push(cx.waker().clone());
            }

            drop(wakers);

            // An interrupt between the first check and the push would otherwise go unnoticed.
            if self.epoch.load(Ordering::SeqCst) != start {
                return Poll::Ready(Err(INTERRUPTED.to_string()));
            }

            Poll::Pending
        })
        .await
    }
}

struct Request {
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Reply {
    status: u16,
    headers: Vec<(String, String)>,
    body: String,
}

/// The only hosts a request may go to: Google's Drive API, and (Memoa 2.1, the AI request sheet) its
/// Sheets API. The requests carry the user's access token, so never anything else.
const HOSTS: [&str; 2] = ["www.googleapis.com", "sheets.googleapis.com"];

/// Only Google's APIs: the requests carry the user's access token.
fn allowed(url: &Url) -> bool {
    url.scheme() == "https"
        && url.host_str().is_some_and(|h| HOSTS.contains(&h))
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
}

fn send_limit(idle: Duration, bytes: usize) -> Duration {
    idle + Duration::from_millis(bytes as u64 / UPLOAD_BYTES_PER_MS)
}

/// No read_timeout: it would also run while a big upload is being sent.
fn builder() -> ClientBuilder {
    Client::builder().redirect(redirect::Policy::custom(|attempt| {
        if attempt.previous().len() < 10 && allowed(attempt.url()) {
            attempt.follow()
        } else {
            attempt.stop()
        }
    }))
}

impl Drive {
    fn client(&self) -> reqwest::Result<Client> {
        let mut slot = self.client.lock().unwrap();

        if let Some(client) = slot.as_ref() {
            return Ok(client.clone());
        }

        let client = builder().http2_keep_alive_interval(PING).http2_keep_alive_timeout(PING).build()?;

        *slot = Some(client.clone());

        Ok(client)
    }

    /// The next request opens a new connection, which also picks up a changed VPN or proxy.
    fn reset(&self) {
        *self.client.lock().unwrap() = None;
    }

    /// Ends the requests in flight (they fail with "interrupted"); the next one opens a new connection.
    pub fn interrupt(&self) {
        self.reset();

        self.cut.interrupt();
    }
}

async fn exchange(client: Client, idle: Duration, request: Request) -> Result<Reply, String> {
    let network = |e: reqwest::Error| e.to_string();

    let quiet = |_| TIMEOUT.to_string();

    let method = Method::from_bytes(request.method.as_bytes()).map_err(|e| e.to_string())?;

    let mut builder = client.request(method, request.url);

    for (name, value) in request.headers {
        builder = builder.header(name, value);
    }

    let limit = send_limit(idle, request.body.as_ref().map_or(0, String::len));

    if let Some(body) = request.body {
        builder = builder.body(body);
    }

    let mut res = timeout(limit, builder.send()).await.map_err(quiet)?.map_err(network)?;

    let status = res.status().as_u16();

    let headers = res
        .headers()
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect();

    let mut body = Vec::new();

    // A big download may take minutes on a slow link: the wait starts over whenever data arrives.
    while let Some(chunk) = timeout(idle, res.chunk()).await.map_err(quiet)?.map_err(network)? {
        body.extend_from_slice(&chunk);
    }

    Ok(Reply { status, headers, body: String::from_utf8_lossy(&body).into_owned() })
}

async fn send(drive: &Drive, idle: Duration, request: Request) -> Result<Reply, String> {
    let big = request.body.as_ref().is_some_and(|b| b.len() > PINGED_MAX_BYTES);

    let client = if big { builder().build() } else { drive.client() }.map_err(|e| e.to_string())?;

    let reply = drive.cut.guard(exchange(client, idle, request)).await.and_then(|r| r);

    if reply.is_err() {
        drive.reset();
    }

    reply
}

#[tauri::command]
pub async fn drive_fetch(
    webview: tauri::Webview,
    drive: tauri::State<'_, Drive>,
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
) -> Result<Reply, String> {
    // Only the main window syncs.
    if webview.label() != "main" {
        return Err("forbidden".into());
    }

    fetch(&drive, method, url, headers, body).await
}

/// Android, back from the background: ends requests that were waiting while the phone slept
/// (features/sync/sync.ts `resumeSync`), so the next round starts at once on a fresh connection.
#[tauri::command]
pub fn drive_interrupt(webview: tauri::Webview, drive: tauri::State<'_, Drive>) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("forbidden".into());
    }

    drive.interrupt();

    Ok(())
}

pub async fn fetch(
    drive: &Drive,
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
) -> Result<Reply, String> {
    if !Url::parse(&url).is_ok_and(|u| allowed(&u)) {
        return Err("forbidden".into());
    }

    send(drive, IDLE, Request { method, url, headers, body }).await
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    const MS: fn(u64) -> Duration = Duration::from_millis;

    /// A local server: `serve` gets each connection with its number (from 0) and the count of connections so far.
    fn server(serve: impl Fn(usize, TcpStream) + Send + Sync + 'static) -> (String, Arc<AtomicUsize>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();

        let url = format!("http://{}/", listener.local_addr().unwrap());

        let accepted = Arc::new(AtomicUsize::new(0));

        let count = accepted.clone();

        let serve = Arc::new(serve);

        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let n = count.fetch_add(1, Ordering::SeqCst);

                let serve = serve.clone();

                std::thread::spawn(move || serve(n, stream));
            }
        });

        (url, accepted)
    }

    /// Reads one request, its body too; false when the client hung up.
    fn request(stream: &mut TcpStream) -> bool {
        let mut got = Vec::new();

        let mut buffer = [0u8; 65536];

        loop {
            match stream.read(&mut buffer) {
                Ok(n) if n > 0 => got.extend_from_slice(&buffer[..n]),
                _ => return false,
            }

            let text = String::from_utf8_lossy(&got).to_lowercase();

            if let Some((head, body)) = text.split_once("\r\n\r\n") {
                let length = head
                    .lines()
                    .find_map(|line| line.strip_prefix("content-length: ")?.trim().parse().ok())
                    .unwrap_or(0);

                if body.len() >= length {
                    return true;
                }
            }
        }
    }

    fn get(drive: &Drive, idle: Duration, url: &str) -> Result<Reply, String> {
        let request = Request { method: "GET".into(), url: url.into(), headers: vec![], body: None };

        tauri::async_runtime::block_on(send(drive, idle, request))
    }

    #[test]
    fn allows_only_google_apis_over_https() {
        let ok = |url: &str| allowed(&Url::parse(url).unwrap());

        assert!(ok("https://www.googleapis.com/drive/v3/files"));

        assert!(ok("https://sheets.googleapis.com/v4/spreadsheets/abc/values/requests!A1:N"));

        for url in [
            "http://www.googleapis.com/",
            "http://sheets.googleapis.com/",
            "https://sheets.googleapis.com.evil.com/",
            "https://user@sheets.googleapis.com/",
            "https://sheets.googleapis.com:8443/",
            "https://docs.google.com/spreadsheets/d/abc",
            "https://googleapis.com/",
            "https://evil.sheets.googleapis.com/",
            "https://www.googleapis.com.evil.com/",
            "https://user@www.googleapis.com/",
            "https://www.googleapis.com:8443/",
            "https://example.com/",
        ] {
            assert!(!ok(url), "{url}");
        }
    }

    #[test]
    fn gives_uploads_time_for_their_size() {
        assert_eq!(send_limit(Duration::from_secs(60), 0), Duration::from_secs(60));

        assert_eq!(send_limit(Duration::from_secs(60), 1_000_000), Duration::from_secs(100));
    }

    #[test]
    fn reuses_the_connection() {
        let (url, accepted) = server(|_, mut stream| {
            while request(&mut stream) {
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nX-Test: yes\r\n\r\nok");
            }
        });

        let drive = Drive::default();

        for _ in 0..2 {
            let reply = get(&drive, MS(2000), &url).unwrap();

            assert_eq!((reply.status, reply.body.as_str()), (200, "ok"));

            assert!(reply.headers.contains(&("x-test".into(), "yes".into())));
        }

        assert_eq!(accepted.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn sends_a_big_upload_over_its_own_connection() {
        let (url, accepted) = server(|_, mut stream| {
            while request(&mut stream) {
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
            }
        });

        let drive = Drive::default();

        let sent = |bytes: usize| {
            let request =
                Request { method: "PUT".into(), url: url.clone(), headers: vec![], body: Some("x".repeat(bytes)) };

            tauri::async_runtime::block_on(send(&drive, MS(2000), request)).unwrap();

            accepted.load(Ordering::SeqCst)
        };

        assert_eq!(sent(10), 1);

        assert_eq!(sent(PINGED_MAX_BYTES + 1), 2);

        // The shared one is still there for the next small request.
        assert_eq!(sent(10), 2);
    }

    #[test]
    fn recovers_after_a_dropped_connection() {
        let (url, _) = server(|n, mut stream| {
            if request(&mut stream) && n > 0 {
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
            }
        });

        let drive = Drive::default();

        assert!(get(&drive, MS(2000), &url).is_err());

        assert_eq!(get(&drive, MS(2000), &url).unwrap().status, 200);
    }

    #[test]
    fn a_stalled_connection_is_not_used_again() {
        let (url, accepted) = server(|n, mut stream| {
            // The first connection goes dead after one reply, as when a phone changes network.
            let mut replies = 0;

            while request(&mut stream) {
                if n == 0 && replies == 1 {
                    std::thread::sleep(MS(3000));

                    return;
                }

                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");

                replies += 1;
            }
        });

        let drive = Drive::default();

        assert!(get(&drive, MS(300), &url).is_ok());

        assert_eq!(get(&drive, MS(300), &url).unwrap_err(), TIMEOUT);

        assert!(get(&drive, MS(300), &url).is_ok());

        assert_eq!(accepted.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn gives_up_on_a_stalled_reply() {
        let (silent, _) = server(|_, mut stream| {
            request(&mut stream);

            std::thread::sleep(MS(3000));
        });

        assert_eq!(get(&Drive::default(), MS(300), &silent).unwrap_err(), TIMEOUT);

        let (halfway, _) = server(|_, mut stream| {
            request(&mut stream);

            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nhalf");

            std::thread::sleep(MS(3000));
        });

        assert_eq!(get(&Drive::default(), MS(300), &halfway).unwrap_err(), TIMEOUT);
    }

    #[test]
    fn an_interrupt_ends_a_waiting_request() {
        let (silent, _) = server(|_, mut stream| {
            request(&mut stream);

            std::thread::sleep(MS(5000));
        });

        let drive = Arc::new(Drive::default());

        let cutter = drive.clone();

        std::thread::spawn(move || {
            std::thread::sleep(MS(300));

            cutter.interrupt();
        });

        let started = std::time::Instant::now();

        assert_eq!(get(&drive, MS(10_000), &silent).unwrap_err(), INTERRUPTED);

        assert!(started.elapsed() < MS(3000));

        // Only requests already in flight end: the next one runs as usual.
        let (ok, _) = server(|_, mut stream| {
            while request(&mut stream) {
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
            }
        });

        assert_eq!(get(&drive, MS(2000), &ok).unwrap().status, 200);
    }

    #[test]
    fn keeps_a_slow_download_going() {
        let (url, _) = server(|_, mut stream| {
            request(&mut stream);

            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\n");

            for _ in 0..10 {
                std::thread::sleep(MS(200));

                let _ = stream.write_all(b"x");
            }
        });

        // Takes twice as long as the limit in all, but never goes quiet that long.
        assert_eq!(get(&Drive::default(), MS(1000), &url).unwrap().body, "xxxxxxxxxx");
    }
}
