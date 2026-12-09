//! Ember Studio portable launcher.
//!
//! One file, no installer: the frozen Python engine is embedded as a zip and
//! unpacked once into %LOCALAPPDATA%\EmberStudio\engine\<hash>. On every start
//! the launcher picks a free local port, starts the engine hidden (tied to this
//! process with a Job Object, so it can never outlive the launcher), shows the
//! UI in its own native window (WebView2, built into Windows 10/11) and stops
//! the engine when that window is closed. Without WebView2 it falls back to a
//! browser app window. Generated files live in StudioData next to the
//! exe (portable), or in %LOCALAPPDATA% if that folder is read-only.
#![cfg_attr(windows, windows_subsystem = "windows")]

use std::fs;
use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

#[cfg(windows)]
mod native;

const ENGINE_ZIP: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/engine.zip"));
const VERSION: &str = env!("CARGO_PKG_VERSION");
const FIRST_PORT: u16 = 7860;
const ENGINE_EXE: &str = if cfg!(windows) { "ember-engine.exe" } else { "ember-engine" };

fn main() {
    if let Err(err) = run() {
        let log = data_dir().map(|d| d.join("engine.log").display().to_string()).unwrap_or_default();
        fatal(&format!("{err}\n\nDetails are in:\n{log}"));
    }
}

fn run() -> Result<(), String> {
    let data = data_dir().ok_or("Could not create a data folder next to the app or in %LOCALAPPDATA%.")?;

    #[cfg(windows)]
    let native_ok = native::available();
    #[cfg(not(windows))]
    let native_ok = false;

    // Already running? Just open another window onto it.
    for port in FIRST_PORT..FIRST_PORT + 40 {
        // A port we can bind has nothing listening: skip the (slow on
        // Windows) connection attempt.
        if TcpListener::bind(("127.0.0.1", port)).is_ok() {
            continue;
        }
        if is_ember(port) {
            #[cfg(windows)]
            if native_ok {
                return native::run(&data, port, None);
            }
            let url = format!("http://127.0.0.1:{port}/");
            if open_window(&url, &data).is_none() {
                open_default_browser(&url);
            }
            return Ok(());
        }
    }

    let port = (FIRST_PORT..FIRST_PORT + 40)
        .find(|p| TcpListener::bind(("127.0.0.1", *p)).is_ok())
        .ok_or("No free local port between 7860 and 7899.")?;
    let engine = engine_path()?;
    let mut child = start_engine(&engine, port, &data)?;
    #[cfg(windows)]
    if native_ok {
        return native::run(&data, port, Some(child));
    }
    if cfg!(windows) && !native_ok {
        info("Ember Studio normally opens in its own window, which needs the Microsoft Edge WebView2 Runtime.\n\n\
              It is missing on this PC, so Ember Studio opens in your browser this time. Install the runtime from \
              microsoft.com (search \"WebView2 Runtime\") to get the app window.");
    }
    let url = format!("http://127.0.0.1:{port}/");
    let loading = write_loading_page(&data, &url)?;

    let window = open_window(&file_url(&loading), &data);
    // Wait until the engine answers (first start can take a while on slow disks).
    let started = Instant::now();
    loop {
        if is_ember(port) {
            break;
        }
        if let Ok(Some(status)) = child.try_wait() {
            let log = fs::read_to_string(data.join("engine.log")).unwrap_or_default();
            let tail: Vec<&str> = log.lines().rev().take(6).collect();
            let tail: Vec<&str> = tail.into_iter().rev().collect();
            return Err(format!("The Ember engine stopped while starting ({status}).\n\n{}", tail.join("\n")));
        }
        if started.elapsed() > Duration::from_secs(120) {
            let _ = child.kill();
            return Err("The Ember engine did not start within 2 minutes.".into());
        }
        std::thread::sleep(Duration::from_millis(250));
    }

    let opened = Instant::now();
    let mut stayed_open = false;
    if let Some(mut w) = window {
        let _ = w.wait(); // the user closed the app window
        // A browser that exits right away crashed or handed the window to an
        // already-running process: we cannot tell when the user is done.
        stayed_open = opened.elapsed() > Duration::from_secs(8);
    }
    if !stayed_open {
        open_default_browser(&url);
        info(&format!(
            "Ember Studio is running in your web browser at\n{url}\n\nKeep this message open while you work. Press OK to stop Ember Studio."
        ));
    }
    let _ = child.kill();
    let _ = child.wait();
    Ok(())
}

