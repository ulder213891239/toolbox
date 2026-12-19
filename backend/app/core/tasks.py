from __future__ import annotations

import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Literal
from pydantic import BaseModel, Field

TaskStatus = Literal["pending", "running", "completed", "failed"]


class TaskRecord(BaseModel):
    id: str
    tool_id: str
    name: str
    status: TaskStatus = "pending"
    progress: int = 0
    message: str = ""
    logs: list[str] = Field(default_factory=list)
    result: Any = None
    error: str | None = None
    created_at: float
    updated_at: float


class TaskContext:
    """Passed to background worker functions to report progress and logs."""

    def __init__(self, manager: TaskManager, task_id: str) -> None:
        self._manager = manager
        self.task_id = task_id

    def update(self, progress: int, message: str = "") -> None:
        clamped = max(0, min(100, int(progress)))
        self._manager._mutate(
            self.task_id,
            progress=clamped,
            message=message,
        )

    def log(self, line: str) -> None:
        self._manager._append_log(self.task_id, line)


class TaskManager:
    """Lightweight in-memory background runner for media, batch file, and AI tasks."""

    def __init__(self, max_workers: int = 4) -> None:
        self._executor = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="toolbox-task")
        self._lock = threading.Lock()
        self._tasks: dict[str, TaskRecord] = {}
        self._events: dict[str, threading.Event] = {}

    def submit(
        self,
        tool_id: str,
        name: str,
        fn: Callable[[TaskContext], Any],
    ) -> TaskRecord:
        now = time.time()
        task_id = uuid.uuid4().hex[:12]
        record = TaskRecord(
            id=task_id,
            tool_id=tool_id,
            name=name,
            status="pending",
            progress=0,
            message="Queued",
            created_at=now,
            updated_at=now,
        )
        done_event = threading.Event()
        with self._lock:
            self._tasks[task_id] = record
            self._events[task_id] = done_event

        def _runner() -> None:
            ctx = TaskContext(self, task_id)
            self._mutate(task_id, status="running", message="Running")
            try:
                result = fn(ctx)
                self._mutate(
                    task_id,
                    status="completed",
                    progress=100,
                    message="Completed",
                    result=result,
                )
            except Exception as exc:
                self._append_log(task_id, f"ERROR: {exc}")
                self._mutate(
                    task_id,
                    status="failed",
                    message=str(exc),
                    error=str(exc),
                )
            finally:
                done_event.set()

        self._executor.submit(_runner)
        return record.model_copy(deep=True)

    def get(self, task_id: str) -> TaskRecord | None:
        with self._lock:
            rec = self._tasks.get(task_id)
            return rec.model_copy(deep=True) if rec else None

    def wait(self, task_id: str, timeout: float = 0.0) -> TaskRecord | None:
        """Return task state, optionally waiting up to `timeout` seconds for completion."""
        with self._lock:
            rec = self._tasks.get(task_id)
            event = self._events.get(task_id)
            if not rec:
                return None
            is_finished = rec.status in ("completed", "failed")
            snapshot = rec.model_copy(deep=True)

        if is_finished or timeout <= 0 or event is None:
            return snapshot

        event.wait(timeout=timeout)
        return self.get(task_id)

    def list_recent(self, limit: int = 20) -> list[TaskRecord]:
        with self._lock:
            ordered = sorted(
                self._tasks.values(),
                key=lambda item: item.created_at,
                reverse=True,
            )[:limit]
            return [rec.model_copy(deep=True) for rec in ordered]

    def _mutate(self, task_id: str, **changes: Any) -> None:
        with self._lock:
            rec = self._tasks.get(task_id)
            if not rec:
                return
            for key, value in changes.items():
                setattr(rec, key, value)
            rec.updated_at = time.time()

    def _append_log(self, task_id: str, line: str) -> None:
        with self._lock:
            rec = self._tasks.get(task_id)
            if not rec:
                return
            rec.logs.append(line)
            if len(rec.logs) > 200:
                rec.logs = rec.logs[-200:]
            rec.updated_at = time.time()


task_manager = TaskManager()
