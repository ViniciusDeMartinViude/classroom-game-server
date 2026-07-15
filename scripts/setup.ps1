#Requires -Version 5.1
<#
.SYNOPSIS
  First-time setup for the Classroom Multiplayer Game Server.
#>

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Write-Host "Classroom Multiplayer Game Server - setup" -ForegroundColor Cyan
Set-Location $root

Write-Host "`nInstalling dependencies (npm install)..." -ForegroundColor Yellow
npm install
if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

Write-Host "`nRunning first-time setup (npm run setup)..." -ForegroundColor Yellow
npm run setup
if ($LASTEXITCODE -ne 0) { throw "npm run setup failed." }

Write-Host "`nBuilding the server (npm run build)..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }

Write-Host "`nSetup complete. Start the server with:" -ForegroundColor Green
Write-Host "  npm start"
Write-Host "or:"
Write-Host "  scripts\start-server.ps1"
Write-Host "`nTo allow other classroom computers to connect, you may need to run scripts\configure-firewall.ps1 as Administrator."
