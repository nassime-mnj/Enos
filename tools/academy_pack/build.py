"""Fabrique le pack « Code Academy » autonome à envoyer à un ami (MediaFire…) : dist/Code_Academy_ENOS.zip

    python tools/academy_pack/build.py

Contenu : « Installer Code Academy.bat » (+ scripts PowerShell) et app/ = nasko_piscine.py, nasko_academy.py, static/academy, static/vendor/monaco.
Sur le PC de l'ami : extraire le .zip, double-cliquer « Installer Code Academy.bat ». Installe dans %USERPROFILE%\\ENOS_Academy\\app, installe Python
par winget s'il manque, crée le raccourci « Code Academy » sur le bureau. À chaque lancement, les fichiers modifiés sur la branche GitHub sont
téléchargés (comparaison des empreintes Git, rien d'autre) : la Code Academy se met à jour toute seule. Aucun profil E.N.O.S., aucune donnée personnelle :
les exercices de la Piscine restent dans %USERPROFILE%\\ENOS_Academy\\piscine_gb (hors du dépôt, installés à part)."""
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "dist", "Code_Academy_ENOS.zip")
SCRIPTS = ["Installer Code Academy.bat", "Lancer Code Academy.bat", "Mettre a jour Code Academy.bat", "common.ps1", "install.ps1", "lancer.ps1", "maj.ps1"]
APP = ["nasko_piscine.py", "nasko_academy.py", "static/academy", "static/vendor/monaco"]


def files():
    for rel in APP:
        p = os.path.join(ROOT, rel)
        if os.path.isfile(p):
            yield p, rel
            continue
        for d, dirs, fs in os.walk(p):
            dirs[:] = [x for x in dirs if x != "__pycache__"]
            for f in fs:
                full = os.path.join(d, f)
                yield full, os.path.relpath(full, ROOT).replace(os.sep, "/")


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    n = 0
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for s in SCRIPTS:
            z.write(os.path.join(HERE, s), "Code Academy/" + s)
        for full, rel in files():
            z.write(full, "Code Academy/app/" + rel)
            n += 1
    print(f"{OUT} : {n} fichiers, {os.path.getsize(OUT) / 1e6:.1f} Mo")


if __name__ == "__main__":
    main()
