from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

from fastapi import APIRouter
from mcp import ClientSession, StdioServerParameters, stdio_client

from app.core.mcp_bridge import extract_mcp_bindings
from app.main import create_app

BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_mcp_auto_discovery_and_filtering(tmp_path: Path) -> None:
    app = create_app(settings_file=tmp_path / "settings.json")

    # Mount a temporary tool with both a sync MCP route and a web-only route
    demo_router = APIRouter()

    @demo_router.get("/ping")
    def ping() -> dict:
        """Simple synchronous ping tool."""
        return {"pong": True}

    @demo_router.get("/web-only", tags=["no-mcp"])
    def web_only() -> dict:
        """Should stay hidden from MCP."""
        return {"hidden": True}

    app.include_router(demo_router, prefix="/api/tools/sync-demo")

    all_bindings = extract_mcp_bindings(app)
    names = {b.mcp_name for b in all_bindings}

    assert "example-hello__echo" in names
    assert "example-hello__demo-task" in names
    assert "sync-demo__ping" in names
    # System task tools are exposed automatically for async task polling
    assert "system__get_task" in names
    assert "system__list_tasks" in names
    # Web-only routes tagged with "no-mcp" must be excluded
    assert "sync-demo__web-only" not in names

    # Sync-only tool filter keeps context minimal without extra system task tools
    sync_filtered = extract_mcp_bindings(app, allowed_tools={"sync-demo"})
    assert [b.mcp_name for b in sync_filtered] == ["sync-demo__ping"]

    # Filter containing an async TaskRecord tool auto-includes system task polling tools
    async_filtered = extract_mcp_bindings(app, allowed_tools={"example-hello"})
    async_names = {b.mcp_name for b in async_filtered}
    assert "example-hello__echo" in async_names
    assert "example-hello__demo-task" in async_names
    assert "system__get_task" in async_names
    assert "system__list_tasks" in async_names


def test_real_mcp_stdio_roundtrip() -> None:
    """Spawn `python -m app.mcp_server` over stdio and verify sync + async task MCP calls."""

    async def _run() -> None:
        env = dict(os.environ)
        env["PYTHONPATH"] = str(BACKEND_DIR)
        env["PYTHONUTF8"] = "1"
        params = StdioServerParameters(
            command=sys.executable,
            args=["-m", "app.mcp_server", "--tools", "example-hello"],
            env=env,
        )

        async with stdio_client(params) as (read_stream, write_stream):
            async with ClientSession(read_stream, write_stream) as session:
                await session.initialize()

                listed = await session.list_tools()
                tool_names = {t.name for t in listed.tools}
                assert tool_names == {
                    "example-hello__echo",
                    "example-hello__demo-task",
                    "system__get_task",
                    "system__list_tasks",
                }

                # 1) Synchronous tool call via MCP
                echo_res = await session.call_tool(
                    "example-hello__echo",
                    arguments={"text": "hello toolbox"},
                )
                assert not echo_res.is_error
                echo_data = json.loads(echo_res.content[0].text)
                assert echo_data["reversed"] == "xobloot olleh"
                assert echo_data["char_count"] == 13

                # 2) Background task + wait via system__get_task
                started = await session.call_tool(
                    "example-hello__demo-task",
                    arguments={"steps": 2, "delay_seconds": 0.05},
                )
                assert not started.is_error
                task_record = json.loads(started.content[0].text)
                task_id = task_record["id"]

                polled = await session.call_tool(
                    "system__get_task",
                    arguments={"task_id": task_id, "wait_seconds": 5},
                )
                assert not polled.is_error
                final = json.loads(polled.content[0].text)
                assert final["id"] == task_id
                assert final["status"] == "completed"
                assert final["progress"] == 100
                assert "Completed 2 offline backend steps" in final["result"]["summary"]

                # 3) List recent tasks
                recent = await session.call_tool("system__list_tasks", arguments={"limit": 5})
                assert not recent.is_error
                items = json.loads(recent.content[0].text)
                assert any(item["id"] == task_id for item in items)

    asyncio.run(_run())
