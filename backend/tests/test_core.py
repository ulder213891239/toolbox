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


def test_private_tools_auto_discovery_and_mcp_exposure(tmp_path: Path) -> None:
    from app.core.mcp_bridge import extract_mcp_bindings

    private_root = tmp_path / "tools_private"
    tool_dir = private_root / "secret_calc"
    tool_dir.mkdir(parents=True)
    (tool_dir / "router.py").write_text(
        '''from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

TOOL_ID = "secret-calc"
router = APIRouter()


class DoubleReq(BaseModel):
    value: int = Field(..., description="Integer to double")


@router.post("/double")
def double_value(payload: DoubleReq) -> dict:
    """Double an integer from a private local tool."""
    return {"doubled": payload.value * 2}
''',
        encoding="utf-8",
    )

    # Also create a conflicting TOOL_ID to verify duplicate protection
    dup_dir = private_root / "dup_example"
    dup_dir.mkdir(parents=True)
    (dup_dir / "router.py").write_text(
        '''from fastapi import APIRouter

TOOL_ID = "example-hello"
router = APIRouter()
''',
        encoding="utf-8",
    )

    app = create_app(
        settings_file=tmp_path / "settings.json",
        extra_tool_dirs=[private_root],
    )
    client = TestClient(app)

    health = client.get("/api/health").json()
    assert "secret-calc" in health["loaded_tools"]
    assert "private:dup_example" in health["failed_tools"]

    res = client.post("/api/tools/secret-calc/double", json={"value": 21})
    assert res.status_code == 200
    assert res.json() == {"doubled": 42}

    bindings = extract_mcp_bindings(app, allowed_tools={"secret-calc"})
    assert [b.mcp_name for b in bindings] == ["secret-calc__double"]
