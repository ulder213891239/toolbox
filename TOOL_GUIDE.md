# Tool Development Guide (`TOOL_GUIDE.md`)

这份规范用于指导后续快速往工具箱里添加新工具（也方便直接让 AI 助手按统一标准扩展）。

## 核心原则

1. **一工具一目录**：每个工具的代码高度内聚在自己的文件夹里，不修改导航栏、路由或注册表。
2. **自动发现**：
   - 前端自动扫描 `frontend/src/tools/*/index.tsx`，读取默认导出的 `ToolDefinition`。
   - 后端自动扫描 `backend/app/tools/*/router.py`，挂载导出的 `router: APIRouter` 到 `/api/tools/<TOOL_ID>`。
3. **纯前端优先，重任务下沉后端**：
   - 文本处理、JSON、编解码、正则、时间戳、单位换算等 → **纯前端工具**（`requiresBackend: false`）。
   - 批量本地文件处理、FFmpeg 音视频、PDF/OCR、本地 AI 模型调用 → **前端界面 + Python 后端路由**（`requiresBackend: true`）。

---

## 一键创建新工具

在项目根目录执行：

```powershell
# 1) 创建纯前端工具
.\scripts\new-tool.ps1 -Id json-format -Name "JSON 格式化" -Category dev -Description "校验、格式化与压缩 JSON"

# 2) 创建带 Python 后端的工具
.\scripts\new-tool.ps1 -Id pdf-merge -Name "PDF 合并" -Category media -Description "离线批量合并本地 PDF" -WithBackend
```

支持的 `-Category` 值：`dev`（开发与文本）、`media`（文件与媒体）、`ai`（AI 与自动化）、`daily`（日常效率）、`example`（示例）。

---

## 后端共享底座能力

### 1. 读取全局设置（FFmpeg 路径 / Ollama 地址 / 默认输出目录）

```python
from fastapi import APIRouter, Request

router = APIRouter()

@router.post("/run")
def run(request: Request):
    settings = request.app.state.settings_store.load()
    output_dir = settings.default_output_dir
    ffmpeg = settings.ffmpeg_path
    ollama_url = settings.ollama_base_url
    ...
```

### 2. 提交异步长任务（带进度条与实时日志）

后端使用 `task_manager.submit(...)`：

```python
from app.core.tasks import TaskContext, TaskRecord, task_manager

@router.post("/start", response_model=TaskRecord)
def start_job() -> TaskRecord:
    def worker(ctx: TaskContext) -> dict:
        ctx.log("开始处理...")
        ctx.update(50, "处理中")
        return {"output_path": "..."}

    return task_manager.submit(tool_id=TOOL_ID, name="批处理任务", fn=worker)
```

前端直接使用 `useTaskRunner()` 自动轮询进度：

```tsx
const taskRunner = useTaskRunner();
taskRunner.start(() => api.postTool<TaskRecord>(meta.id, 'start', payload));
```

### 3. 在系统资源管理器中打开输出目录

前端调用 `api.openPath(outputPath)` 即可直接在 Windows 资源管理器里定位文件/文件夹。

### 4. 删除不需要的示例工具

当你添加了真实工具后，随时可以直接删除以下两个目录，框架会自动移除它们：
- `frontend/src/tools/example-hello/`
- `backend/app/tools/example_hello/`
