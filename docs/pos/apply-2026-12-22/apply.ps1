# Runs 01 to 07 against production in one connection. WRITES TO PRODUCTION (steps 02 to 06).
# Run 00-backup.ps1 first. HostName and UserName are the same as for the backup; psql asks for the password once.
# The first error stops the run. Steps that already committed stay committed.
param(
  [Parameter(Mandatory = $true)][string]$HostName,
  [Parameter(Mandatory = $true)][string]$UserName,
  [string]$DbName = "postgres",
  [string]$PgBin = "C:\Program Files\PostgreSQL\17\bin"
)
$ErrorActionPreference = "Stop"

if ($UserName -notlike "*bihgcdceovfettoxmgme*") { throw "STOP: UserName is not for project bihgcdceovfettoxmgme" }
$psql = Join-Path $PgBin "psql.exe"
if (-not (Test-Path $psql)) { throw "STOP: psql not found in $PgBin" }
$files = @(Get-ChildItem $PSScriptRoot -Filter "0*.sql" | Sort-Object Name)
if ($files.Count -ne 7) { throw "STOP: expected 7 SQL files, found $($files.Count)" }

Write-Host "This deletes 20 test rows and applies 4 migrations on $HostName."
if ((Read-Host "Type APPLY to continue") -cne "APPLY") { throw "Cancelled, nothing was changed" }

# the files are UTF-8 with Thai text; without this psql reads them in the Windows code page
$env:PGCLIENTENCODING = "UTF8"
$psqlArgs = @("--no-psqlrc", "--quiet", "--pset=pager=off", "--set=ON_ERROR_STOP=1", "--host=$HostName", "--port=5432", "--username=$UserName", "--dbname=$DbName")
foreach ($f in $files) { $psqlArgs += @("--command=\echo === $($f.Name)", "--file=$($f.FullName)") }
& $psql @psqlArgs
if ($LASTEXITCODE -ne 0) { throw "STOPPED: read the error above. The step that failed changed nothing; earlier steps are applied." }
Write-Host "Finished. Every row under 07-readback.sql must say t."
