from __future__ import annotations

import platform
import sys
import time
from datetime import datetime
from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.tasks import TaskContext, TaskRecord, task_manager

TOOL_ID = "example-hello"
router = APIRouter()


class EchoRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)


class DemoTaskRequest(BaseModel):
    steps: int = Field(default=4, ge=1, le=10)
    delay_seconds: float = Field(default=0.25, ge=0.0, le=2.0)


@router.post("/echo")
def echo(payload: EchoRequest) -> dict:
    """Minimal synchronous endpoint example."""
    cleaned = payload.text.strip()
    return {
        "original": payload.text,
        "reversed": payload.text[::-1],
        "char_count": len(payload.text),
        "word_count": len(cleaned.split()) if cleaned else 0,
        "python_version": sys.version.split()[0],
        "os": platform.system(),
        "server_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


@router.post("/demo-task", response_model=TaskRecord)
def start_demo_task(payload: DemoTaskRequest) -> TaskRecord:
    """Minimal background long-running task example with progress & logs."""

    def worker(ctx: TaskContext) -> dict:
        ctx.log(f"Started demo task with {payload.steps} steps")
        for idx in range(1, payload.steps + 1):
            if payload.delay_seconds > 0:
                time.sleep(payload.delay_seconds)
            pct = int((idx / payload.steps) * 100)
            ctx.log(f"Step {idx}/{payload.steps} finished")
            ctx.update(pct, f"Processing step {idx}/{payload.steps}")
        return {
            "summary": f"Completed {payload.steps} offline backend steps successfully.",
            "finished_at": datetime.now().strftime("%H:%M:%S"),
        }

    return task_manager.submit(
        tool_id=TOOL_ID,
        name="Example background task",
        fn=worker,
    )
