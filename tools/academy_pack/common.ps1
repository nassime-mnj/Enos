# Code Academy autonome (sans E.N.O.S. ni profil) : fonctions partagees par l'installation, le lancement et la mise a jour.
# Dossier : %USERPROFILE%\ENOS_Academy\app (les exercices de la Piscine restent dans %USERPROFILE%\ENOS_Academy\piscine_gb).
$ErrorActionPreference = "Stop"
$App = Join-Path $env:USERPROFILE "ENOS_Academy\app"
$Port = 8822
$Repo = "nassime-mnj/Enos"
$Branch = "ccr-a6e76697-f4pk5u"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Find-Python {
    # python.exe utilisable (pas l'alias du Microsoft Store qui ouvre le Store)
    $cands = @()
    foreach ($c in @("py", "python", "python3")) {
        $cmd = Get-Command $c -ErrorAction SilentlyContinue
        if ($cmd) { $cands += $cmd.Source }
    }
    $cands += Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "C:\Program Files\Python3*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
    foreach ($p in $cands) {
        try {
            $a = @("-c", "import sys; print(sys.executable) if sys.version_info >= (3, 8) else None")
            if ((Split-Path $p -Leaf) -eq "py.exe") { $a = @("-3") + $a }
            $out = & $p @a 2>$null | Select-Object -First 1
            if ($LASTEXITCODE -eq 0 -and $out -and (Test-Path $out.Trim())) { return $out.Trim() }
        } catch { }
    }
    return $null
}

function Port-Open {
    try { $c = New-Object Net.Sockets.TcpClient; $c.Connect("127.0.0.1", $Port); $c.Close(); return $true } catch { return $false }
}

function Stop-Academy {
    Get-CimInstance Win32_Process -Filter "Name like 'python%'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*nasko_piscine.py*serve*" } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

function Git-BlobSha($path) {
    # empreinte Git d'un fichier local (sha1 de "blob <taille>\0" + contenu) : on ne telecharge que ce qui a change
    $bytes = [IO.File]::ReadAllBytes($path)
    $head = [Text.Encoding]::ASCII.GetBytes("blob $($bytes.Length)`0")
    $all = New-Object byte[] ($head.Length + $bytes.Length)
    [Array]::Copy($head, $all, $head.Length); [Array]::Copy($bytes, 0, $all, $head.Length, $bytes.Length)
    $sha = [Security.Cryptography.SHA1]::Create().ComputeHash($all)
    return -join ($sha | ForEach-Object { $_.ToString("x2") })
}

function Get-Tree($sha, [switch]$Recursive) {
    $u = "https://api.github.com/repos/$Repo/git/trees/$sha" + $(if ($Recursive) { "?recursive=1" } else { "" })
    return (Invoke-RestMethod -Uri $u -Headers @{ "User-Agent" = "code-academy-updater" } -TimeoutSec 20).tree
}

function Update-Academy {
    # met a jour app\ depuis la branche GitHub : nasko_piscine.py, nasko_academy.py, static\academy, static\vendor\monaco. -> nombre de fichiers changes
    $root = Get-Tree $Branch
    $want = @()
    foreach ($e in $root | Where-Object { $_.path -in @("nasko_piscine.py", "nasko_academy.py") }) { $want += [pscustomobject]@{ path = $e.path; sha = $e.sha } }
    $static = Get-Tree (($root | Where-Object { $_.path -eq "static" }).sha)
    foreach ($e in Get-Tree (($static | Where-Object { $_.path -eq "academy" }).sha) -Recursive | Where-Object { $_.type -eq "blob" }) {
        $want += [pscustomobject]@{ path = "static/academy/" + $e.path; sha = $e.sha }
    }
    $vendor = Get-Tree (($static | Where-Object { $_.path -eq "vendor" }).sha)
    foreach ($e in Get-Tree (($vendor | Where-Object { $_.path -eq "monaco" }).sha) -Recursive | Where-Object { $_.type -eq "blob" }) {
        $want += [pscustomobject]@{ path = "static/vendor/monaco/" + $e.path; sha = $e.sha }
    }
    $n = 0
    foreach ($f in $want) {
        $local = Join-Path $App ($f.path -replace "/", "\")
        if ((Test-Path $local) -and (Git-BlobSha $local) -eq $f.sha) { continue }
        New-Item -ItemType Directory -Force -Path (Split-Path $local) | Out-Null
        $url = "https://raw.githubusercontent.com/$Repo/$Branch/" + (($f.path -split "/" | ForEach-Object { [Uri]::EscapeDataString($_) }) -join "/")
        Invoke-WebRequest -Uri $url -OutFile "$local.part" -UseBasicParsing -TimeoutSec 60
        Move-Item -Force "$local.part" $local
        Write-Host ("  mis a jour : " + $f.path)
        $n++
    }
    return $n
}

function Start-Academy {
    $py = Find-Python
    if (-not $py) { throw "Python introuvable : relance 'Installer Code Academy.bat'." }
    $pyw = Join-Path (Split-Path $py) "pythonw.exe"
    if (-not (Test-Path $pyw)) { $pyw = $py }
    if (-not (Port-Open)) {
        Start-Process -FilePath $pyw -ArgumentList @("nasko_piscine.py", "serve", "$Port") -WorkingDirectory $App -WindowStyle Hidden
        for ($i = 0; $i -lt 40 -and -not (Port-Open); $i++) { Start-Sleep -Milliseconds 250 }
    }
    if (-not (Port-Open)) { throw "Le serveur de la Code Academy n'a pas demarre (port $Port)." }
    Start-Process "http://127.0.0.1:$Port/"
}
