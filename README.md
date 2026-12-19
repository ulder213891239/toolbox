# Local Toolbox · 离线个人工具箱

一个以**完全离线、高扩展性（插件化自动发现）**为核心设计的个人工具箱底座。

- **前端界面**（React + TypeScript + Vite）：零在线字体/CDN 依赖，支持暗色/亮色主题、分类导航、`Ctrl+K` 全局搜索、收藏与最近使用。
- **本地 Python 引擎**（FastAPI）：为文件批处理、音视频/PDF（FFmpeg）、OCR 与本地 AI（Ollama 等）提供后端底座，内置异步长任务进度引擎、共享设置持久化与本地路径直开能力。

## 快速启动

### 开发模式（热重载，推荐平时边加工具边用）

```powershell
.\start.ps1
```

首次运行会自动创建 `backend\.venv` 并安装前后端依赖，随后自动打开浏览器 `http://127.0.0.1:5173`。

### 单进程离线模式（打包前端，仅启动一个 Python 进程）

```powershell
.\start.ps1 -Prod
```

构建 `frontend/dist` 后由 FastAPI 直接在 `http://127.0.0.1:8765` 提供完整界面与接口。

## 新增工具

新增一个工具只需要生成独立目录，**无需修改导航栏或主路由**：

```powershell
# 纯前端工具
.\scripts\new-tool.ps1 -Id my-tool -Name "我的工具" -Category dev

# 带 Python 后端能力的工具
.\scripts\new-tool.ps1 -Id media-batch -Name "批量转码" -Category media -WithBackend
```

详见 [TOOL_GUIDE.md](./TOOL_GUIDE.md)。

## 目录结构

```text
toolbox/
├── frontend/                  # React + TypeScript + Vite 离线界面
│   └── src/
│       ├── core/              # 自动注册表、API 封装、长任务 Hook、本地存储
│       ├── components/        # 外壳布局、Ctrl+K 搜索、首页、设置中心
│       └── tools/             # 【每个工具一个独立目录，自动发现】
├── backend/                   # Python FastAPI 本地引擎
│   ├── app/
│   │   ├── core/              # 自动路由发现、异步任务队列、设置持久化
│   │   └── tools/             # 【每个后端工具一个独立目录，自动挂载】
│   └── tests/                 # pytest 单元测试
├── scripts/
│   └── new-tool.ps1           # 一键生成新工具模板
├── start.ps1                  # 一键启动（开发双服务 / -Prod 单进程）
└── TOOL_GUIDE.md              # 新增工具规范指南
```