// --------------------------------------------------------------------------- paths

fn writable(dir: &Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(".write-test");
    let ok = fs::write(&probe, b"ok").is_ok();
    let _ = fs::remove_file(&probe);
    ok
}

fn local_app_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .or_else(|| std::env::var_os("XDG_DATA_HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".local/share")
        });
    base.join("EmberStudio")
}

fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe().ok()?.parent().map(Path::to_path_buf)
}

fn data_dir() -> Option<PathBuf> {
    if let Some(dir) = exe_dir().map(|d| d.join("StudioData")) {
        if writable(&dir) {
            return Some(dir);
        }
    }
    let dir = local_app_dir().join("StudioData");
    writable(&dir).then_some(dir)
}

fn fnv1a(data: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in data {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// Path of the engine executable, unpacking the embedded copy if needed.
fn engine_path() -> Result<PathBuf, String> {
    if ENGINE_ZIP.is_empty() {
        // Development build: use ./engine/ember-engine(.exe) next to the launcher.
        let dev = exe_dir().unwrap_or_default().join("engine").join(ENGINE_EXE);
        return if dev.is_file() {
            Ok(dev)
        } else {
            Err(format!("This build has no embedded engine and {} does not exist.", dev.display()))
        };
    }
    let root = local_app_dir()
        .join("engine")
        .join(format!("{VERSION}-{:016x}", fnv1a(ENGINE_ZIP)));
    let exe = root.join(ENGINE_EXE);
    if root.join(".complete").is_file() && exe.is_file() {
        return Ok(exe);
    }
    let tmp = root.with_extension("partial");
    let _ = fs::remove_dir_all(&tmp);
    unzip(ENGINE_ZIP, &tmp).map_err(|e| format!("Could not unpack the engine: {e}"))?;
    let _ = fs::remove_dir_all(&root);
    fs::rename(&tmp, &root).map_err(|e| format!("Could not install the engine: {e}"))?;
    fs::write(root.join(".complete"), VERSION).map_err(|e| e.to_string())?;
    if !exe.is_file() {
        return Err(format!("The embedded engine has no {ENGINE_EXE}."));
    }
    prune_old_engines(&root);
    Ok(exe)
}

/// Is this a folder name the launcher itself creates: "<x.y.z>-<16 hex>"
/// (optionally ".partial")?
fn is_engine_dir_name(name: &str) -> bool {
    let name = name.strip_suffix(".partial").unwrap_or(name);
    let Some((ver, hash)) = name.rsplit_once('-') else { return false };
    hash.len() == 16
        && hash.chars().all(|c| c.is_ascii_hexdigit())
        && ver.split('.').count() == 3
        && ver.split('.').all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
}

/// Remove engines unpacked by older versions of this launcher (~60 MB each).
/// Only touches our own "<version>-<hash>" folders inside ...\EmberStudio\engine.
fn prune_old_engines(current: &Path) {
    let Some(parent) = current.parent() else { return };
    let Ok(entries) = fs::read_dir(parent) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if path != current && path.is_dir() && is_engine_dir_name(&name) {
            let _ = fs::remove_dir_all(&path); // in use by another running copy: skipped
        }
    }
}

fn unzip(bytes: &[u8], dest: &Path) -> io::Result<()> {
    let mut archive = zip::ZipArchive::new(io::Cursor::new(bytes))
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
        // enclosed_name() rejects absolute paths and "..": no zip-slip.
        let Some(rel) = entry.enclosed_name() else { continue };
        let path = dest.join(rel);
        if entry.is_dir() {
            fs::create_dir_all(&path)?;
            continue;
        }
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut out = fs::File::create(&path)?;
        io::copy(&mut entry, &mut out)?;
        #[cfg(unix)]
        if let Some(mode) = entry.unix_mode() {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&path, fs::Permissions::from_mode(mode))?;
        }
    }
    Ok(())
}

// --------------------------------------------------------------------------- engine

