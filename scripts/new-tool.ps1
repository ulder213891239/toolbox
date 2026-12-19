param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^[a-z0-9]+(-[a-z0-9]+)*$")]
    [string]$Id,

    [Parameter(Mandatory = $true)]
    [string]$Name,

    [ValidateSet("dev", "media", "ai", "daily", "example")]
    [string]$Category = "dev",

    [string]$Description = "Offline tool description",

    [switch]$WithBackend,

    [switch]$BackendOnly,

    [switch]$Private
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$SnakeId = $Id -replace "-", "_"
$NeedBackend = $WithBackend -or $BackendOnly
$FrontendFolder = if ($Private) { "tools_private" } else { "tools" }
$BackendFolder = if ($Private) { "tools_private" } else { "tools" }

if (-not $BackendOnly) {
    $FrontendToolDir = Join-Path $Root "frontend\src\$FrontendFolder\$Id"
    if (Test-Path $FrontendToolDir) {
        throw "Frontend tool directory already exists: $FrontendToolDir"
    }

    $Parts = $Id -split "-"
    $ComponentName = (($Parts | ForEach-Object { $_.Substring(0, 1).ToUpper() + $_.Substring(1) }) -join "") + "Tool"
    New-Item -ItemType Directory -Path $FrontendToolDir -Force | Out-Null
    $RequiresBackendLiteral = if ($NeedBackend) { "true" } else { "false" }

    $MetaContent = @"
import { Wrench } from 'lucide-react';
import type { ToolMeta } from '../../core/types';

export const meta: ToolMeta = {
  id: '$Id',
  name: '$Name',
  description: '$Description',
  category: '$Category',
  icon: Wrench,
  keywords: ['$Id', '$Name'],
  requiresBackend: $RequiresBackendLiteral,
};
"@

    if ($NeedBackend) {
        $IndexContent = @"
import { useState } from 'react';
import { Play } from 'lucide-react';
import { api } from '../../core/api';
import type { ToolDefinition } from '../../core/types';
import { meta } from './meta';

interface RunResponse {
  ok: boolean;
  message: string;
}

function $ComponentName() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<RunResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRun = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.postTool<RunResponse>(meta.id, 'run', { input });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel form-stack">
      <label className="field">
        <span className="field-label">Input</span>
        <input
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter input..."
        />
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" disabled={loading} onClick={handleRun}>
          <Play size={14} /> {loading ? 'Running...' : 'Run'}
        </button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {result && <pre className="mini-pre">{JSON.stringify(result, null, 2)}</pre>}
    </section>
  );
}

const tool: ToolDefinition = {
  meta,
  component: $ComponentName,
};

export default tool;
"@
    } else {
        $IndexContent = @"
import { useState } from 'react';
import type { ToolDefinition } from '../../core/types';
import { meta } from './meta';

function $ComponentName() {
  const [input, setInput] = useState('');

  return (
    <section className="panel form-stack">
      <label className="field">
        <span className="field-label">Input</span>
        <input
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter input..."
        />
      </label>
      <pre className="mini-pre">{input || 'Ready.'}</pre>
    </section>
  );
}

const tool: ToolDefinition = {
  meta,
  component: $ComponentName,
};

export default tool;
"@
    }

    [System.IO.File]::WriteAllText((Join-Path $FrontendToolDir "meta.ts"), $MetaContent, $Utf8NoBom)
    [System.IO.File]::WriteAllText((Join-Path $FrontendToolDir "index.tsx"), $IndexContent, $Utf8NoBom)
    Write-Host "[created] Frontend tool: frontend\src\$FrontendFolder\$Id" -ForegroundColor Green
}

if ($NeedBackend) {
    $BackendToolDir = Join-Path $Root "backend\app\$BackendFolder\$SnakeId"
    if (Test-Path $BackendToolDir) {
        throw "Backend tool directory already exists: $BackendToolDir"
    }
    New-Item -ItemType Directory -Path $BackendToolDir -Force | Out-Null

    $RouterContent = @"
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

TOOL_ID = "$Id"
router = APIRouter()


class RunRequest(BaseModel):
    input: str = Field(..., description="Input payload for $Id")


@router.post("/run")
def run_tool(payload: RunRequest) -> dict:
    """$Description (auto-exposed as an MCP tool for AI agents)."""
    return {
        "ok": True,
        "message": f"Handled by ${Id}: {payload.input}",
    }
"@
    [System.IO.File]::WriteAllText((Join-Path $BackendToolDir "__init__.py"), "", $Utf8NoBom)
    [System.IO.File]::WriteAllText((Join-Path $BackendToolDir "router.py"), $RouterContent, $Utf8NoBom)
    Write-Host "[created] Backend + auto-MCP router: backend\app\$BackendFolder\$SnakeId\router.py" -ForegroundColor Green
    if ($Private) {
        Write-Host "[private] Placed under git-ignored $BackendFolder/; auto-discovered locally without being committed." -ForegroundColor Yellow
    }
    Write-Host "[mcp] Auto-exposed MCP tool name: ${Id}__run" -ForegroundColor Cyan
}

if ($BackendOnly) {
    Write-Host "[done] Verify MCP discovery with: .\backend\.venv\Scripts\python.exe -m app.mcp_server --list" -ForegroundColor Cyan
} else {
    Write-Host "[done] Refresh your browser to see '$Name' automatically registered." -ForegroundColor Cyan
}
