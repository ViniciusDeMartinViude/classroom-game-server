#Requires -Version 5.1
<#
.SYNOPSIS
  Creates a timestamped backup of the classroom database and published games.
#>

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

npm run backup
