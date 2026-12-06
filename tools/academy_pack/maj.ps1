# Mise a jour manuelle de la Code Academy depuis GitHub.
. (Join-Path $PSScriptRoot "common.ps1")
Write-Host ""
Write-Host " Mise a jour de la Code Academy..."
$n = Update-Academy
Write-Host " $n fichier(s) mis a jour."
if ($n -gt 0) { Stop-Academy }
Start-Academy
