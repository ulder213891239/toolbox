from __future__ import annotations

import copy
import json
import re
from dataclasses import dataclass
from typing import Any
import httpx
from fastapi import FastAPI
from mcp import types
from mcp.server.lowlevel import Server

TOOLS_PREFIX = "/api/tools/"
SYSTEM_TASK_ROUTES: dict[str, str] = {
    "/api/tasks": "list_tasks",
    "/api/tasks/{task_id}": "get_task",
}


@dataclass
class McpRouteBinding:
    mcp_name: str
    tool_id: str
    method: str
    path: str
    description: str
    input_schema: dict[str, Any]
    path_keys: set[str]
    query_keys: set[str]
    body_keys: set[str]
    has_json_body: bool


def _sanitize_name(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw).strip("_")
    return cleaned or "tool"


def _resolve_refs(node: Any, root_schema: dict[str, Any], seen: set[str] | None = None) -> Any:
    """Inline local JSON Schema `$ref` pointers so every MCP client gets a self-contained schema."""
    if seen is None:
        seen = set()

    if isinstance(node, list):
        return [_resolve_refs(item, root_schema, seen) for item in node]

    if not isinstance(node, dict):
        return node

    if "$ref" in node and isinstance(node["$ref"], str):
        ref = node["$ref"]
        if ref.startswith("#/") and ref not in seen:
            target: Any = root_schema
            for part in ref[2:].split("/"):
                if isinstance(target, dict) and part in target:
                    target = target[part]
                else:
                    target = None
                    break
            if isinstance(target, dict):
                merged = copy.deepcopy(target)
                for k, v in node.items():
                    if k != "$ref":
                        merged[k] = v
                return _resolve_refs(merged, root_schema, seen | {ref})

    return {
        k: _resolve_refs(v, root_schema, seen)
        for k, v in node.items()
        if k != "$defs"
    }


def _returns_task_record(op_spec: dict[str, Any]) -> bool:
    responses = op_spec.get("responses", {})
    if not isinstance(responses, dict):
        return False
    for code in ("200", "201", "202"):
        resp_spec = responses.get(code)
        if not isinstance(resp_spec, dict):
            continue
        schema = resp_spec.get("content", {}).get("application/json", {}).get("schema")
        if schema and "TaskRecord" in json.dumps(schema):
            return True
    return False


def _compile_route_binding(
    *,
    tool_id: str,
    action_slug: str,
    route_path: str,
    method: str,
    op_spec: dict[str, Any],
    openapi: dict[str, Any],
    used_names: set[str],
) -> McpRouteBinding:
    method_lower = method.lower()
    base_name = _sanitize_name(f"{tool_id}__{action_slug}")
    mcp_name = base_name
    if mcp_name in used_names:
        mcp_name = _sanitize_name(f"{base_name}_{method_lower}")
    used_names.add(mcp_name)

    properties: dict[str, Any] = {}
    required: list[str] = []
    path_keys: set[str] = set()
    query_keys: set[str] = set()
    body_keys: set[str] = set()
    has_json_body = False

    # Path and query parameters
    for param in op_spec.get("parameters", []):
        p_in = param.get("in")
        p_name = param.get("name")
        if not p_name or p_in not in {"path", "query"}:
            continue
        p_schema = _resolve_refs(param.get("schema", {"type": "string"}), openapi)
        if param.get("description") and "description" not in p_schema:
            p_schema["description"] = param["description"]
        properties[p_name] = p_schema
        if param.get("required"):
            required.append(p_name)
        if p_in == "path":
            path_keys.add(p_name)
        else:
            query_keys.add(p_name)

    # JSON request body
    req_body = op_spec.get("requestBody", {})
    json_content = req_body.get("content", {}).get("application/json", {})
    if "schema" in json_content:
        has_json_body = True
        body_schema = _resolve_refs(json_content["schema"], openapi)
        if body_schema.get("type") == "object" and isinstance(body_schema.get("properties"), dict):
            for prop_name, prop_schema in body_schema["properties"].items():
                properties[prop_name] = prop_schema
                body_keys.add(prop_name)
            for req_key in body_schema.get("required", []):
                if req_key not in required:
                    required.append(req_key)
        else:
            properties["payload"] = body_schema
            body_keys.add("payload")
            if req_body.get("required"):
                required.append("payload")

    input_schema: dict[str, Any] = {
        "type": "object",
        "properties": properties,
    }
    if required:
        input_schema["required"] = required

    summary = str(op_spec.get("summary") or "").strip()
    desc = str(op_spec.get("description") or "").strip()
    combined_desc = desc or summary or f"Toolbox tool '{tool_id}' ({method} {route_path})"
    if summary and desc and summary not in desc:
        combined_desc = f"{summary}: {desc}"

    return McpRouteBinding(
        mcp_name=mcp_name,
        tool_id=tool_id,
        method=method,
        path=route_path,
        description=combined_desc,
        input_schema=input_schema,
        path_keys=path_keys,
        query_keys=query_keys,
        body_keys=body_keys,
        has_json_body=has_json_body,
    )


