from __future__ import annotations

from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import DEFAULT_SETTINGS_FILE, PROJECT_ROOT, SettingsStore
from app.core.loader import discover_and_mount_tools
from app.core.system_router import system_router


def create_app(
    settings_file: Path = DEFAULT_SETTINGS_FILE,
    extra_tool_dirs: list[Path] | None = None,
) -> FastAPI:
    app = FastAPI(
        title="Local Toolbox API",
        version="0.1.0",
        description="Offline-first personal toolbox backend",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8765",
            "http://127.0.0.1:8765",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.settings_store = SettingsStore(settings_file=settings_file)
    app.state.tool_load_report = discover_and_mount_tools(app, extra_tool_dirs=extra_tool_dirs)
    app.include_router(system_router)

    # Optional single-process offline mode: serve built frontend if `frontend/dist` exists.
    dist_dir = PROJECT_ROOT / "frontend" / "dist"
    if dist_dir.exists() and (dist_dir / "index.html").exists():
        assets_dir = dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            candidate = dist_dir / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
