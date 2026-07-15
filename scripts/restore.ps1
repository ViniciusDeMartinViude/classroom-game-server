#Requires -Version 5.1
<#
.SYNOPSIS
  Restores the classroom database and published games from a backup zip.

.PARAMETER BackupPath
  Path to a backup zip created by scripts\backup.ps1 or `npm run backup`.

.EXAMPLE
  scripts\restore.ps1 -BackupPath storage\backups\backup-2026-07-15T10-00-00-000Z.zip
#>

param(
  [Parameter(Mandatory = $true)]
  [string]$BackupPath
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

npm run restore -- $BackupPath
