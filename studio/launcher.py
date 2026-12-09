"""Start the Ember Studio engine.

    python launcher.py                 # start and open the app window
    python launcher.py --no-window     # engine only (the Rust launcher uses this)
    python launcher.py --port 7861
"""
from __future__ import annotations

import argparse
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent))


def port_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if os.name != "nt":
            # Same as uvicorn's own bind: sockets in TIME_WAIT do not block us.
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def is_ember(port: int) -> bool:
    import httpx
    try:
        r = httpx.get(f"http://127.0.0.1:{port}/api/ping", timeout=3.0, trust_env=False)
        return r.status_code == 200 and r.json().get("app") == "ember-studio"
    except Exception:
        return False


def open_window(url: str, data_dir: Path) -> subprocess.Popen | None:
    """Prefer a chromeless Edge/Chrome app window; fall back to the default browser."""
    candidates = []
    if sys.platform.startswith("win"):
        for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"),
                     os.environ.get("LOCALAPPDATA")):
            if base:
                candidates += [Path(base) / "Microsoft/Edge/Application/msedge.exe",
                               Path(base) / "Google/Chrome/Application/chrome.exe"]
    else:
        for name in ("microsoft-edge", "google-chrome", "chromium", "chromium-browser"):
            found = shutil.which(name)
            if found:
                candidates.append(Path(found))
    for exe in candidates:
        if exe.is_file():
            profile = data_dir / "window-profile"
            return subprocess.Popen([str(exe), f"--app={url}", f"--user-data-dir={profile}",
                                     "--no-first-run", "--no-default-browser-check",
                                     "--window-size=1440,900"])
    webbrowser.open(url)
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description="Ember Studio")
    ap.add_argument("--port", type=int, default=int(os.environ.get("EMBER_PORT", "7860")))
    ap.add_argument("--no-window", action="store_true", help="do not open a window")
    ap.add_argument("--strict-port", action="store_true",
                    help="fail instead of moving to another port (used by the launcher)")
    args = ap.parse_args()

    if sys.stdout is None:  # windowed build without a console
        log = open(Path(os.environ.get("EMBER_DATA_DIR", ".")) / "engine.log", "a", buffering=1)
        sys.stdout = sys.stderr = log

    port = args.port
    if args.strict_port and not port_free(port):
        print(f"EMBER_ERROR port {port} is already in use", flush=True)
        return 2
    if not port_free(port):
        if is_ember(port):
            if not args.no_window:
                from app import config
                open_window(f"http://127.0.0.1:{port}", config.data_dir())
            print(f"Ember Studio is already running on port {port}.")
            return 0
        for candidate in range(port + 1, port + 40):
            if port_free(candidate):
                port = candidate
                break
        else:
            print("No free port found.", file=sys.stderr)
            return 1

    import uvicorn
    from app import config
    from app.server import create_app

    url = f"http://127.0.0.1:{port}"
    server = uvicorn.Server(uvicorn.Config(create_app(), host="127.0.0.1", port=port,
                                           log_level="warning", access_log=False))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(150):
        if server.started:
            break
        time.sleep(0.1)
    # The Rust launcher reads this line to learn the port.
    print(f"EMBER_READY {url}", flush=True)
    print(f"Data folder: {config.data_dir()}", flush=True)
    if args.no_window:
        try:
            thread.join()
        except KeyboardInterrupt:
            server.should_exit = True
        return 0
    window = open_window(url, config.data_dir())
    try:
        if window is not None:
            window.wait()  # closing the app window stops the engine
        else:
            print("Close this window to stop Ember Studio.")
            thread.join()
    except KeyboardInterrupt:
        pass
    server.should_exit = True
    thread.join(timeout=5)
    return 0


if __name__ == "__main__":
    sys.exit(main())
