//! The Ember Studio window: a native Windows window hosting the UI in
//! WebView2 (part of Windows 10/11). No browser is involved; closing the
//! window stops the engine.
use std::path::Path;
use std::process::Child;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder};
use tao::platform::windows::IconExtWindows;
use tao::window::{Icon, Theme, WindowBuilder};
use wry::{NewWindowResponse, WebContext, WebViewBuilder};

enum Ev {
    Ready(String),
    Failed(String),
}

/// True when the WebView2 runtime is installed (it is on Windows 11 and on
/// up-to-date Windows 10).
pub fn available() -> bool {
    wry::webview_version().is_ok()
}

/// Show the window. With `engine`, a loading screen is shown until the engine
/// on `port` answers, and the engine is stopped when the window closes.
/// Never returns: the process exits when the window is closed.
pub fn run(data: &Path, port: u16, engine: Option<Child>) -> Result<(), String> {
    let url = format!("http://127.0.0.1:{port}/");
    let event_loop = EventLoopBuilder::<Ev>::with_user_event().build();
    let proxy = event_loop.create_proxy();

    let icon = Icon::from_resource(1, None).ok();
    let window = WindowBuilder::new()
        .with_title("Ember Studio")
        .with_inner_size(LogicalSize::new(1440.0, 900.0))
        .with_min_inner_size(LogicalSize::new(960.0, 640.0))
        .with_theme(Some(Theme::Dark))
        .with_window_icon(icon)
        .with_visible(false) // shown once WebView2 is ready: no white flash
        .build(&event_loop)
        .map_err(|e| format!("Could not open the window: {e}"))?;

    let mut context = WebContext::new(Some(data.join("webview")));
    let allowed = format!("http://127.0.0.1:{port}");
    let webview = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((18, 18, 18, 255))
        .with_html(LOADING_HTML)
        .with_devtools(cfg!(debug_assertions))
        .with_clipboard(true)
        .with_navigation_handler(move |target: String| {
            // The app itself stays in the window; anything else opens in the
            // user's browser.
            if target.starts_with(&allowed) || target.starts_with("about:") || target.starts_with("data:") {
                return true;
            }
            if target.starts_with("http://") || target.starts_with("https://") {
                crate::open_default_browser(&target);
            }
            false
        })
        .with_new_window_req_handler(|target, _features| {
            if target.starts_with("http://") || target.starts_with("https://") {
                crate::open_default_browser(&target);
            }
            NewWindowResponse::Deny
        })
        .build(&window)
        .map_err(|e| format!("Could not start WebView2: {e}"))?;
    window.set_visible(true);
    window.set_focus();

    let engine = Arc::new(Mutex::new(engine));
    let has_engine = engine.lock().map(|e| e.is_some()).unwrap_or(false);
    if has_engine {
        let engine = engine.clone();
        let log = data.join("engine.log");
        std::thread::spawn(move || wait_for_engine(port, url, engine, &log, proxy));
    } else {
        let _ = webview.load_url(&url);
    }

    let stop = move |engine: &Arc<Mutex<Option<Child>>>| {
        if let Ok(mut guard) = engine.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    };

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        let _keep_alive = (&context, &window);
        match event {
            Event::UserEvent(Ev::Ready(url)) => {
                let _ = webview.load_url(&url);
            }
            Event::UserEvent(Ev::Failed(msg)) => {
                stop(&engine);
                crate::fatal(&msg);
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                stop(&engine);
                *control_flow = ControlFlow::Exit;
            }
            Event::LoopDestroyed => stop(&engine),
            _ => {}
        }
    })
}

fn wait_for_engine(
    port: u16,
    url: String,
    engine: Arc<Mutex<Option<Child>>>,
    log: &Path,
    proxy: tao::event_loop::EventLoopProxy<Ev>,
) {
    let started = Instant::now();
    loop {
        if crate::is_ember(port) {
            let _ = proxy.send_event(Ev::Ready(url));
            return;
        }
        let exited = engine
            .lock()
            .ok()
            .and_then(|mut g| g.as_mut().and_then(|c| c.try_wait().ok().flatten()));
        if let Some(status) = exited {
            let text = std::fs::read_to_string(log).unwrap_or_default();
            let tail: Vec<&str> = text.lines().rev().take(6).collect();
            let tail: Vec<&str> = tail.into_iter().rev().collect();
            let _ = proxy.send_event(Ev::Failed(format!(
                "The Ember engine stopped while starting ({status}).\n\n{}\n\nDetails are in:\n{}",
                tail.join("\n"),
                log.display()
            )));
            return;
        }
        if started.elapsed() > Duration::from_secs(150) {
            let _ = proxy.send_event(Ev::Failed(format!(
                "The Ember engine did not start within 2.5 minutes.\n\nDetails are in:\n{}",
                log.display()
            )));
            return;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

const LOADING_HTML: &str = r#"<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Ember Studio</title>
<style>
html,body{margin:0;height:100%;background:#121212;color:#f4f1ee;font-family:"Segoe UI",system-ui,sans-serif;user-select:none}
body{display:grid;place-items:center}
.box{text-align:center}
.ring{width:54px;height:54px;margin:0 auto 22px;border-radius:50%;border:3px solid #2c2c2c;border-top-color:#f5862a;animation:s 1s linear infinite}
@keyframes s{to{transform:rotate(360deg)}}
h1{font-weight:500;font-size:22px;margin:0 0 6px}
p{color:#8f8a85;margin:0;font-size:14px}
</style></head><body><div class="box">
<div class="ring"></div><h1>Starting Ember Studio</h1><p id="sub">Loading the local engine...</p>
</div><script>
setTimeout(function(){document.getElementById("sub").textContent="First start unpacks the engine - this can take a moment...";},8000);
</script></body></html>
"#;
