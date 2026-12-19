from __future__ import annotations

import os
import platform
import subprocess
import sys
from pathlib import Path
from fastapi import APIRouter, HTTPException, Path as FastApiPath, Query, Request
from pydantic import BaseModel

from app.core.config import AppSettings
from app.core.mcp_bridge import extract_mcp_bindings
from app.core.tasks import TaskRecord, task_manager

system_router = APIRouter(prefix="/api", tags=["system"])


class OpenPathRequest(BaseModel):
    path: str


@system_router.get("/health")
def health(request: Request) -> dict:
    report = request.app.state.tool_load_report
    mcp_tools = [b.mcp_name for b in extract_mcp_bindings(request.app)]
    return {
        "status": "ok",
        "python_version": sys.version.split()[0],
        "platform": platform.system(),
        "loaded_tools": report.loaded,
        "failed_tools": report.failed,
        "mcp_tools": mcp_tools,
    }


@system_router.get("/settings", response_model=AppSettings)
def get_settings(request: Request) -> AppSettings:
    return request.app.state.settings_store.load()


@system_router.put("/settings", response_model=AppSettings)
def update_settings(payload: AppSettings, request: Request) -> AppSettings:
    return request.app.state.settings_store.save(payload)


@system_router.get("/tasks", response_model=list[TaskRecord])
def list_tasks(
    limit: int = Query(
        default=20,
        ge=1,
        le=100,
        description="Maximum number of recent background tasks to return",
    ),
) -> list[TaskRecord]:
    """List recent background tasks with their status, progress, and results."""
    return task_manager.list_recent(limit=limit)


@system_router.get("/tasks/{task_id}", response_model=TaskRecord)
def get_task(
    task_id: str = FastApiPath(..., description="Background task ID returned by an async tool"),
    wait_seconds: float = Query(
        default=0.0,
        ge=0.0,
        le=30.0,
        description="Optional seconds to wait for completion before returning (0 returns immediately; use 5-15 for MCP polling)",
    ),
) -> TaskRecord:
    """Query a background task's status, progress, logs, and final result by task_id."""
    rec = task_manager.wait(task_id, timeout=wait_seconds)
    if not rec:
        raise HTTPException(status_code=404, detail="Task not found")
    return rec


@system_router.post("/system/open-path")
def open_local_path(payload: OpenPathRequest) -> dict:
    target = Path(payload.path).expanduser()
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Path does not exist: {target}")

    folder = target if target.is_dir() else target.parent
    system = platform.system()
    if system == "Windows":
        os.startfile(str(folder))  # type: ignore[attr-defined]
    elif system == "Darwin":
        subprocess.Popen(["open", str(folder)])
    else:
        subprocess.Popen(["xdg-open", str(folder)])

    return {"opened": str(folder)}
