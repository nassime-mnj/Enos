# Lancement : mise a jour rapide (si le reseau repond), puis serveur local + navigateur. Une erreur s'affiche dans une fenetre.
. (Join-Path $PSScriptRoot "common.ps1")
try {
    try { if ((Update-Academy) -gt 0) { Stop-Academy } } catch { }
    Start-Academy
} catch {
    (New-Object -ComObject WScript.Shell).Popup($_.Exception.Message, 0, "Code Academy", 16) | Out-Null
    exit 1
}
