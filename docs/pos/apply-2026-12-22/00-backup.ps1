# Backs up production `public` and the migration history before the 2026-12-22 apply.
# Reads production only. The dump holds shop data, so it is written outside the repo.
# Needs pg_dump 17 or newer (the server is 17.11).
# HostName and UserName: Supabase dashboard > Connect > Session pooler. pg_dump asks for the password.
param(
  [Parameter(Mandatory = $true)][string]$HostName,
  [Parameter(Mandatory = $true)][string]$UserName,
  [string]$PgBin = "C:\Program Files\PostgreSQL\17\bin"
)
$ErrorActionPreference = "Stop"

if ($UserName -notlike "*bihgcdceovfettoxmgme*") { throw "STOP: UserName is not for project bihgcdceovfettoxmgme" }
$dump = Join-Path $PgBin "pg_dump.exe"
$restore = Join-Path $PgBin "pg_restore.exe"
if (-not (Test-Path $dump)) { throw "STOP: pg_dump not found in $PgBin" }

$dir = Join-Path $HOME "ucom-backups"
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir ("ucom-before-apply-{0}.dump" -f (Get-Date -Format "yyyyMMdd-HHmmss"))

& $dump "--host=$HostName" "--port=5432" "--username=$UserName" "--dbname=postgres" "--format=custom" "--schema=public" "--schema=supabase_migrations" "--file=$file"
if ($LASTEXITCODE -ne 0) { Remove-Item $file -ErrorAction SilentlyContinue; throw "STOP: pg_dump failed, do not apply anything" }

$tables = @(& $restore "--list" $file | Where-Object { $_ -match "TABLE DATA" }).Count
if ($LASTEXITCODE -ne 0 -or $tables -eq 0) { throw "STOP: the dump cannot be read or has no table data" }

Write-Host "Backup OK: $file"
Write-Host "Tables with data: $tables, size: $((Get-Item $file).Length) bytes"
Write-Host "SHA-256: $((Get-FileHash $file -Algorithm SHA256).Hash)"
