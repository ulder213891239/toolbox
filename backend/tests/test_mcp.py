from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters, stdio_client

from app.core.mcp_bridge import extract_mcp_bindings
from app.main import create_app

BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_mcp_auto_discovery_and_filtering(tmp_path: Path) -> None:
    app = create_app(settings_file=tmp_path / "settings.json")
    all_bindings = extract_mcp_bindings(app)
    names = {b.mcp_name for b in all_bindings}

    assert "fortune-telling__bazi" in names
    assert "fortune-telling__ziwei" in names
    assert "fortune-telling__almanac" in names
    assert "example-hello__echo" in names
    assert "example-hello__demo-task" in names
    # System task tools are exposed automatically for async task polling
    assert "system__get_task" in names
    assert "system__list_tasks" in names
    # Web-only routes tagged with "no-mcp" must be excluded
    assert "fortune-telling__ollama-models" not in names
    assert "fortune-telling__ai-interpret" not in names

    # Sync-only tool filter keeps context minimal without extra system task tools
    filtered = extract_mcp_bindings(app, allowed_tools={"fortune-telling"})
    assert filtered
    assert all(b.tool_id == "fortune-telling" for b in filtered)

    # Filter containing an async TaskRecord tool auto-includes system task polling tools
    async_filtered = extract_mcp_bindings(app, allowed_tools={"example-hello"})
    async_names = {b.mcp_name for b in async_filtered}
    assert "example-hello__demo-task" in async_names
    assert "system__get_task" in async_names
    assert "system__list_tasks" in async_names


def test_real_mcp_stdio_roundtrip() -> None:
    """Spawn the actual `python -m app.mcp_server` over stdio and invoke real MCP tools."""

    async def _run() -> None:
        env = dict(os.environ)
        env["PYTHONPATH"] = str(BACKEND_DIR)
        env["PYTHONUTF8"] = "1"
        params = StdioServerParameters(
            command=sys.executable,
            args=["-m", "app.mcp_server", "--tools", "fortune-telling"],
            env=env,
        )

        async with stdio_client(params) as (read_stream, write_stream):
            async with ClientSession(read_stream, write_stream) as session:
                await session.initialize()

                listed = await session.list_tools()
                tool_names = {t.name for t in listed.tools}
                assert tool_names == {
                    "fortune-telling__bazi",
                    "fortune-telling__ziwei",
                    "fortune-telling__almanac",
                }

                # 1) Call BaZi via MCP
                bazi_res = await session.call_tool(
                    "fortune-telling__bazi",
                    arguments={"date": "1998-06-15", "hour": 10, "minute": 30, "gender": "男"},
                )
                assert not bazi_res.is_error
                bazi_data = json.loads(bazi_res.content[0].text)
                assert bazi_data["day_master"] == "癸"
                assert len(bazi_data["pillars"]) == 4

                # 2) Call ZiWei (Python -> Node iztro bridge) via MCP
                ziwei_res = await session.call_tool(
                    "fortune-telling__ziwei",
                    arguments={"date": "1998-06-15", "hour": 10, "gender": "男", "target_year": 2026},
                )
                assert not ziwei_res.is_error
                ziwei_data = json.loads(ziwei_res.content[0].text)
                assert ziwei_data["five_elements_class"] == "金四局"
                assert len(ziwei_data["palaces"]) == 12

                # 3) Call Almanac via MCP
                alm_res = await session.call_tool(
                    "fortune-telling__almanac",
                    arguments={"date": "2026-12-19"},
                )
                assert not alm_res.is_error
                alm_data = json.loads(alm_res.content[0].text)
                assert alm_data["solar_date"] == "2026-12-19"
                assert isinstance(alm_data["yi"], list)

    asyncio.run(_run())


def test_real_mcp_stdio_async_task_roundtrip() -> None:
    """Verify an AI agent can start a background task and wait for its result via system__get_task."""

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
                assert "example-hello__demo-task" in tool_names
                assert "system__get_task" in tool_names
                assert "system__list_tasks" in tool_names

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

                recent = await session.call_tool("system__list_tasks", arguments={"limit": 5})
                assert not recent.is_error
                items = json.loads(recent.content[0].text)
                assert any(item["id"] == task_id for item in items)

    asyncio.run(_run())


def test_ziwei_bridge_does_not_depend_on_frontend() -> None:
    bridge = BACKEND_DIR / "app" / "tools" / "fortune_telling" / "ziwei_bridge.mjs"
    content = bridge.read_text(encoding="utf-8")
    assert "frontend" not in content
