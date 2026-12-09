// Embeds the frozen Python engine (a zip of the PyInstaller onedir build) and,
// on Windows, the app icon + version info.
use std::{env, fs, path::PathBuf};

fn main() {
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let target = out.join("engine.zip");
    println!("cargo:rerun-if-env-changed=EMBER_ENGINE_ZIP");
    match env::var("EMBER_ENGINE_ZIP") {
        Ok(path) if !path.is_empty() => {
            println!("cargo:rerun-if-changed={path}");
            fs::copy(&path, &target).expect("EMBER_ENGINE_ZIP not readable");
        }
        // Dev build without an embedded engine: the launcher then looks for
        // an `engine` folder next to itself.
        _ => fs::write(&target, b"").unwrap(),
    }
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("../app/static/icon.ico");
        res.set("FileDescription", "Ember Studio");
        res.set("ProductName", "Ember Studio");
        res.set("OriginalFilename", "EmberStudio.exe");
        if let Err(e) = res.compile() {
            println!("cargo:warning=icon not embedded: {e}");
        }
    }
}