fn start_engine(exe: &Path, port: u16, data: &Path) -> Result<Child, String> {
    let log_path = data.join("engine.log");
    let log = fs::File::create(&log_path).map_err(|e| format!("Cannot write {}: {e}", log_path.display()))?;
    let err_log = log.try_clone().map_err(|e| e.to_string())?;
    let mut cmd = Command::new(exe);
    cmd.args(["--no-window", "--strict-port", "--port", &port.to_string()])
        .env("EMBER_DATA_DIR", data)
        .env("PYTHONUNBUFFERED", "1")
        .current_dir(exe.parent().unwrap_or(Path::new(".")))
        .stdin(Stdio::null())
        .stdout(log)
        .stderr(err_log);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let child = cmd.spawn().map_err(|e| format!("Could not start the engine: {e}"))?;
    #[cfg(windows)]
    win::kill_with_launcher(&child);
    Ok(child)
}

/// True when an Ember engine answers /api/ping on this port.
fn is_ember(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(300)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_millis(3000)));
    let req = format!("GET /api/ping HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");
    if s.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut body = String::new();
    let _ = s.take(64 * 1024).read_to_string(&mut body);
    body.starts_with("HTTP/1.1 200") && body.contains("\"ember-studio\"")
}

// --------------------------------------------------------------------------- window

fn write_loading_page(data: &Path, url: &str) -> Result<PathBuf, String> {
    let page = LOADING_HTML.replace("__URL__", url);
    let path = data.join("loading.html");
    fs::write(&path, page).map_err(|e| e.to_string())?;
    Ok(path)
}

fn file_url(path: &Path) -> String {
    let s = path.display().to_string().replace('\\', "/");
    let s = s.replace(' ', "%20").replace('#', "%23");
    if s.starts_with('/') { format!("file://{s}") } else { format!("file:///{s}") }
}

fn browser_candidates() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if cfg!(windows) {
        for var in ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"] {
            if let Some(base) = std::env::var_os(var).map(PathBuf::from) {
                out.push(base.join(r"Microsoft\Edge\Application\msedge.exe"));
                out.push(base.join(r"Google\Chrome\Application\chrome.exe"));
                out.push(base.join(r"BraveSoftware\Brave-Browser\Application\brave.exe"));
            }
        }
    } else {
        for name in ["microsoft-edge", "google-chrome", "chromium", "chromium-browser"] {
            for dir in std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()) {
                out.push(dir.join(name));
            }
        }
    }
    out
}

/// A chromeless app window with its own profile, so waiting on the process
/// tells us when the user closed it.
fn open_window(url: &str, data: &Path) -> Option<Child> {
    let profile = data.join("window-profile");
    for exe in browser_candidates() {
        if !exe.is_file() {
            continue;
        }
        let child = Command::new(&exe)
            .arg(format!("--app={url}"))
            .arg(format!("--user-data-dir={}", profile.display()))
            .args(["--no-first-run", "--no-default-browser-check", "--window-size=1440,900",
                   "--disable-features=Translate"])
            .spawn();
        if let Ok(c) = child {
            return Some(c);
        }
    }
    None
}

fn open_default_browser(url: &str) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("cmd").args(["/C", "start", "", url]).creation_flags(0x0800_0000).spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("xdg-open").arg(url).spawn();
    }
}

// --------------------------------------------------------------------------- dialogs

fn fatal(msg: &str) {
    #[cfg(windows)]
    win::message_box("Ember Studio could not start", msg, true);
    #[cfg(not(windows))]
    eprintln!("Ember Studio could not start: {msg}");
    std::process::exit(1);
}

fn info(msg: &str) {
    #[cfg(windows)]
    win::message_box("Ember Studio", msg, false);
    #[cfg(not(windows))]
    {
        println!("{msg}");
        let _ = io::stdin().read_line(&mut String::new());
    }
}

#[cfg(windows)]
mod win {
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;
    use windows_sys::Win32::Foundation::HANDLE;
    use windows_sys::Win32::System::JobObjects::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn message_box(title: &str, text: &str, error: bool) {
        let flags = if error { MB_ICONERROR } else { MB_ICONINFORMATION } | MB_OK | MB_SETFOREGROUND;
        unsafe {
            MessageBoxW(std::ptr::null_mut(), wide(text).as_ptr(), wide(title).as_ptr(), flags);
        }
    }

