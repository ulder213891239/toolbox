from __future__ import annotations

import httpx
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.core.tasks import TaskContext, TaskRecord, task_manager

TOOL_ID = "fortune-telling"
router = APIRouter()


class AiInterpretRequest(BaseModel):
    chart_markdown: str = Field(..., min_length=10, max_length=20000)
    question: str = Field(default="请综合分析整体命盘特点、优势与近期需要注意的方向。", max_length=1000)
    model: str = Field(..., min_length=1, max_length=120)


@router.get("/ollama-models")
def list_ollama_models(request: Request) -> dict:
    """Query locally installed Ollama models using the shared toolbox setting."""
    settings = request.app.state.settings_store.load()
    base_url = settings.ollama_base_url.rstrip("/")
    try:
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(f"{base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()
            models = [m["name"] for m in data.get("models", []) if isinstance(m, dict) and m.get("name")]
            return {
                "available": True,
                "base_url": base_url,
                "models": models,
                "error": None,
            }
    except Exception as exc:
        return {
            "available": False,
            "base_url": base_url,
            "models": [],
            "error": f"未能连接本地 Ollama ({base_url}): {exc}",
        }


@router.post("/ai-interpret", response_model=TaskRecord)
def start_ai_interpret(payload: AiInterpretRequest, request: Request) -> TaskRecord:
    """Run offline AI interpretation via local Ollama in the background task queue."""
    settings = request.app.state.settings_store.load()
    base_url = settings.ollama_base_url.rstrip("/")

    full_prompt = (
        "你是一位精通子平八字与紫微斗数的命理顾问。请严格基于下方由确定性历法算法排出的命盘事实数据进行分析，"
        "不要自行篡改干支、星曜或四化。请用通俗、客观、有条理的中文解读，避免故弄玄虚和绝对化恐吓，结尾附一句理性参考提示。\n\n"
        f"{payload.chart_markdown}\n\n"
        f"## 咨询问题\n{payload.question.strip()}\n"
    )

    def worker(ctx: TaskContext) -> dict:
        ctx.log(f"Connecting to local Ollama at {base_url} with model '{payload.model}'")
        ctx.update(20, f"正在调用本地模型 {payload.model} 生成解盘…")
        with httpx.Client(timeout=180.0) as client:
            resp = client.post(
                f"{base_url}/api/generate",
                json={
                    "model": payload.model,
                    "prompt": full_prompt,
                    "stream": False,
                },
            )
            resp.raise_for_status()
            data = resp.json()
        answer = str(data.get("response", "")).strip()
        if not answer:
            raise RuntimeError("Ollama returned an empty response")
        ctx.log(f"Received {len(answer)} characters from {payload.model}")
        ctx.update(100, "解盘完成")
        return {
            "model": payload.model,
            "answer": answer,
        }

    return task_manager.submit(
        tool_id=TOOL_ID,
        name=f"Ollama 解盘 ({payload.model})",
        fn=worker,
    )
