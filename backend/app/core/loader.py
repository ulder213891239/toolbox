from __future__ import annotations

import importlib
import importlib.util
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path
from types import ModuleType
from fastapi import APIRouter, FastAPI


@dataclass
class ToolLoadReport:
    loaded: list[str] = field(default_factory=list)
    failed: dict[str, str] = field(default_factory=dict)


def _load_router_from_file(module_name: str, router_file: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(module_name, router_file)
    if spec is None or spec.loader is None:
        raise ImportError(f"Could not create module spec for {router_file}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = mod
    try:
        spec.loader.exec_module(mod)
    except Exception:
        sys.modules.pop(module_name, None)
        raise
    return mod


def _iter_private_tool_dirs(
    app_root: Path,
    extra_tool_dirs: list[Path] | None = None,
) -> list[Path]:
    dirs: list[Path] = [app_root / "tools_private"]
    env_dirs = os.environ.get("TOOLBOX_PRIVATE_TOOLS_DIR", "")
    for raw in env_dirs.split(os.pathsep):
        cleaned = raw.strip()
        if cleaned:
            dirs.append(Path(cleaned).expanduser())
    if extra_tool_dirs:
        dirs.extend(extra_tool_dirs)

    unique: list[Path] = []
    seen: set[Path] = set()
    for d in dirs:
        resolved = d.resolve()
        if resolved not in seen:
            seen.add(resolved)
            unique.append(d)
    return unique


def discover_and_mount_tools(
    app: FastAPI,
    extra_tool_dirs: list[Path] | None = None,
) -> ToolLoadReport:
    """
    Auto-discover every `router.py` defining `router: APIRouter` under:
      1. `backend/app/tools/<pkg>/router.py` (public / tracked tools)
      2. `backend/app/tools_private/<pkg>/router.py` (git-ignored private or modified third-party tools)
      3. Optional directories from `TOOLBOX_PRIVATE_TOOLS_DIR` or `extra_tool_dirs`

    Each tool is mounted under `/api/tools/<TOOL_ID>` without touching central wiring.
    """
    report = ToolLoadReport()
    loaded_ids: set[str] = set()
    app_root = Path(__file__).resolve().parents[1]

    scan_roots: list[tuple[Path, bool]] = [(app_root / "tools", False)]
    for priv_dir in _iter_private_tool_dirs(app_root, extra_tool_dirs=extra_tool_dirs):
        scan_roots.append((priv_dir, True))

    for root_idx, (tools_root, is_private) in enumerate(scan_roots):
        if not tools_root.exists():
            continue

        for entry in sorted(tools_root.iterdir()):
            if not entry.is_dir() or entry.name.startswith(("_", ".")):
                continue
            router_file = entry / "router.py"
            if not router_file.exists():
                continue

            error_key = f"private:{entry.name}" if is_private else entry.name
            try:
                if not is_private:
                    module_name = f"app.tools.{entry.name}.router"
                    mod = importlib.import_module(module_name)
                else:
                    module_name = f"toolbox_private_{root_idx}.{entry.name}.router"
                    mod = _load_router_from_file(module_name, router_file)

                router = getattr(mod, "router", None)
                if not isinstance(router, APIRouter):
                    report.failed[error_key] = "Missing `router: APIRouter` export"
                    continue

                tool_id = str(getattr(mod, "TOOL_ID", entry.name.replace("_", "-")))
                if tool_id in loaded_ids:
                    report.failed[error_key] = f"Duplicate TOOL_ID '{tool_id}'"
                    continue

                app.include_router(router, prefix=f"/api/tools/{tool_id}", tags=[f"tool:{tool_id}"])
                loaded_ids.add(tool_id)
                report.loaded.append(tool_id)
            except Exception as exc:
                # Keep the rest of the toolbox running even if one tool misses an optional dependency.
                report.failed[error_key] = str(exc)

    return report