    /// Put the engine (and anything it spawns) in a job that is killed when
    /// the launcher exits for any reason, crashes included.
    pub fn kill_with_launcher(child: &Child) {
        unsafe {
            let job: HANDLE = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return;
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            AssignProcessToJobObject(job, child.as_raw_handle() as HANDLE);
            // The handle is intentionally leaked: closing it would kill the engine.
        }
    }
}

const LOADING_HTML: &str = r#"<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Ember Studio</title>
<style>
html,body{margin:0;height:100%;background:#121212;color:#f4f1ee;font-family:"Segoe UI",system-ui,sans-serif}
body{display:grid;place-items:center}
.box{text-align:center}
.ring{width:54px;height:54px;margin:0 auto 22px;border-radius:50%;border:3px solid #2c2c2c;border-top-color:#f5862a;animation:s 1s linear infinite}
@keyframes s{to{transform:rotate(360deg)}}
h1{font-weight:500;font-size:22px;margin:0 0 6px}
p{color:#8f8a85;margin:0;font-size:14px}
.err{color:#ff8a7e;display:none;max-width:420px;margin-top:18px}
</style></head><body><div class="box">
<div class="ring"></div><h1>Starting Ember Studio</h1><p id="sub">Loading the local engine...</p>
<p class="err" id="err">The engine is taking unusually long. If this window stays here, close it and check engine.log in the StudioData folder.</p>
</div><script>
const url="__URL__";const t0=Date.now();
let done=false;
function go(){if(!done){done=true;location.replace(url);}}
function probe(){const i=new Image();i.onload=go;i.src=url+"static/icon.svg?"+Date.now();}
async function tick(){
  if(done)return;
  probe();
  try{await fetch(url+"api/status",{mode:"no-cors",cache:"no-store"});go();return;}catch(e){}
  const s=(Date.now()-t0)/1000;
  if(s>8)document.getElementById("sub").textContent="First start unpacks the engine - this can take a moment...";
  if(s>90)document.getElementById("err").style.display="block";
  setTimeout(tick,400);
}
tick();
</script></body></html>
"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fnv_is_stable() {
        assert_eq!(fnv1a(b""), 0xcbf29ce484222325);
        assert_eq!(fnv1a(b"a"), 0xaf63dc4c8601ec8c);
    }

    #[test]
    fn only_own_engine_dirs_are_pruned() {
        assert!(is_engine_dir_name("1.0.0-7d281b616cae3f04"));
        assert!(is_engine_dir_name("1.2.10-0325d8f6795be14c.partial"));
        assert!(!is_engine_dir_name("StudioData"));
        assert!(!is_engine_dir_name("1.0-7d281b616cae3f04"));
        assert!(!is_engine_dir_name("1.0.0-7d281b616cae3f0"));
        assert!(!is_engine_dir_name("models-7d281b616cae3f04"));
    }

    #[test]
    fn file_urls() {
        assert_eq!(file_url(Path::new("/tmp/a b/x.html")), "file:///tmp/a%20b/x.html");
    }

    #[test]
    fn unzip_rejects_traversal_and_extracts() {
        let mut buf = io::Cursor::new(Vec::new());
        {
            let mut w = zip::ZipWriter::new(&mut buf);
            let opts = zip::write::SimpleFileOptions::default();
            w.start_file("ok/hello.txt", opts).unwrap();
            w.write_all(b"hi").unwrap();
            w.start_file("../evil.txt", opts).unwrap();
            w.write_all(b"no").unwrap();
            w.finish().unwrap();
        }
        let dir = std::env::temp_dir().join(format!("ember-unzip-{}", std::process::id()));
        unzip(buf.get_ref(), &dir).unwrap();
        assert_eq!(fs::read_to_string(dir.join("ok/hello.txt")).unwrap(), "hi");
        assert!(!dir.parent().unwrap().join("evil.txt").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn detects_ember_and_ignores_other_servers() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for (i, stream) in listener.incoming().enumerate() {
                let mut s = stream.unwrap();
                let mut buf = [0u8; 1024];
                let _ = s.read(&mut buf);
                let body = if i == 0 { r#"{"app":"ember-studio","engine":"demo"}"# } else { r#"{"engine":"other"}"# };
                let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{}", body.len(), body);
            }
        });
        assert!(is_ember(port));
        assert!(!is_ember(port));
    }
}
