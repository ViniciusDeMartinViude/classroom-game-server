#Requires -Version 5.1
<#
.SYNOPSIS
  Opens the single inbound TCP port used by the Classroom Multiplayer Game Server.

.DESCRIPTION
  Adds one narrowly-scoped Windows Firewall rule that allows inbound TCP traffic on the
  server's configured port (default 8080), so student computers on the same LAN can reach it.
  This script does NOT disable Windows Firewall or change any other firewall settings.

  This script must be run from an elevated ("Run as Administrator") PowerShell session,
  because creating firewall rules requires administrator permission on Windows.
#>

$ErrorActionPreference = "Stop"

$currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
$isAdmin = $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "This script must be run as Administrator." -ForegroundColor Red
  Write-Host 'Right-click PowerShell and choose "Run as Administrator", then run this script again.'
  exit 1
}

$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root ".env"
$port = 8080
if (Test-Path $envPath) {
  $line = Select-String -Path $envPath -Pattern '^PORT=(\d+)' -ErrorAction SilentlyContinue
  if ($line) { $port = [int]$line.Matches[0].Groups[1].Value }
}

$ruleName = "Classroom Multiplayer Game Server (TCP $port)"
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue

if ($existing) {
  Write-Host "Firewall rule '$ruleName' already exists. No changes made." -ForegroundColor Yellow
} else {
  New-NetFirewallRule -DisplayName $ruleName `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $port `
    -Profile Private, Domain | Out-Null
  Write-Host "Created inbound firewall rule '$ruleName' for TCP port $port (Private/Domain networks only)." -ForegroundColor Green
}

Write-Host "`nThis only opens port $port. It does not disable Windows Firewall or affect any other rule."
Write-Host "If this computer is on a network profile of type 'Public', Windows may still block the connection;"
Write-Host "classroom Wi-Fi networks are usually 'Private', but you can check under Settings > Network & Internet."
