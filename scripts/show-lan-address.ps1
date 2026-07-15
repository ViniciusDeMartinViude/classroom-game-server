#Requires -Version 5.1
<#
.SYNOPSIS
  Prints this computer's LAN IPv4 addresses and the classroom server URLs.
#>

$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root ".env"
$port = 8080
if (Test-Path $envPath) {
  $line = Select-String -Path $envPath -Pattern '^PORT=(\d+)' -ErrorAction SilentlyContinue
  if ($line) { $port = $line.Matches[0].Groups[1].Value }
}

Write-Host "Local:" -ForegroundColor Cyan
Write-Host "  http://localhost:$port"

Write-Host "`nLAN addresses on this computer:" -ForegroundColor Cyan
$addresses = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" }

if (-not $addresses) {
  Write-Host "  No LAN network interface detected."
} else {
  foreach ($addr in $addresses) {
    Write-Host "  http://$($addr.IPAddress):$port   (interface: $($addr.InterfaceAlias))"
  }
}

Write-Host "`nShare one of the LAN addresses above with students on the same network."
