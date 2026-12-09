"""Phone access: off by default, key-protected, limited to creative features."""
from __future__ import annotations

import importlib
import socket

import httpx
import pytest
from fastapi.testclient import TestClient

from app import remote


@pytest.fixture()
def apps(tmp_path, monkeypatch):
    monkeypatch.setenv("EMBER_DATA_DIR", str(tmp_path / "data"))
    from app import config, server
    importlib.reload(config)
    importlib.reload(server)
    app = server.create_app()
    pc = TestClient(app)
    pc.post("/api/settings", json={"engine": "demo"})
    phone = TestClient(app, base_url="http://192.168.1.10:7880", client=("192.168.1.50", 50123),
                       follow_redirects=False)
    yield app, pc, phone
    app.state.lan.stop()
    app.state.engine.shutdown()


def test_phone_is_refused_until_enabled_and_paired(apps):
    app, pc, phone = apps
    r = phone.get("/")
    assert r.status_code == 403 and "turned off" in r.text
    assert phone.get("/api/gallery").status_code == 403

    info = pc.post("/api/remote", json={"enabled": True}).json()
    assert info["enabled"] and info["running"] and info["port"] >= remote.FIRST_PORT
    token = pc.get("/api/settings").json()["remote_token"]
    assert len(token) >= 20
    if info["urls"]:
        assert info["urls"][0].endswith(f"/?key={token}") and info["qr"].startswith("<svg")

    # Enabled but not paired.
    assert phone.get("/").status_code == 401
    assert phone.get("/api/gallery").json()["detail"].startswith("Scan the QR code")
    assert phone.get("/?key=wrong").status_code == 401

    # Pairing: the QR link sets a cookie and redirects to a clean URL.
    r = phone.get(f"/?key={token}")
    assert r.status_code == 303 and r.headers["location"] == "/"
    assert remote.COOKIE in r.headers["set-cookie"] and "HttpOnly" in r.headers["set-cookie"]
    r = phone.get("/")
    assert r.status_code == 200 and "Ember Studio" in r.text
    st = phone.get("/api/status").json()
    assert st["phone"] is True and pc.get("/api/status").json()["phone"] is False

    # Phones can create...
    job = phone.post("/api/generate/image", json={"prompt": "a red fox"}, headers={"origin": "http://192.168.1.10:7880"})
    assert job.status_code == 200, job.text
    # ...but cannot change the PC.
    for method, path, body in [("GET", "/api/settings", None), ("POST", "/api/settings", {"comfy_args": "--x"}),
                               ("POST", "/api/install", {"components": ["vae"]}), ("POST", "/api/services/comfy/start", {}),
                               ("POST", "/api/open-folder", {}), ("GET", "/api/remote", None),
                               ("POST", "/api/remote", {"reset": True}), ("GET", "/api/setup", None)]:
        r = phone.request(method, path, json=body)
        assert r.status_code == 403, (path, r.status_code)
    # Cross-site requests from another origin are refused.
    r = phone.post("/api/generate/image", json={"prompt": "x"}, headers={"origin": "http://evil.example"})
    assert r.status_code == 403

    # New link: the old phone is disconnected.
    pc.post("/api/remote", json={"reset": True})
    assert phone.get("/api/gallery").status_code == 401
    # Turning it off stops the network listener.
    info = pc.post("/api/remote", json={"enabled": False}).json()
    assert not info["running"] and phone.get("/").status_code == 403


def lan_ip() -> str | None:
    ips = remote.lan_addresses()
    return ips[0] if ips else None


def test_real_network_listener(apps):
    app, pc, _ = apps
    ip = lan_ip()
    if not ip:
        pytest.skip("no private network address in this environment")
    info = pc.post("/api/remote", json={"enabled": True}).json()
    port = info["port"]
    token = pc.get("/api/settings").json()["remote_token"]
    with httpx.Client(base_url=f"http://{ip}:{port}", trust_env=False, timeout=10) as c:
        # Reached through the network address: treated as a phone.
        assert c.get("/").status_code == 401
        r = c.get(f"/?key={token}", follow_redirects=True)
        assert r.status_code == 200 and "Ember Studio" in r.text
        assert c.get("/api/status").json()["phone"] is True
        assert c.get("/static/app.js").status_code == 200
        assert c.get("/api/settings").status_code == 403
    pc.post("/api/remote", json={"enabled": False})
    with socket.socket() as s:
        s.settimeout(2)
        assert s.connect_ex((ip, port)) != 0
