# Builds dist\HealthMoni.exe: a standalone Windows desktop app (native window, backend and dashboard bundled).
#
# Usage (from the project root):   powershell -ExecutionPolicy Bypass -File packaging\build_exe.ps1
# Requires: backend\.venv with requirements installed, Node.js for the frontend build.

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root "backend\.venv\Scripts\python.exe"

if (-not (Test-Path $Python)) {
    throw "backend\.venv not found. Create it first: cd backend; python -m venv .venv; .venv\Scripts\pip install -r requirements.txt"
}

Write-Host "1/4 Installing packaging tools..." -ForegroundColor Cyan
& $Python -m pip install --quiet -r (Join-Path $Root "packaging\requirements-desktop.txt")

Write-Host "2/4 Building the dashboard..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "frontend")
try {
    if (-not (Test-Path "node_modules")) { npm install }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }
} finally { Pop-Location }

Write-Host "3/4 Generating the icon..." -ForegroundColor Cyan
& $Python (Join-Path $Root "packaging\make_icon.py")

Write-Host "4/4 Packaging HealthMoni.exe..." -ForegroundColor Cyan
Push-Location (Join-Path $Root "backend")
try {
    & $Python -m PyInstaller `
        --noconfirm --clean --onefile --windowed `
        --name HealthMoni `
        --icon (Join-Path $Root "packaging\healthmoni.ico") `
        --add-data "$(Join-Path $Root 'frontend\dist');frontend_dist" `
        --collect-submodules uvicorn `
        --collect-submodules websockets `
        --collect-data reportlab `
        --collect-all webview `
        --distpath (Join-Path $Root "dist") `
        --workpath (Join-Path $Root "build\pyinstaller") `
        --specpath (Join-Path $Root "build") `
        desktop.py
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed" }
} finally { Pop-Location }

$Exe = Join-Path $Root "dist\HealthMoni.exe"
Write-Host ""
Write-Host "Done: $Exe ($([math]::Round((Get-Item $Exe).Length / 1MB, 1)) MB)" -ForegroundColor Green
