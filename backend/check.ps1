param([Parameter(Mandatory)][string]$PgBin, [string]$Python = "python")
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    & $Python -m pip check
    if ($LASTEXITCODE) { throw "Dependency check failed" }
    $installed = & $Python -m pip freeze
    if ($LASTEXITCODE) { throw "Dependency inventory failed" }
    $missing = Get-Content requirements.lock | Where-Object { $_ -and $_ -notin $installed }
    if ($missing) { throw "Dependency version mismatch: $missing" }
    & $Python tools/local_pg.py --bin $PgBin
    if ($LASTEXITCODE) { throw "PostgreSQL integration checks failed" }
} finally { Pop-Location }
