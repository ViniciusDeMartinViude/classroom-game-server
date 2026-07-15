#Requires -Version 5.1
<#
.SYNOPSIS
  Builds (if needed) and starts the Classroom Multiplayer Game Server.
#>

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path (Join-Path $root "dist\server.js"))) {
  Write-Host "No build output found; running npm run build first..." -ForegroundColor Yellow
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }
}

Write-Host "Starting the Classroom Multiplayer Game Server..." -ForegroundColor Cyan
npm start
