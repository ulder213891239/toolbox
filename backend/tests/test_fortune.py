from __future__ import annotations

import time
from pathlib import Path
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from app.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    app = create_app(settings_file=tmp_path / "settings.json")
    return TestClient(app)


def test_fortune_tool_auto_discovered(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    health = client.get("/api/health").json()
    assert "fortune-telling" in health["loaded_tools"]


def test_ollama_models_handles_offline_gracefully(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    with patch("app.tools.fortune_telling.router.httpx.Client") as mock_cls:
        mock_cls.return_value.__enter__.return_value.get.side_effect = RuntimeError("Connection refused")
        res = client.get("/api/tools/fortune-telling/ollama-models")
        assert res.status_code == 200
        body = res.json()
        assert body["available"] is False
        assert body["models"] == []
        assert body["error"]


def test_ai_interpret_task_with_mocked_ollama(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    fake_resp = MagicMock()
    fake_resp.raise_for_status.return_value = None
    fake_resp.json.return_value = {"response": "命盘分析：五行流通，顺势而为。仅供参考。"}

    with patch("app.tools.fortune_telling.router.httpx.Client") as mock_cls:
        mock_cls.return_value.__enter__.return_value.post.return_value = fake_resp
        start = client.post(
            "/api/tools/fortune-telling/ai-interpret",
            json={
                "chart_markdown": "## 八字\n戊寅 戊午 癸巳 丁巳",
                "question": "今年事业运势如何？",
                "model": "qwen2.5:7b",
            },
        )
        assert start.status_code == 200
        task_id = start.json()["id"]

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
        assert "命盘分析" in final["result"]["answer"]
