# Tool Development Guide (`TOOL_GUIDE.md`)

这份规范用于指导后续快速往工具箱里添加新工具（**同时自动服务网页工具箱 + AI Agent MCP 调用**）。

## 核心原则

1. **一工具一目录，自动发现（支持公开/私有隔离）**：
   - 后端自动扫描 `backend/app/tools/*/router.py` 以及被 `.gitignore` 忽略的本地私有目录 `backend/app/tools_private/*/router.py`（也可通过环境变量 `TOOLBOX_PRIVATE_TOOLS_DIR` 指定额外目录）→ 自动挂载为 HTTP API (`/api/tools/<TOOL_ID>/*`) **并自动封装为 MCP Tools**（供 `agy` CLI 等 Agent 直接调用）。
   - 前端自动扫描 `frontend/src/tools/*/index.tsx` 和 `frontend/src/tools_private/*/index.tsx` → 自动注册到网页侧边栏与 `Ctrl+K` 搜索。
2. **MCP 优先（Agent-First）**：
   - 如果你主要通过 `agy` CLI 调用，可以只写后端（`-BackendOnly`），完全不用写前端页面。
   - 只要给 Pydantic 字段写清晰的 `Field(description=...)`、给路由函数写一句 docstring，框架就会自动生成标准 MCP JSON Schema，**零重复封装代码**。
   - 如果某个接口只给网页前端用、不想暴露给 Agent，在路由装饰器加上 `tags=["no-mcp"]` 即可隐藏。

---

## 一键创建新工具

```powershell
# 1) 纯后端 + 自动 MCP 工具（最推荐给 agy CLI 使用，不生成前端页面）
.\scripts\new-tool.ps1 -Id pdf-merge -Name "PDF 合并" -Category media -Description "合并多个本地 PDF 文件" -BackendOnly

# 2) 前后端全栈工具（网页 + 自动 MCP 双入口）
.\scripts\new-tool.ps1 -Id image-compress -Name "图片压缩" -Category media -Description "批量压缩本地图片" -WithBackend

# 3) 仅纯前端小工具（仅网页，不暴露 MCP）
.\scripts\new-tool.ps1 -Id json-format -Name "JSON 格式化" -Category dev -Description "校验、格式化与压缩 JSON"

# 4) 私有或魔改第三方仓库的工具（放入 tools_private/，本地自动变 MCP，永远不提交到 Git）
.\scripts\new-tool.ps1 -Id custom-repo -Name "魔改工具" -Category ai -Description "封装本地魔改仓库" -BackendOnly -Private
```

---

## 查看与注册到 `agy` CLI

```powershell
# 查看当前自动封装出的所有 MCP Tools
Push-Location backend; .\.venv\Scripts\python.exe -m app.mcp_server --list; Pop-Location

# 预览将要写入 ~/.gemini/config/mcp_config.json 的配置
.\scripts\register-agy-mcp.ps1 -DryRun

# 一键写入 agy CLI 全局 MCP 配置（保留已有其他 MCP 服务器）
.\scripts\register-agy-mcp.ps1
```

如果以后工具很多，可以通过 `-Tools "fortune-telling,pdf-merge"` 只把指定工具暴露给 Agent，节省上下文 Token。

---

## 接入外部 GitHub 仓库的常见套路

- **Python 仓库**：安装到 `backend\.venv`（或放进 `backend/app/tools/<id>/vendor/`），在 `router.py` 写薄接口 → 自动变 MCP。
- **Node / JS / TS 仓库**（如 `iztro` 紫微斗数）：在工具目录下放独立的 `package.json` + `.mjs` 桥接脚本（自带依赖，不耦合 `frontend/`），从 `router.py` 用 `subprocess.run(["node", ...])` 调用（详见 `backend/app/tools/fortune_telling/ziwei_bridge.mjs`）→ 同样自动变 MCP。
- **命令行工具（FFmpeg / CLI 可执行文件）**：从 `request.app.state.settings_store.load()` 读取路径并调用 → 自动变 MCP。

---

## 后端共享底座能力

### 1. 读取全局设置

```python
from fastapi import APIRouter, Request

router = APIRouter()

@router.post("/run")
def run(request: Request):
    settings = request.app.state.settings_store.load()
    output_dir = settings.default_output_dir
    ffmpeg = settings.ffmpeg_path
    ollama_url = settings.ollama_base_url
```

### 2. 提交后台长任务（带进度条与实时日志）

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

> 只要暴露给 MCP 的工具里有任意接口返回 `TaskRecord`，MCP 桥接器会自动附带 `system__get_task`（支持 `wait_seconds` 等待完成）和 `system__list_tasks`，让 AI Agent 拿到 `task_id` 后能直接查到最终结果。
