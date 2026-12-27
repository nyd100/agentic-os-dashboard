# Agentic OS Dashboard — One-Line Windows Installer
# Usage:
#   irm https://raw.githubusercontent.com/nyd100/agentic-os-dashboard/main/install.ps1 | iex
$ErrorActionPreference = "Stop"

Write-Host "`n=== Agentic OS Dashboard — Windows Auto-Installer ===" -ForegroundColor Cyan

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "[!] Git is required. Install from https://git-scm.com/download/win" -ForegroundColor Red
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[!] Node.js 22+ is required. Install from https://nodejs.org/" -ForegroundColor Red
  exit 1
}

$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 20) {
  Write-Host "[!] Node.js $nodeMajor is too old. Please install Node.js 22+." -ForegroundColor Red
  exit 1
}

$targetDir = if (Test-Path ".\package.json") { (Get-Location).Path } else { Join-Path (Get-Location).Path "agentic-os-dashboard" }

if (-not (Test-Path (Join-Path $targetDir "package.json"))) {
  Write-Host "[*] Cloning repository into $targetDir ..." -ForegroundColor Gray
  git clone https://github.com/nyd100/agentic-os-dashboard.git $targetDir
}

Set-Location $targetDir
Write-Host "[*] Installing dependencies..." -ForegroundColor Gray
npm install

Write-Host "[*] Launching easy setup wizard..." -ForegroundColor Green
npm run setup
