# Installation de la Code Academy autonome (a lancer via "Installer Code Academy.bat").
. (Join-Path $PSScriptRoot "common.ps1")
Write-Host ""
Write-Host " CODE ACADEMY (E.N.O.S.) - installation"
Write-Host " ======================================"
Write-Host ""
Write-Host "[1/4] Copie des fichiers dans $App"
Stop-Academy
New-Item -ItemType Directory -Force -Path $App | Out-Null
robocopy (Join-Path $PSScriptRoot "app") $App /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copie impossible vers $App (robocopy $LASTEXITCODE). Le fichier .zip a-t-il bien ete extrait ?" }
foreach ($f in @("common.ps1", "lancer.ps1", "maj.ps1", "Lancer Code Academy.bat", "Mettre a jour Code Academy.bat")) { Copy-Item -Force (Join-Path $PSScriptRoot $f) $App }
Get-ChildItem $App -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
Write-Host "      OK"
Write-Host ""
Write-Host "[2/4] Python"
$py = Find-Python
if (-not $py) {
    Write-Host "      Absent : installation par winget (laisse tourner)..."
    try { winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Host } catch { }
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "User") + ";" + [Environment]::GetEnvironmentVariable("Path", "Machine")
    $py = Find-Python
}
if (-not $py) { throw "Python n'a pas pu etre installe. Installe-le depuis python.org (coche 'Add to PATH') puis relance ce fichier." }
Write-Host "      OK : $py"
Write-Host ""
Write-Host "[3/4] Mise a jour depuis GitHub"
try { $n = Update-Academy; Write-Host "      OK ($n fichier(s) mis a jour)" } catch { Write-Host "      Ignoree (pas de reseau ?) : la version du pack reste installee." }
Write-Host ""
Write-Host "[4/4] Raccourci 'Code Academy' sur le bureau"
$sh = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath("Desktop")) "Code Academy.lnk"))
$sh.TargetPath = Join-Path $App "Lancer Code Academy.bat"
$sh.WorkingDirectory = $App
$sh.WindowStyle = 7
$sh.Description = "Code Academy : cours, exercices et correcteur de la Piscine"
$sh.Save()
if (-not (Test-Path (Join-Path $env:USERPROFILE "ENOS_Academy\piscine_gb"))) { Write-Host "      Note : exercices de la Piscine absents ($env:USERPROFILE\ENOS_Academy\piscine_gb) : le reste fonctionne." }
if (-not (Test-Path "C:\msys64")) { Write-Host "      Note : MSYS2 absent (C:\msys64) : le C ne compilera pas tant qu'il n'est pas installe." }
Write-Host "      OK"
Write-Host ""
Write-Host " Termine. La Code Academy s'ouvre dans le navigateur."
Start-Academy
