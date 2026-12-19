from __future__ import annotations

import time
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    app = create_app(settings_file=tmp_path / "settings.json")
    return TestClient(app)


def test_health_and_auto_discovery(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "example-hello" in body["loaded_tools"]
    assert body["failed_tools"] == {}


def test_settings_persistence(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    res = client.get("/api/settings")
    assert res.status_code == 200
    current = res.json()
    current["ffmpeg_path"] = "C:/tools/ffmpeg.exe"
    current["custom"]["demo_key"] = "demo_value"

    put_res = client.put("/api/settings", json=current)
    assert put_res.status_code == 200
    assert put_res.json()["ffmpeg_path"] == "C:/tools/ffmpeg.exe"

    reloaded = client.get("/api/settings").json()
    assert reloaded["ffmpeg_path"] == "C:/tools/ffmpeg.exe"
    assert reloaded["custom"]["demo_key"] == "demo_value"


def test_example_echo_endpoint(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    res = client.post("/api/tools/example-hello/echo", json={"text": "Hello Toolbox"})
    assert res.status_code == 200
    body = res.json()
    assert body["reversed"] == "xoblooT olleH"
    assert body["char_count"] == 13
    assert body["word_count"] == 2


def test_background_task_progress(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    start_res = client.post(
        "/api/tools/example-hello/demo-task",
        json={"steps": 3, "delay_seconds": 0.01},
    )
    assert start_res.status_code == 200
    task_id = start_res.json()["id"]

    final = None
    for _ in range(50):
        poll = client.get(f"/api/tasks/{task_id}")
        assert poll.status_code == 200
        final = poll.json()
        if final["status"] in ("completed", "failed"):
            break
        time.sleep(0.02)

    assert final is not None
    assert final["status"] == "completed"
    assert final["progress"] == 100
    assert len(final["logs"]) >= 4
    assert "Completed 3" in final["result"]["summary"]
