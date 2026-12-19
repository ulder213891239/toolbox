# Local Private Tools (`tools_private/`)

Put your private scripts, personal automations, or modified third-party repositories here:

```text
backend/app/tools_private/<my_tool>/router.py
```

- Everything in this directory (except this `README.md`) is ignored by `.gitignore` and will **never** be committed to the public repository.
- On startup, `backend/app/core/loader.py` automatically discovers all `router.py` files here, mounts them at `/api/tools/<TOOL_ID>/*`, and exposes them to the MCP server just like public tools.
- You can also point `TOOLBOX_PRIVATE_TOOLS_DIR` to an external folder (separate multiple paths with `;` on Windows or `:` on macOS/Linux).
- Scaffold a new private tool with:

```powershell
.\scripts\new-tool.ps1 -Id my-private-tool -Name "私有工具" -Category dev -BackendOnly -Private
```
