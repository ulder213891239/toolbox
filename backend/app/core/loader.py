from __future__ import annotations

import importlib
from dataclasses import dataclass, field
from pathlib import Path
from fastapi import APIRouter, FastAPI


@dataclass
class ToolLoadReport:
    loaded: list[str] = field(default_factory=list)
    failed: dict[str, str] = field(default_factory=dict)


def discover_and_mount_tools(app: FastAPI) -> ToolLoadReport:
    """
    Auto-discover every `app/tools/<pkg>/router.py` module that defines `router: APIRouter`.
    Each tool is mounted under `/api/tools/<TOOL_ID>` without touching central wiring.
    """
    report = ToolLoadReport()
    tools_root = Path(__file__).resolve().parents[1] / "tools"
    if not tools_root.exists():
        return report

    for entry in sorted(tools_root.iterdir()):
        if not entry.is_dir() or entry.name.startswith("_"):
            continue
        router_file = entry / "router.py"
        if not router_file.exists():
            continue

        module_name = f"app.tools.{entry.name}.router"
        try:
            mod = importlib.import_module(module_name)
            router = getattr(mod, "router", None)
            if not isinstance(router, APIRouter):
                report.failed[entry.name] = "Missing `router: APIRouter` export"
                continue
            tool_id = str(getattr(mod, "TOOL_ID", entry.name.replace("_", "-")))
            app.include_router(router, prefix=f"/api/tools/{tool_id}", tags=[f"tool:{tool_id}"])
            report.loaded.append(tool_id)
        except Exception as exc:
            # Keep the rest of the toolbox running even if one tool misses an optional dependency.
            report.failed[entry.name] = str(exc)

    return report
