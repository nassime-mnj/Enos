"""Embarque les packs PRIVÉS (Rocket League, League of Legends) pour le rendu vidéo de Chess Edit : js/pack_edit_data.js (chargé à la demande).
Pourquoi : dans le WebView, une image chargée depuis les assets « salit » le canvas (rendu vidéo refusé) et fetch est interdit par la CSP :
pièces et terrain en data: URI, sons en base64 (décodés par Web Audio). À relancer si img/skins/rocket|lol ou audio/rl|lol changent :
    python android/tools/gen_pack_edit.py"""
import base64, io, json, os
from PIL import Image
M = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mobile")
PACKS = {"rocket": ("audio/rl", ["gazon", "touche_1", "touche_2", "touche_3", "touche_4", "touche_5", "touche_6", "demolition", "tir", "boost", "but", "sauvetage", "brillant"], "rl_"),
         "lol": ("audio/lol", ["first_blood", "double", "triple", "quadra", "penta", "legendary", "e_double", "e_triple", "e_quadra", "e_penta", "ally_slain", "brillant", "missing", "defaite"], "lol_")}
img, snd = {}, {}
for pk, (ad, names, pre) in PACKS.items():
    img[pk] = {}
    for c in "wb":
        for k in "kqrbnp":
            im = Image.open(os.path.join(M, "img/skins", pk, c + k + ".webp")).convert("RGBA")
            if pk != "rocket": im.thumbnail((192, 192), Image.LANCZOS)                     # pixel art : taille d'origine (pas de flou)
            b = io.BytesIO(); im.save(b, "WEBP", quality=90, method=6, lossless=pk == "rocket"); img[pk][c + k] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
    im = Image.open(os.path.join(M, "img/skins", pk, "plateau.webp")).convert("RGB"); im.thumbnail((1024, 1024), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "WEBP", quality=88, method=6); img[pk]["plateau"] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
    for n in names:
        snd[pre + n] = base64.b64encode(open(os.path.join(M, ad, n + ".mp3"), "rb").read()).decode()
out = os.path.join(M, "js", "pack_edit_data.js")
open(out, "w").write('"use strict";\n// généré par android/tools/gen_pack_edit.py — ne pas éditer. Packs PRIVÉS (usage perso) : pièces, terrain et sons pour le rendu Chess Edit.\nwindow.ENOS_PACK = ' + json.dumps({"img": img, "snd": snd}) + ";\n")
print(len(snd), "sons,", sum(len(v) for v in img.values()), "images,", round(os.path.getsize(out) / 1024), "Ko")
