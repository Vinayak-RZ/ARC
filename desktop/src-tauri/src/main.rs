//! Arc's desktop shell: one window around the local Arc server.
//!
//! The shell starts `electrical-engineer ui` on a free loopback port with a random token, and gives
//! the same token to its own window. The server serves Workspaces only to requests with that token.
//! The page can ask for one native thing, the folder picker. Files are read and written by the
//! server, which stays inside the folder the student picked.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::webview::NewWindowResponse;
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const START_TIMEOUT: Duration = Duration::from_secs(60);

struct Server(Mutex<Option<Child>>);

/// Opens the system folder picker. `None` means the student cancelled.
#[tauri::command]
async fn pick_folder(window: WebviewWindow) -> Option<PathBuf> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open a workspace folder")
        .blocking_pick_folder();
    picked.and_then(|p| p.into_path().ok())
}

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?
        .local_addr()?
        .port())
}

fn new_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("system random numbers");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// `ARC_SERVER` names another executable, for a checkout or a virtual environment.
fn start_server(port: u16, token: &str, home: &PathBuf) -> std::io::Result<Child> {
    std::fs::create_dir_all(home)?;
    let program = std::env::var_os("ARC_SERVER").unwrap_or_else(|| "electrical-engineer".into());
    let mut cmd = Command::new(program);
    cmd.arg("ui")
        .current_dir(home)
        .env("EE_UI_PORT", port.to_string())
        .env("EE_NO_BROWSER", "1")
        .env("ARC_DESKTOP_TOKEN", token)
        // The server exits when this pipe closes, so it never outlives the window, even after a crash.
        .stdin(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn()
}

fn healthy(port: u16) -> bool {
    let Ok(mut s) = TcpStream::connect((Ipv4Addr::LOCALHOST, port)) else {
        return false;
    };
    let _ = s.set_read_timeout(Some(Duration::from_secs(2)));
    let ask = format!("GET /api/health HTTP/1.0\r\nHost: 127.0.0.1:{port}\r\n\r\n");
    let mut reply = String::new();
    s.write_all(ask.as_bytes()).is_ok()
        && s.read_to_string(&mut reply).is_ok()
        && reply.lines().next().is_some_and(|l| l.contains(" 200 "))
}

fn wait_until_ready(app: &tauri::AppHandle, port: u16) -> Result<(), String> {
    let started = Instant::now();
    while started.elapsed() < START_TIMEOUT {
        if healthy(port) {
            return Ok(());
        }
        let server = app.state::<Server>();
        if let Some(child) = server.0.lock().unwrap().as_mut() {
            if let Ok(Some(status)) = child.try_wait() {
                return Err(format!("The Arc server stopped while starting ({status})."));
            }
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    Err("The Arc server did not start within a minute.".into())
}

fn show_error(window: &WebviewWindow, message: &str) {
    // Debug formatting of a str is a valid JavaScript string for the plain text used here.
    let _ = window.eval(format!(
        "document.getElementById('status').textContent = {message:?}"
    ));
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![pick_folder])
        .setup(|app| {
            let port = free_port()?;
            let token = new_token();
            let origin = format!("http://127.0.0.1:{port}");
            let home = match std::env::var_os("ARC_HOME") {
                Some(dir) => dir.into(),
                None => app.path().app_local_data_dir()?,
            };
            let started = start_server(port, &token, &home);
            let failure = started.as_ref().err().map(|e| {
                format!("Arc could not start its server ({e}). Install it with: pip install electrical-engineer, or set ARC_SERVER.")
            });
            app.manage(Server(Mutex::new(started.ok())));

            let inside = origin.clone();
            let opener = app.handle().clone();
            let opener_popup = app.handle().clone();
            let open_outside = |app: &tauri::AppHandle, url: &Url| {
                if matches!(url.scheme(), "http" | "https") {
                    let _ = app.opener().open_url(url.as_str(), None::<&str>);
                }
            };
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Arc")
                .inner_size(1440.0, 900.0)
                .min_inner_size(960.0, 640.0)
                // Off, so files dropped on the page reach the page (Library > Your documents).
                .disable_drag_drop_handler()
                // Only Arc's own page learns the token.
                .initialization_script(format!(
                    "if (location.origin === '{origin}') window.__ARC_DESKTOP__ = {{ token: '{token}' }};"
                ))
                .on_navigation(move |url| {
                    let own = url.origin().ascii_serialization() == inside
                        || url.scheme() == "tauri"
                        || url.host_str() == Some("tauri.localhost");
                    if !own {
                        open_outside(&opener, url);
                    }
                    own
                })
                .on_new_window(move |url, _| {
                    open_outside(&opener_popup, &url);
                    NewWindowResponse::Deny
                })
                .build()?;

            let app = app.handle().clone();
            std::thread::spawn(move || {
                let ready = match failure {
                    Some(message) => Err(message),
                    None => wait_until_ready(&app, port),
                };
                match ready {
                    Ok(()) => {
                        let _ = window.navigate(origin.parse().expect("loopback url"));
                    }
                    Err(message) => show_error(&window, &message),
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("build Arc window")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                // Dropping the child closes its stdin, which is the server's signal to exit.
                app.state::<Server>().0.lock().unwrap().take();
            }
        });
}
