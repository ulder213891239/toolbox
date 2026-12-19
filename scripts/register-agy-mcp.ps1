param(
    [string]$ServerName = "toolbox",
    [string]$Tools = "",
    [string]$ConfigPath = (Join-Path $HOME ".gemini\config\mcp_config.json"),
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    throw "Backend venv not found at $VenvPython. Run .\start.ps1 or install backend requirements first."
}

$ArgsList = @("-m", "app.mcp_server")
if ($Tools.Trim()) {
    $ArgsList += @("--tools", $Tools.Trim())
}

$ServerEntry = [ordered]@{
    command = $VenvPython
    args    = $ArgsList
    env     = [ordered]@{
        PYTHONPATH      = $BackendDir
        PYTHONUTF8      = "1"
    }
}

$Existing = [ordered]@{}
if (Test-Path $ConfigPath) {
    $Raw = Get-Content -Raw -Encoding UTF8 $ConfigPath
    if (-not [string]::IsNullOrWhiteSpace($Raw)) {
        $Parsed = $Raw | ConvertFrom-Json
        foreach ($prop in $Parsed.PSObject.Properties) {
            $Existing[$prop.Name] = $prop.Value
        }
    }
}

$McpServers = [ordered]@{}
if ($Existing.Contains("mcpServers") -and $null -ne $Existing["mcpServers"]) {
    foreach ($prop in $Existing["mcpServers"].PSObject.Properties) {
        $McpServers[$prop.Name] = $prop.Value
    }
}
$McpServers[$ServerName] = $ServerEntry
$Existing["mcpServers"] = $McpServers

$JsonOut = $Existing | ConvertTo-Json -Depth 10

if ($DryRun) {
    Write-Host "[dry-run] Target config path: $ConfigPath" -ForegroundColor Cyan
    Write-Output $JsonOut
    exit 0
}

$ParentDir = Split-Path -Parent $ConfigPath
if (-not (Test-Path $ParentDir)) {
    New-Item -ItemType Directory -Path $ParentDir -Force | Out-Null
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($ConfigPath, $JsonOut + "`n", $Utf8NoBom)
Write-Host "[registered] Added MCP server '$ServerName' to $ConfigPath" -ForegroundColor Green
Write-Host "[next] Restart agy CLI session to load the auto-exposed toolbox MCP tools." -ForegroundColor Cyan
