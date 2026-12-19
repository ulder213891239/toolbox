# Local Toolbox · 离线个人工具箱（Web + 自动 MCP 工厂）

一个以**完全离线、高扩展性（插件化自动发现）**为核心设计的个人工具箱：
- **对 AI Agent（如 `agy` CLI）**：后端 `backend/app/tools/*/router.py` 里的所有工具接口会自动反射封装为 **标准 Stdio MCP Server**，只需配置 1 个 MCP，以后每加一个工具自动可用。
- **对人工交互**：配套 React + TypeScript + Vite 离线网页界面（零在线 CDN/字体、暗/亮主题、`Ctrl+K` 搜索、设置中心）。

---

## 一键接入 `agy` CLI（MCP 模式）

```powershell
cd <path-to-toolbox>

# 1) 查看当前已自动封装为 MCP 的工具清单
Push-Location backend; .\.venv\Scripts\python.exe -m app.mcp_server --list; Pop-Location

# 2) 一键注册到 ~/.gemini/config/mcp_config.json（保留已有配置）
.\scripts\register-agy-mcp.ps1
```

注册后重启 `agy` CLI，就能直接让 Agent 调用你在 `backend/app/tools/`（以及本地私有目录 `backend/app/tools_private/`）中编写的确定性工具（如内置示例 `example-hello__echo`、`example-hello__demo-task` 及 `system__get_task`），**无需常驻后台进程**。

---

## 启动网页界面（可选）

```powershell
# 开发模式（热重载，访问 http://127.0.0.1:5173）
.\start.ps1

# 单进程离线模式（访问 http://127.0.0.1:8765）
.\start.ps1 -Prod
```

---

## 新增工具

```powershell
# 纯后端 + 自动 MCP 工具（专供 agy CLI，不写前端）
.\scripts\new-tool.ps1 -Id my-tool -Name "我的工具" -Category dev -BackendOnly

# 私有/魔改第三方工具（自动写入 .gitignore 忽略的 tools_private/，本地自动变 MCP 但不会提交）
.\scripts\new-tool.ps1 -Id my-private-tool -Name "私有工具" -Category dev -BackendOnly -Private

# 网页 + 自动 MCP 双入口工具
.\scripts\new-tool.ps1 -Id media-batch -Name "批量转码" -Category media -WithBackend
```

详细规范见 [TOOL_GUIDE.md](./TOOL_GUIDE.md)。

---

## 目录结构

```text
toolbox/
├── backend/                   # Python FastAPI + 自动 MCP 引擎
│   ├── app/
│   │   ├── core/              # 自动路由发现、FastAPI→MCP 自动桥接、长任务引擎、设置存储
│   │   ├── mcp_server.py      # 标准 Stdio MCP Server 入口
│   │   ├── tools/             # 【公开工具：每个工具一个独立目录，自动挂载 API + 自动变 MCP】
│   │   └── tools_private/     # 【本地私有/魔改工具：.gitignore 忽略，本地同样自动变 MCP】
│   └── tests/                 # pytest 单元测试 + 真实 MCP Stdio 端到端测试
├── frontend/                  # 可选的离线 Web 控制台（React + TypeScript + Vite）
├── scripts/
│   ├── new-tool.ps1           # 一键生成新工具模板（支持 -BackendOnly / -Private）
│   └── register-agy-mcp.ps1   # 一键注册到 agy CLI 全局 mcp_config.json
├── start.ps1                  # 一键启动网页与后端
├── LICENSE                    # MIT License
└── TOOL_GUIDE.md              # 开发与 MCP 封装规范
```

---

## License

本项目采用 [MIT License](./LICENSE) 开源。若你在本地基于其他第三方仓库魔改了私有工具，建议放入 `backend/app/tools_private/`（已被 `.gitignore` 忽略），既可本地自动加载为 MCP，又不会意外推送到公开仓库。
