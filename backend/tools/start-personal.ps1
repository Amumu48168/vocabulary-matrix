param(
    [Parameter(Mandatory)][string]$PgBin,
    [string]$Python = "python",
    [switch]$Initialize
)
$ErrorActionPreference = "Stop"
$backend = Split-Path $PSScriptRoot -Parent
$profilePath = Join-Path $env:LOCALAPPDATA 'VocabularyMatrix\pg16-personal'
if (-not (Test-Path -LiteralPath (Join-Path $backend 'a514-dist\index.html'))) {
    throw "Build a514-ui with --mode a514 before starting."
}
$arguments = @((Join-Path $PSScriptRoot 'personal.py'), '--bin', $PgBin, '--port', '15892')
if ($Initialize) {
    if (Test-Path -LiteralPath $profilePath) { throw "Profile exists. Omit -Initialize." }
    $arguments += '--init'
}
Write-Output "Local integration on http://127.0.0.1:15892/v1/vocabulary"
Write-Output "Profile $profilePath. Ctrl+C stops this process. Do not share activation files."
& $Python @arguments
if ($LASTEXITCODE) { throw "Local service failed. Do not reinitialize an existing profile." }
