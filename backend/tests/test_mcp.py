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
    # Web-only routes tagged with "no-mcp" must be excluded
    assert "fortune-telling__ollama-models" not in names
    assert "fortune-telling__ai-interpret" not in names

    filtered = extract_mcp_bindings(app, allowed_tools={"fortune-telling"})
    assert filtered
    assert all(b.tool_id == "fortune-telling" for b in filtered)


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
