"""Phone access: a second listener on the local network, protected by a key.

The normal UI listens on 127.0.0.1 only. When the user turns on phone access,
the same app is also served on 0.0.0.0:<port> so a phone on the same Wi-Fi
can open it. Every request from another device must carry the access key
(cookie, set by opening the link from the QR code once). Phones can generate,
edit, upscale and browse the library, but cannot change settings, install
anything or start programs.
"""
from __future__ import annotations

import ipaddress
import secrets
import socket
import threading
import time

FIRST_PORT = 7880
COOKIE = "ember_key"

# What a phone may not do (on top of POST /api/settings).
BLOCKED_PREFIXES = ("/api/install", "/api/services", "/api/open-folder", "/api/setup", "/api/remote")


def new_token() -> str:
    return secrets.token_urlsafe(18)


def is_loopback(host: str | None) -> bool:
    try:
        return ipaddress.ip_address((host or "").split("%")[0]).is_loopback
    except ValueError:
        return False


def lan_addresses() -> list[str]:
    """Private IPv4 addresses of this PC, the most likely Wi-Fi one first."""
    found: list[str] = []
    try:
        # No packet is sent: this only asks the OS which interface it would use.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            found.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            found.append(info[4][0])
    except OSError:
        pass
    out = []
    for ip in found:
        try:
            addr = ipaddress.ip_address(ip)
        except ValueError:
            continue
        if addr.is_private and not addr.is_loopback and not addr.is_link_local and ip not in out:
            out.append(ip)
    return out


def qr_svg(text: str) -> str:
    try:
        import segno
    except ImportError:
        return ""
    return segno.make(text, error="m").svg_inline(scale=5, border=2, dark="#111111", light="#ffffff")


class LanServer:
    """Runs the app on 0.0.0.0 in a background uvicorn server."""

    def __init__(self, app) -> None:
        self.app = app
        self.server = None
        self.thread: threading.Thread | None = None
        self.port = 0
        self.error = ""

    @property
    def running(self) -> bool:
        return bool(self.server is not None and self.thread and self.thread.is_alive() and self.server.started)

    def start(self) -> bool:
        if self.running:
            return True
        import uvicorn
        self.error = ""
        for port in range(FIRST_PORT, FIRST_PORT + 10):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                try:
                    s.bind(("0.0.0.0", port))
                except OSError:
                    continue
            config = uvicorn.Config(self.app, host="0.0.0.0", port=port, log_level="warning",
                                    access_log=False, lifespan="off")
            server = uvicorn.Server(config)
            thread = threading.Thread(target=server.run, name="ember-lan", daemon=True)
            thread.start()
            for _ in range(100):
                if server.started or not thread.is_alive():
                    break
                time.sleep(0.05)
            if server.started:
                self.server, self.thread, self.port = server, thread, port
                return True
        self.error = f"No free network port between {FIRST_PORT} and {FIRST_PORT + 9}."
        return False

    def stop(self) -> None:
        if self.server is not None:
            self.server.should_exit = True
            if self.thread:
                self.thread.join(5)
        self.server = self.thread = None
        self.port = 0
