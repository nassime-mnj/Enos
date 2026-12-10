"""Copie la page Code Academy de la version PC (static/academy/) vers l'application mobile (android/assets/mobile/academy/).
La source reste static/academy ; à relancer après chaque modification de cours ou du moteur :  py sync_academy.py
(m_academy.js, le module mobile qui ouvre cette page et fournit l'exécution cloud, vit dans android/assets/mobile/js/.)"""
import os
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "static", "academy")
DST = os.path.join(ROOT, "android", "assets", "mobile", "academy")
EXT = (".html", ".js", ".css")


def main() -> int:
    os.makedirs(DST, exist_ok=True)
    n = 0
    for name in sorted(os.listdir(SRC)):
        if name.startswith("_") or not name.endswith(EXT):
            continue
        shutil.copyfile(os.path.join(SRC, name), os.path.join(DST, name))
        n += 1
    # voix d'ETO préenregistrée des cours vidéo (android/tools/gen_cours_voice.py) : voice/<clé>.js + voice/index.js
    vs, vd = os.path.join(SRC, "voice"), os.path.join(DST, "voice")
    if os.path.isdir(vs):
        os.makedirs(vd, exist_ok=True)
        keep = set(f for f in os.listdir(vs) if f.endswith(".js"))
        for f in os.listdir(vd):
            if f not in keep: os.remove(os.path.join(vd, f))
        for f in sorted(keep):
            a, b = os.path.join(vs, f), os.path.join(vd, f)
            if not os.path.exists(b) or os.path.getsize(a) != os.path.getsize(b) or f == "index.js":
                shutil.copyfile(a, b)
            n += 1
    # illustrations (img/ : bannière de l'accueil, animation d'ouverture)
    ims, imd = os.path.join(SRC, "img"), os.path.join(DST, "img")
    if os.path.isdir(ims):
        os.makedirs(imd, exist_ok=True)
        for f in sorted(os.listdir(ims)):
            if f.endswith((".webp", ".png")):
                shutil.copyfile(os.path.join(ims, f), os.path.join(imd, f)); n += 1
    print(f"{n} fichiers copiés vers {DST}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
