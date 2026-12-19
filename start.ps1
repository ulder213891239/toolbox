param(
    [switch]$Prod,
    [switch]$NoBrowser,
    [int]$BackendPort = 8765,
    [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[setup] Creating Python virtual environment in backend\.venv ..." -ForegroundColor Cyan
    if (Get-Command uv -ErrorAction SilentlyContinue) {
        & uv venv (Join-Path $BackendDir ".venv")
        & uv pip install --python $VenvPython -r (Join-Path $BackendDir "requirements.txt")
    } else {
        & python -m venv (Join-Path $BackendDir ".venv")
        & $VenvPython -m pip install -r (Join-Path $BackendDir "requirements.txt")
    }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if ($Prod) {
    $DistIndex = Join-Path $FrontendDir "dist\index.html"
    if (-not (Test-Path $DistIndex)) {
        Write-Host "[build] Building frontend bundle..." -ForegroundColor Cyan
        Push-Location $FrontendDir
        try {
            if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
                & npm install
                if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            }
            & npm run build
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        } finally {
            Pop-Location
        }
    }

    $Url = "http://127.0.0.1:$BackendPort"
    Write-Host "[start] Running offline single-process toolbox at $Url (Ctrl+C to stop)" -ForegroundColor Green
    if (-not $NoBrowser) {
        Start-Job -ScriptBlock {
            param($targetUrl)
            Start-Sleep -Seconds 2
            Start-Process $targetUrl
        } -ArgumentList $Url | Out-Null
    }
    Push-Location $BackendDir
    try {
        & $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port $BackendPort
    } finally {
        Pop-Location
    }
    exit 0
}

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "[setup] Installing frontend dependencies..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    try {
        & npm install
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }
}

Write-Host "[start] Launching Python backend on http://127.0.0.1:$BackendPort ..." -ForegroundColor Cyan
$backendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$BackendPort", "--reload" `
    -WorkingDirectory $BackendDir `
    -PassThru -NoNewWindow

Write-Host "[start] Launching Vite frontend on http://127.0.0.1:$FrontendPort ..." -ForegroundColor Cyan
$npmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npmCmd) { $npmCmd = "npm" }
$frontendProc = Start-Process -FilePath $npmCmd `
    -ArgumentList "run", "dev", "--", "--port", "$FrontendPort" `
    -WorkingDirectory $FrontendDir `
    -PassThru -NoNewWindow

try {
    Start-Sleep -Seconds 2
    $Url = "http://127.0.0.1:$FrontendPort"
    Write-Host "[ready] Toolbox is running at $Url (press Ctrl+C to stop both services)" -ForegroundColor Green
    if (-not $NoBrowser) {
        Start-Process $Url
    }
    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Host "`n[stop] Shutting down local services..." -ForegroundColor Yellow
    if ($frontendProc -and -not $frontendProc.HasExited) {
        Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    }
    if ($backendProc -and -not $backendProc.HasExited) {
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
