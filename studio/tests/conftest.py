from __future__ import annotations

import importlib
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


@pytest.fixture()
def make_setup_client(tmp_path, monkeypatch):
    """A TestClient on a fresh data folder, for the setup tests."""
    from fastapi.testclient import TestClient
    clients = []

    def make():
        monkeypatch.setenv("EMBER_DATA_DIR", str(tmp_path / f"data{len(clients)}"))
        from app import config, server
        importlib.reload(config)
        importlib.reload(server)
        c = TestClient(server.create_app())
        c.post("/api/settings", json={"llm_url": "http://127.0.0.1:9/v1"})
        clients.append(c)
        return c

    yield make
    for c in clients:
        c.app.state.setup.cancel()
        c.app.state.setup.wait(10)
        c.app.state.services.shutdown()
        c.app.state.engine.shutdown()
