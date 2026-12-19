from __future__ import annotations

import argparse
import asyncio
import os
import sys

from mcp.server.stdio import stdio_server

from app.core.mcp_bridge import create_mcp_server, extract_mcp_bindings
from app.main import create_app


def _parse_allowed_tools(cli_value: str | None) -> set[str] | None:
    raw = cli_value if cli_value is not None else os.environ.get("TOOLBOX_MCP_TOOLS", "")
    items = {item.strip() for item in raw.split(",") if item.strip()}
    return items or None


async def _run_stdio(allowed_tools: set[str] | None) -> None:
    app = create_app()
    server = create_mcp_server(app, allowed_tools=allowed_tools)
    init_options = server.create_initialization_options()
    async with stdio_server() as (read_stream, write_stream):
        await server.run(read_stream, write_stream, init_options)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run Local Toolbox as a standard Stdio MCP server for AI agents (e.g. agy CLI)."
    )
    parser.add_argument(
        "--tools",
        default=None,
        help="Optional comma-separated tool IDs to expose (e.g. fortune-telling,pdf-merge).",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="List all auto-discovered MCP tools and exit.",
    )
    args = parser.parse_args()
    allowed = _parse_allowed_tools(args.tools)

    if args.list:
        app = create_app()
        bindings = extract_mcp_bindings(app, allowed_tools=allowed)
        print(f"Discovered {len(bindings)} MCP tools:")
        for b in bindings:
            req = ", ".join(b.input_schema.get("required", [])) or "(none)"
            print(f"  - {b.mcp_name}  [{b.method} {b.path}]  required: {req}")
            print(f"      {b.description}")
        return

    try:
        asyncio.run(_run_stdio(allowed))
    except KeyboardInterrupt:
        sys.exit(0)


if __name__ == "__main__":
    main()
