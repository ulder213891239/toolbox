from __future__ import annotations

import json
import threading
from pathlib import Path
from pydantic import BaseModel, Field

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
DATA_DIR = PROJECT_ROOT / "data"
DEFAULT_SETTINGS_FILE = DATA_DIR / "settings.json"


class AppSettings(BaseModel):
    """Shared offline settings accessible by all tools."""

    default_output_dir: str = Field(
        default_factory=lambda: str(DATA_DIR / "outputs"),
        description="Default folder where tools write output files",
    )
    ffmpeg_path: str = Field(
        default="ffmpeg",
        description="Executable path or command name for FFmpeg",
    )
    ollama_base_url: str = Field(
        default="http://127.0.0.1:11434",
        description="Local Ollama server URL for offline AI tools",
    )
    custom: dict[str, str] = Field(
        default_factory=dict,
        description="Arbitrary key-value settings for custom tools",
    )


class SettingsStore:
    def __init__(self, settings_file: Path = DEFAULT_SETTINGS_FILE) -> None:
        self.settings_file = settings_file
        self._lock = threading.Lock()

    def load(self) -> AppSettings:
        with self._lock:
            if not self.settings_file.exists():
                settings = AppSettings()
                self._save_unlocked(settings)
                return settings
            try:
                raw = json.loads(self.settings_file.read_text(encoding="utf-8"))
                return AppSettings.model_validate(raw)
            except Exception:
                return AppSettings()

    def save(self, settings: AppSettings) -> AppSettings:
        with self._lock:
            self._save_unlocked(settings)
            return settings

    def _save_unlocked(self, settings: AppSettings) -> None:
        self.settings_file.parent.mkdir(parents=True, exist_ok=True)
        self.settings_file.write_text(
            json.dumps(settings.model_dump(), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