def extract_mcp_bindings(
    app: FastAPI,
    allowed_tools: set[str] | None = None,
    include_system_tasks: bool | None = None,
) -> list[McpRouteBinding]:
    """
    Auto-discover every FastAPI route mounted under `/api/tools/<tool_id>/...`
    and compile it into an MCP tool binding using FastAPI's OpenAPI schema.

    Add `tags=["no-mcp"]` to any route that should stay web-only.
    System task polling routes (`system__get_task`, `system__list_tasks`) are
    automatically included when all tools are exposed, when `"system"` is in
    `allowed_tools`, or when any exposed tool returns a `TaskRecord`.
    """
    openapi = app.openapi()
    paths_spec = openapi.get("paths", {})
    bindings: list[McpRouteBinding] = []
    used_names: set[str] = set()
    has_async_task_tool = False

    for route_path, path_spec in sorted(paths_spec.items()):
        if not isinstance(route_path, str) or not route_path.startswith(TOOLS_PREFIX):
            continue
        if not isinstance(path_spec, dict):
            continue

        rel = route_path[len(TOOLS_PREFIX):].strip("/")
        parts = rel.split("/")
        tool_id = parts[0] if parts else "unknown"
        if allowed_tools and tool_id not in allowed_tools:
            continue

        for method_lower, op_spec in sorted(path_spec.items()):
            method = method_lower.upper()
            if method not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                continue
            if not isinstance(op_spec, dict):
                continue

            tags = {str(t) for t in op_spec.get("tags", [])}
            if "no-mcp" in tags:
                continue

            action_slug = "_".join(p.strip("{}") for p in parts[1:] if p) or str(
                op_spec.get("operationId") or "run"
            )
            if _returns_task_record(op_spec):
                has_async_task_tool = True

            bindings.append(
                _compile_route_binding(
                    tool_id=tool_id,
                    action_slug=action_slug,
                    route_path=route_path,
                    method=method,
                    op_spec=op_spec,
                    openapi=openapi,
                    used_names=used_names,
                )
            )

    should_include_tasks = (
        include_system_tasks
        if include_system_tasks is not None
        else (allowed_tools is None or "system" in allowed_tools or has_async_task_tool)
    )
    if should_include_tasks:
        for route_path, action_slug in sorted(SYSTEM_TASK_ROUTES.items()):
            path_spec = paths_spec.get(route_path)
            if not isinstance(path_spec, dict):
                continue
            op_spec = path_spec.get("get")
            if not isinstance(op_spec, dict):
                continue
            bindings.append(
                _compile_route_binding(
                    tool_id="system",
                    action_slug=action_slug,
                    route_path=route_path,
                    method="GET",
                    op_spec=op_spec,
                    openapi=openapi,
                    used_names=used_names,
                )
            )

    return bindings


def create_mcp_server(
    app: FastAPI,
    allowed_tools: set[str] | None = None,
) -> Server:
    """Create a standard MCP Server that auto-exposes FastAPI tool routes."""
    bindings = extract_mcp_bindings(app, allowed_tools=allowed_tools)
    binding_map = {b.mcp_name: b for b in bindings}

    mcp_tools = [
        types.Tool(
            name=b.mcp_name,
            description=b.description,
            input_schema=b.input_schema,
        )
        for b in bindings
    ]

    async def on_list_tools(_ctx: Any, _params: Any) -> types.ListToolsResult:
        return types.ListToolsResult(tools=mcp_tools)

    async def on_call_tool(_ctx: Any, params: types.CallToolRequestParams) -> types.CallToolResult:
        binding = binding_map.get(params.name)
        if not binding:
            return types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Unknown MCP tool: {params.name}")],
                is_error=True,
            )

        args = dict(params.arguments or {})
        url_path = binding.path
        for key in binding.path_keys:
            if key in args:
                url_path = url_path.replace(f"{{{key}}}", str(args[key]))

        query_params = {k: args[k] for k in binding.query_keys if k in args}
        json_body: Any = None
        if binding.has_json_body:
            if binding.body_keys == {"payload"} and "payload" in args:
                json_body = args["payload"]
            else:
                json_body = {
                    k: args[k]
                    for k in binding.body_keys
                    if k in args
                }

        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://toolbox.local") as client:
            resp = await client.request(
                method=binding.method,
                url=url_path,
                params=query_params or None,
                json=json_body if binding.has_json_body else None,
            )

        is_error = resp.status_code >= 400
        try:
            parsed = resp.json()
            text = json.dumps(parsed, ensure_ascii=False, indent=2)
            structured = parsed if isinstance(parsed, dict) and not is_error else None
        except Exception:
            text = resp.text
            structured = None

        return types.CallToolResult(
            content=[types.TextContent(type="text", text=text)],
            structured_content=structured,
            is_error=is_error,
        )

    def get_tool_input_schema(tool_name: str) -> dict[str, Any] | None:
        b = binding_map.get(tool_name)
        return b.input_schema if b else None

    return Server(
        name="local-toolbox",
        version="0.1.0",
        description="Auto-exposed MCP server for personal offline toolbox",
        instructions=(
            "This MCP server automatically exposes local tools registered under "
            "backend/app/tools/. Prefer these deterministic local tools for accurate "
            "computation, file/media processing, and domain-specific queries. "
            "If a tool starts a background task and returns a task object with an `id` "
            "and status `pending`/`running`, call `system__get_task` with that `task_id` "
            "(and `wait_seconds`, e.g. 10) to retrieve the completed result."
        ),
        get_tool_input_schema=get_tool_input_schema,
        on_list_tools=on_list_tools,
        on_call_tool=on_call_tool,
    )
