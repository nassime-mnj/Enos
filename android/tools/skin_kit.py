#!/usr/bin/env python3
"""Kit des skins de pièces et de plateaux d'E.N.O.S.

  python skin_kit.py brief SORTIE.zip            fabrique le dossier à transmettre (cahier des charges, gabarits, prompts)
  python skin_kit.py decouper PLANCHE.png DOSSIER --couleur w|b [--pieces kqrbnp]
                                                  découpe une planche (6 pièces sur fond uni ou transparent), retire le fond,
                                                  remet chaque pièce à LA taille de référence et sur la même ligne de base
  python skin_kit.py verifier DOSSIER             contrôle un skin rendu (noms, tailles, transparence, ligne de base, couleurs)
  python skin_kit.py apercu DOSSIER [SORTIE.png]  plateau de départ avec le skin (coups, sélection, cibles)
  python skin_kit.py integrer DOSSIER ID          vérifie puis copie le skin dans l'application (img/skins/ID/*.webp, 256 px) ;
                                                  ajouter ensuite sa ligne (nom, couleurs) dans LIST de js/skins.js

  python skin_kit.py lisibilite DOSSIER           roi, dame et fou distincts à petite taille ? (recouvrement des silhouettes)
  python skin_kit.py brief_lisible SORTIE.zip     commande des variantes LISIBLES des pièces (skin_brief/COMMANDE_PIECES_LISIBLES.md)

Plateaux V3 (cahier : skin_brief/CAHIER_PLATEAUX_V3.md) :
  python skin_kit.py brief3 SORTIE.zip            cahier, gabarits aux cotes exactes, skin.json modèles, pièces actuelles
  python skin_kit.py verifier3 DOSSIER            contrôle un plateau V3 (cotes, grille, parité, zones calmes, contrastes, cadres)
  python skin_kit.py apercu3 DOSSIER [--pieces D] assemblages mobile et PC (DOSSIER/apercu/mobile.png, pc.png)
  python skin_kit.py factice3 DOSSIER [ID]        jeu V3 factice valide (test de l'outil)
  python skin_kit.py cases ATLAS DOSSIER [--grille 4x2]   découpe un atlas de cases dessinées (claire_NN / foncee_NN)
  python skin_kit.py cadre PLANCHE SOURCE/cadre [--bas]   découpe la planche du cadre (ornement, embout, segment)
  python skin_kit.py assembler SOURCE SORTIE ID [--foncees 1.15] [--claires 1.0]   plateau 2048 exact à partir des cases dessinées (+ emblème, + bandes du cadre),
                                                  puis verifier3 ; SOURCE/cases, SOURCE/embleme.png, SOURCE/cadre/haut_embout|segment|ornement.png

Un skin = un dossier : wk.png … bp.png (12 pièces obligatoires, PNG carré transparent, 512 px conseillé),
we/wg/wm/ws + be/bg/bm/bs (pièces spéciales des Variantes, facultatives) et skin.json (couleurs du plateau).
Les tailles de référence sont celles du jeu actuel de l'application (mesurées sur img/chess/*.png) : un nouveau skin
se pose donc à la place de l'ancien sans que rien ne bouge.
Dépendances : Pillow et numpy (pip install pillow numpy).
"""
import io, json, os, re, sys, zipfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# ------------------------------------------------------------------ références (fractions du côté de la case)
# h = hauteur de la pièce, w = largeur maximale, base = ligne du bas de la pièce (depuis le haut de la case)
REF = {
    "k": {"nom": "Roi", "h": 0.875, "w": 0.80},
    "q": {"nom": "Dame", "h": 0.850, "w": 0.84},
    "r": {"nom": "Tour", "h": 0.740, "w": 0.60},
    "b": {"nom": "Fou", "h": 0.810, "w": 0.59},
    "n": {"nom": "Cavalier", "h": 0.795, "w": 0.66},
    "p": {"nom": "Pion", "h": 0.660, "w": 0.52},
    # pièces spéciales des Variantes (facultatives)
    "e": {"nom": "R.E.I.N.E (dame électrique)", "h": 0.880, "w": 0.88},
    "g": {"nom": "Baril du fou", "h": 0.860, "w": 0.86},
    "m": {"nom": "Méga Chevalier", "h": 0.900, "w": 0.76},
    "s": {"nom": "Armée de pions", "h": 0.800, "w": 0.58},
}
BASE = 0.957          # ligne de base commune (≈ 5,5 px de marge en bas sur 128)
STD, FAIRY = "kqrbnp", "egms"
TOL_H, TOL_BASE, TOL_PAIR = 0.06, 0.025, 0.03
DEFAULT_SKIN = {"nom": "Sans nom", "auteur": "", "case_claire": "#EEEED2", "case_foncee": "#769656",
                "coord_claire": "#769656", "coord_foncee": "#EEEED2", "dernier_coup": "rgba(255,255,51,.45)",
                "selection": "rgba(255,255,51,.55)", "indice": "rgba(26,207,214,.5)", "echec": "#E70000"}

FONT = None
for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "C:/Windows/Fonts/arialbd.ttf", "/Library/Fonts/Arial Bold.ttf"):
    if os.path.exists(f):
        FONT = f
        break


def font(px):
    return ImageFont.truetype(FONT, px) if FONT else ImageFont.load_default()


def hex_rgb(s):
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", (s or "").strip())
    return tuple(int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)) if m else None


def rgba_css(s):
    """'#RRGGBB' ou 'rgba(r,g,b,a)' -> (r,g,b,a 0-255)"""
    h = hex_rgb(s)
    if h:
        return h + (255,)
    m = re.fullmatch(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)", (s or "").strip())
    if not m:
        return None
    a = float(m.group(4)) if m.group(4) else 1.0
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), int(round(a * 255)))


def lum(rgb):
    c = [v / 255 for v in rgb[:3]]
    c = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def bbox(img, thr=40):
    return img.getchannel("A").point(lambda v: 255 if v > thr else 0).getbbox()


# ------------------------------------------------------------------ découpe d'une planche
def _mask(arr):
    """masque de la pièce (0..1) + couleur du fond : transparence si l'image en a, sinon fond uni lu sur les bords"""
    if arr.shape[2] == 4 and (arr[..., 3] < 250).mean() > 0.2:
        return arr[..., 3].astype(float) / 255, None
    rgb = arr[..., :3].astype(float)
    edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(edge, axis=0)
    if np.abs(bg - (255, 0, 255)).max() < 70:
        # fond MAGENTA (conseillé) : la part de magenta d'un pixel = min(R, B) - G (nulle pour les gris, le blanc, le noir,
        # faible pour un rouge) -> transparence exacte des bords, sans liseré rose
        s = (np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]) / max(1.0, min(bg[0], bg[2]) - bg[1])
        a = np.clip((0.88 - s) / 0.74, 0, 1)
    else:
        d = np.sqrt(((rgb - bg) ** 2).sum(-1))
        a = np.clip((d - 28) / (90 - 28), 0, 1)                # autre fond uni : rampe douce sur la distance à sa couleur
    return a, bg


def _components(mask, min_px):
    """boîtes des taches (pièces) : masque dilaté pour souder les morceaux d'une même pièce, petites taches ignorées"""
    m = Image.fromarray((mask > 0.5).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))
    a = np.array(m) > 0
    seen = np.zeros_like(a)
    H, W = a.shape
    out = []
    for y0 in range(0, H, 3):
        for x0 in range(0, W, 3):
            if a[y0, x0] and not seen[y0, x0]:
                st = [(y0, x0)]
                seen[y0, x0] = True
                ys, xs, n = [y0, y0], [x0, x0], 0
                while st:
                    y, x = st.pop()
                    n += 1
                    ys[0], ys[1] = min(ys[0], y), max(ys[1], y)
                    xs[0], xs[1] = min(xs[0], x), max(xs[1], x)
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < H and 0 <= xx < W and a[yy, xx] and not seen[yy, xx]:
                            seen[yy, xx] = True
                            st.append((yy, xx))
                if n >= min_px:
                    out.append((xs[0], ys[0], xs[1] + 1, ys[1] + 1))
    return out


def _reading_order(boxes):
    boxes = sorted(boxes, key=lambda b: (b[1] + b[3]) / 2)
    rows, cur = [], []
    for b in boxes:
        if cur and (b[1] + b[3]) / 2 - (cur[-1][1] + cur[-1][3]) / 2 > 0.5 * (b[3] - b[1]):
            rows.append(cur)
            cur = []
        cur.append(b)
    if cur:
        rows.append(cur)
    return [b for r in rows for b in sorted(r, key=lambda b: b[0])]


def normalize(piece, kind, size=512):
    """pièce détourée (RGBA, recadrée) -> case carrée, hauteur et ligne de base de référence, centrée"""
    r = REF[kind]
    w, h = piece.size
    s = r["h"] * size / h
    if w * s > 0.94 * size:                                    # trop large : on borne à la case
        s = 0.94 * size / w
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    p = piece.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(p, ((size - nw) // 2, round(BASE * size) - nh))
    return out


def cmd_decouper(src, dst, color, pieces=STD):
    if color not in ("w", "b"):
        sys.exit("--couleur w (blancs) ou b (noirs)")
    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    a, bg = _mask(arr)
    rgb = arr[..., :3].astype(float)
    if bg is not None:                                         # retire la teinte du fond mêlée aux bords (anti-crénelage)
        aa = np.clip(a, 1e-3, 1)[..., None]
        rgb = np.clip((rgb - (1 - aa) * bg) / aa, 0, 255)
        if np.abs(bg - (255, 0, 255)).max() < 70:              # dernier reste de rose sur les bords : R et B ramenés vers G
            sp = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1] - 12          # un rouge (B bas) n'est pas touché
            cut = np.where(a < 0.98, np.clip(sp, 0, None), 0)[..., None]
            rgb[..., [0, 2]] = rgb[..., [0, 2]] - cut
    rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
    full = Image.fromarray(rgba, "RGBA")
    boxes = _reading_order(_components(a, min_px=int(0.002 * a.size / 9)))
    if len(boxes) != len(pieces):
        sys.exit(f"{len(boxes)} pièces trouvées sur la planche, {len(pieces)} attendues ({pieces}) : "
                 "fond pas assez uni, pièces qui se touchent, ou décor en trop")
    os.makedirs(dst, exist_ok=True)
    for b, k in zip(boxes, pieces):
        crop = full.crop(b)
        crop = crop.crop(bbox(crop, 8) or (0, 0) + crop.size)
        normalize(crop, k).save(os.path.join(dst, color + k + ".png"))
        print(f"  {color}{k}.png  ({REF[k]['nom']})  boîte source {b}")
    print(f"{len(boxes)} pièces écrites dans {dst} (512 × 512, transparentes, taille de référence)")


# ------------------------------------------------------------------ vérification
def cmd_verifier(d):
    bad, warn, heights = [], [], {}
    for k in STD + FAIRY:
        for c in "wb":
            f = os.path.join(d, c + k + ".png")
            if not os.path.exists(f):
                (bad if k in STD else warn).append(f"manque {c}{k}.png ({REF[k]['nom']} {'blanc' if c == 'w' else 'noir'})")
                continue
            im = Image.open(f)
            if im.mode != "RGBA":
                bad.append(f"{c}{k}.png : pas de transparence (mode {im.mode})")
                continue
            W, H = im.size
            if W != H:
                bad.append(f"{c}{k}.png : pas carré ({W} × {H})")
                continue
            if W < 256:
                warn.append(f"{c}{k}.png : {W} px (512 conseillé, 256 minimum pour les écrans nets)")
            corners = [im.getpixel(p)[3] for p in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1))]
            if max(corners) > 10:
                bad.append(f"{c}{k}.png : coins non transparents (fond resté collé)")
            bb = bbox(im)
            if not bb:
                bad.append(f"{c}{k}.png : image vide")
                continue
            h, base, w = (bb[3] - bb[1]) / H, bb[3] / H, (bb[2] - bb[0]) / W
            heights[c + k] = h
            r = REF[k]
            if abs(h - r["h"]) > TOL_H:
                (bad if k in STD else warn).append(f"{c}{k}.png : hauteur {h:.0%} de la case, attendu {r['h']:.0%}")
            if abs(base - BASE) > TOL_BASE:
                (bad if k in STD else warn).append(f"{c}{k}.png : ligne de base à {base:.1%}, attendu {BASE:.1%}")
            if w > 0.96:
                bad.append(f"{c}{k}.png : touche les bords ({w:.0%} de large)")
    for k in STD + FAIRY:
        if "w" + k in heights and "b" + k in heights and abs(heights["w" + k] - heights["b" + k]) > TOL_PAIR:
            warn.append(f"{REF[k]['nom']} : blanc et noir de tailles différentes ({heights['w' + k]:.0%} / {heights['b' + k]:.0%})")
    sj = os.path.join(d, "skin.json")
    if not os.path.exists(sj):
        warn.append("manque skin.json (couleurs du plateau) : couleurs par défaut")
    else:
        try:
            s = json.load(open(sj, encoding="utf-8"))
            for key in ("case_claire", "case_foncee"):
                if not hex_rgb(s.get(key)):
                    bad.append(f"skin.json : {key} doit être une couleur #RRGGBB")
            L, D = hex_rgb(s.get("case_claire")), hex_rgb(s.get("case_foncee"))
            if L and D and contrast(L, D) < 1.3:
                bad.append(f"skin.json : cases claires et foncées trop proches (contraste {contrast(L, D):.2f}, 1,3 minimum)")
            for key, sq in (("coord_claire", L), ("coord_foncee", D)):
                c = hex_rgb(s.get(key))
                if c and sq and contrast(c, sq) < 2.2:
                    warn.append(f"skin.json : {key} peu lisible sur sa case (contraste {contrast(c, sq):.2f})")
            for key in ("dernier_coup", "selection", "indice", "echec"):
                if key in s and not rgba_css(s[key]):
                    bad.append(f"skin.json : {key} illisible ({s[key]!r})")
        except Exception as e:
            bad.append(f"skin.json invalide : {e}")
    for m in bad:
        print("ERREUR    " + m)
    for m in warn:
        print("ATTENTION " + m)
    print("\n" + ("SKIN VALIDE" if not bad else f"{len(bad)} erreur(s) à corriger"))
    return 0 if not bad else 1


# ------------------------------------------------------------------ aperçu
START = ["rnbqkbnr", "pppppppp", "", "", "4P", "", "PPPP1PPP", "RNBQKBNR"]


def cmd_apercu(d, out=None, sq=110):
    s = dict(DEFAULT_SKIN)
    sj = os.path.join(d, "skin.json")
    if os.path.exists(sj):
        s.update(json.load(open(sj, encoding="utf-8")))
    L, D = hex_rgb(s["case_claire"]), hex_rgb(s["case_foncee"])
    img = Image.new("RGBA", (sq * 8, sq * 8))
    dr = ImageDraw.Draw(img)
    f = font(max(11, sq // 7))
    over = Image.new("RGBA", img.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    for r in range(8):
        for c in range(8):
            light = (r + c) % 2 == 0
            x, y = c * sq, r * sq
            dr.rectangle([x, y, x + sq - 1, y + sq - 1], fill=L if light else D)
            if c == 0:
                dr.text((x + 4, y + 3), str(8 - r), font=f, fill=hex_rgb(s["coord_claire" if light else "coord_foncee"]) or (D if light else L))
            if r == 7:
                tw = dr.textlength("abcdefgh"[c], font=f)
                dr.text((x + sq - tw - 4, y + sq - f.size - 4), "abcdefgh"[c], font=f, fill=hex_rgb(s["coord_claire" if light else "coord_foncee"]) or (D if light else L))
    # dernier coup e2-e4, sélection du cavalier g1, cibles f3 / h3
    for (c, r), key in (((4, 6), "dernier_coup"), ((4, 4), "dernier_coup"), ((6, 7), "selection")):
        od.rectangle([c * sq, r * sq, c * sq + sq - 1, r * sq + sq - 1], fill=rgba_css(s[key]))
    img.alpha_composite(over)
    dr = ImageDraw.Draw(img)
    for c, r in ((5, 5), (7, 5)):
        cx, cy, rad = c * sq + sq / 2, r * sq + sq / 2, sq * 0.15
        dot = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(dot).ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(0, 0, 0, 41))
        img.alpha_composite(dot)
    for r, row in enumerate(START):
        c = 0
        for ch in row:
            if ch.isdigit():
                c += int(ch)
                continue
            if ch.isalpha():
                fp = os.path.join(d, ("w" if ch.isupper() else "b") + ch.lower() + ".png")
                if os.path.exists(fp):
                    img.alpha_composite(Image.open(fp).convert("RGBA").resize((sq, sq), Image.LANCZOS), (c * sq, r * sq))
            c += 1
    # rangée des pièces spéciales sous le plateau, si présentes
    fairy = [c + k for c in "wb" for k in FAIRY if os.path.exists(os.path.join(d, c + k + ".png"))]
    if fairy:
        strip = Image.new("RGBA", (sq * 8, sq + 20), L + (255,))
        for i, n in enumerate(fairy[:8]):
            strip.alpha_composite(Image.open(os.path.join(d, n + ".png")).convert("RGBA").resize((sq, sq), Image.LANCZOS), (i * sq, 10))
        full = Image.new("RGBA", (sq * 8, sq * 9 + 20))
        full.paste(img, (0, 0))
        full.paste(strip, (0, sq * 8))
        img = full
    out = out or os.path.join(d, "apercu.png")
    img.convert("RGB").save(out)
    print("aperçu :", out)


# ------------------------------------------------------------------ gabarits
def gabarit_tailles(cell=360):
    """les 10 pièces : case, ligne de base, boîte de taille attendue, cotes"""
    keys = STD + FAIRY
    cols = 5
    W, H = cols * (cell + 40) + 40, 2 * (cell + 110) + 150
    im = Image.new("RGB", (W, H), (246, 244, 240))
    d = ImageDraw.Draw(im)
    d.text((40, 30), "Tailles de référence (fraction du côté de la case) - même ligne de base pour toutes les pièces", font=font(26), fill=(20, 20, 20))
    for i, k in enumerate(keys):
        r = REF[k]
        x0 = 40 + (i % cols) * (cell + 40)
        y0 = 110 + (i // cols) * (cell + 110)
        d.rectangle([x0, y0, x0 + cell, y0 + cell], fill=(232, 228, 220) if (i % 2 == 0) else (210, 204, 192), outline=(120, 120, 120))
        bw, bh = r["w"] * cell, r["h"] * cell
        by = y0 + BASE * cell
        d.rectangle([x0 + (cell - bw) / 2, by - bh, x0 + (cell + bw) / 2, by], outline=(224, 16, 47), width=3)
        d.line([x0 - 8, by, x0 + cell + 8, by], fill=(30, 90, 200), width=2)
        d.line([x0 + cell / 2, y0, x0 + cell / 2, y0 + cell], fill=(150, 150, 150), width=1)
        d.text((x0, y0 + cell + 12), f"{k}  {r['nom'].split(' (')[0]}" + ("  (facultatif)" if k in FAIRY else ""), font=font(19), fill=(20, 20, 20))
        d.text((x0, y0 + cell + 42), f"hauteur {r['h']:.1%} - largeur max {r['w']:.0%}", font=font(16), fill=(80, 80, 80))
    d.text((40, H - 50), "Rouge : boîte que la pièce doit remplir en hauteur (sans dépasser en largeur). Bleu : ligne de base (95,7 % depuis le haut).", font=font(19), fill=(60, 60, 60))
    return im


def gabarit_planche():
    """planche 1536 × 1024 à joindre à ChatGPT : 3 × 2 cases de 512 avec l'emplacement de chaque pièce"""
    im = Image.new("RGB", (1536, 1024), (255, 0, 255))
    d = ImageDraw.Draw(im)
    for i, k in enumerate(STD):
        x0, y0 = (i % 3) * 512, (i // 3) * 512
        r = REF[k]
        bw, bh, by = r["w"] * 512, r["h"] * 512, y0 + BASE * 512
        d.rectangle([x0 + (512 - bw) / 2, by - bh, x0 + (512 + bw) / 2, by], outline=(255, 255, 255), width=3)
        d.text((x0 + 14, y0 + 10), r["nom"].upper(), font=font(30), fill=(255, 255, 255))
        d.rectangle([x0, y0, x0 + 511, y0 + 511], outline=(120, 0, 120), width=2)
    return im


def gabarit_plateau(sq=128):
    """plateau 1024 : cases, emplacement des coordonnées, surbrillances que le skin doit laisser lisibles"""
    im = Image.new("RGBA", (sq * 8, sq * 8 + 150), (246, 244, 240, 255))
    d = ImageDraw.Draw(im)
    L, D = (205, 205, 205), (140, 140, 140)
    f = font(18)
    for r in range(8):
        for c in range(8):
            light = (r + c) % 2 == 0
            d.rectangle([c * sq, r * sq, c * sq + sq - 1, r * sq + sq - 1], fill=L if light else D)
            if c == 0:
                d.text((c * sq + 4, r * sq + 3), str(8 - r), font=f, fill=D if light else L)
            if r == 7:
                d.text((c * sq + sq - 16, r * sq + sq - 22), "abcdefgh"[c], font=f, fill=D if light else L)
    demo = [((4, 6), (255, 255, 51, 92), "dernier coup"), ((4, 4), (255, 255, 51, 143), "arrivée"),
            ((6, 7), (255, 255, 51, 140), "sélection"), ((2, 2), (26, 207, 214, 128), "indice")]
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for (c, r), col, _ in demo:
        od.rectangle([c * sq, r * sq, c * sq + sq - 1, r * sq + sq - 1], fill=col)
    od.ellipse([5 * sq + sq * .35, 5 * sq + sq * .35, 5 * sq + sq * .65, 5 * sq + sq * .65], fill=(0, 0, 0, 41))
    od.ellipse([3 * sq + 2, 3 * sq + 2, 4 * sq - 2, 4 * sq - 2], outline=(0, 0, 0, 41), width=int(sq * .2))
    cx, cy = 4 * sq + sq / 2, 0 * sq + sq / 2
    for i in range(20, 0, -1):
        a = int(200 * (1 - i / 20))
        od.ellipse([cx - i * sq / 40 * 1.4, cy - i * sq / 40 * 1.4, cx + i * sq / 40 * 1.4, cy + i * sq / 40 * 1.4], fill=(231, 0, 0, a // 3))
    im.alpha_composite(ov)
    d = ImageDraw.Draw(im)
    for (c, r), _, n in demo + [((5, 5), None, "cible"), ((3, 3), None, "prise"), ((4, 0), None, "échec")]:
        d.text((c * sq + 6, r * sq + sq - 26), n, font=font(16), fill=(10, 10, 10))
    y, f2, line = sq * 8 + 14, font(17), ""
    txt = ("Coordonnées : chiffre en haut à gauche de la colonne a, lettre en bas à droite de la rangée 1, dans la couleur de la case opposée. "
           "Surbrillances : calques posés SUR la case (jaune, cyan, rouge) : les deux couleurs de cases doivent rester lisibles dessous, "
           "et les pièces claires comme foncées sur les deux cases.")
    for w in txt.split():
        if d.textlength(line + " " + w, font=f2) > sq * 8 - 20:
            d.text((10, y), line, font=f2, fill=(30, 30, 30))
            y, line = y + 26, w
        else:
            line = (line + " " + w).strip()
    d.text((10, y), line, font=f2, fill=(30, 30, 30))
    return im


def placeholder_set(d):
    """jeu factice (formes simples aux tailles de référence) pour tester l'outil et montrer l'aperçu"""
    os.makedirs(d, exist_ok=True)
    for k in STD:
        for c in "wb":
            S = 512
            im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
            dr = ImageDraw.Draw(im)
            r = REF[k]
            bw, bh, by = r["w"] * S, r["h"] * S, BASE * S
            x0, x1, y0 = (S - bw) / 2, (S + bw) / 2, by - bh
            fill, line = ((245, 242, 236, 255), (40, 38, 36, 255)) if c == "w" else ((58, 55, 52, 255), (18, 17, 16, 255))
            dr.rounded_rectangle([x0, by - bh * .18, x1, by], 18, fill=fill, outline=line, width=10)
            dr.polygon([(x0 + bw * .22, by - bh * .18), (x1 - bw * .22, by - bh * .18), (S / 2 + bw * .12, y0 + bh * .3), (S / 2 - bw * .12, y0 + bh * .3)], fill=fill, outline=line)
            dr.ellipse([S / 2 - bw * .25, y0, S / 2 + bw * .25, y0 + bw * .5], fill=fill, outline=line, width=10)
            dr.text((S / 2 - 22, by - bh * .62), k.upper(), font=font(60), fill=line)
            im.save(os.path.join(d, c + k + ".png"))
    json.dump({**DEFAULT_SKIN, "nom": "Factice (test)", "case_claire": "#E9E4DA", "case_foncee": "#8C8579", "coord_claire": "#8C8579", "coord_foncee": "#E9E4DA"},
              open(os.path.join(d, "skin.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)


# ------------------------------------------------------------------ lisibilité du roi, de la dame et du fou
LISI_SILH, LISI_TETE = 0.70, 0.50     # recouvrement maximal (silhouette entière / 45 % du haut) entre K, Q et B ; Vecteezy : 0,65 / 0,45


def _silh(f, s=40):
    return np.array(Image.open(f).convert("RGBA").getchannel("A").resize((s, s), Image.BILINEAR)) > 100


def _iou(a, b):
    return float((a & b).sum() / max(1, (a | b).sum()))


def cmd_lisibilite(d):
    """roi, dame et fou se distinguent-ils à petite taille ? recouvrement de leurs silhouettes réduites à 40 px (1 = identiques)"""
    bad = []
    for c in "wb":
        fs = {k: next((os.path.join(d, c + k + e) for e in (".png", ".webp") if os.path.exists(os.path.join(d, c + k + e))), None) for k in "kqb"}
        if not all(fs.values()):
            print(f"{'blancs' if c == 'w' else 'noirs'} : roi, dame ou fou manquant")
            bad.append(c)
            continue
        m = {k: _silh(f) for k, f in fs.items()}
        for x, y in (("k", "q"), ("k", "b"), ("q", "b")):
            si, te = _iou(m[x], m[y]), _iou(m[x][:18], m[y][:18])
            ok = si <= LISI_SILH and te <= LISI_TETE
            if not ok:
                bad.append(c + x + y)
            print(f"{'ok ' if ok else 'NON'} {c}{x.upper()} / {c}{y.upper()} : silhouette {si:.2f} (≤ {LISI_SILH}), tête {te:.2f} (≤ {LISI_TETE})")
    print("\n" + ("ROI, DAME ET FOU LISIBLES" if not bad else "trop proches : redessiner les têtes (voir COMMANDE_PIECES_LISIBLES.md)"))
    return 0 if not bad else 1


# ------------------------------------------------------------------ dossier à transmettre
HERE = os.path.dirname(os.path.abspath(__file__))


# ------------------------------------------------------------------ plateaux V3 (voir skin_brief/CAHIER_PLATEAUX_V3.md)
SQ3, B3 = 256, 2048
# pièce du cadre -> (largeur, hauteur, x, y) dans l'assemblage ; plateau posé en "plateau"
CADRE = {
    "mobile": {"taille": (2112, 2240), "plateau": (32, 96), "parts": {
        "bande_haut": (2048, 96, 32, 0), "bande_bas": (2048, 96, 32, 2144),
        "bande_gauche": (32, 2048, 0, 96), "bande_droite": (32, 2048, 2080, 96),
        "coin_hg": (32, 96, 0, 0), "coin_hd": (32, 96, 2080, 0), "coin_bg": (32, 96, 0, 2144), "coin_bd": (32, 96, 2080, 2144)},
        "orn": {"ornement_haut": (512, 96, 800, 0), "ornement_bas": (512, 96, 800, 2144)}},
    "pc": {"taille": (2560, 2304), "plateau": (256, 128), "parts": {
        "bande_haut": (2048, 128, 256, 0), "bande_bas": (2048, 128, 256, 2176),
        "bande_gauche": (256, 2048, 0, 128), "bande_droite": (256, 2048, 2304, 128),
        "coin_hg": (256, 128, 0, 0), "coin_hd": (256, 128, 2304, 0), "coin_bg": (256, 128, 0, 2176), "coin_bd": (256, 128, 2304, 2176)},
        "orn": {"ornement_haut": (768, 128, 896, 0), "ornement_bas": (768, 128, 896, 2176),
                "ornement_gauche": (256, 768, 0, 768), "ornement_droite": (256, 768, 2304, 768)}},
}
COULOIR_PC = 72          # couloir des coordonnées contre le plateau (configuration PC)
CALME = 88               # zone calme des coordonnées dans les cases du bord
# corps des pièces intégrées (médiane mesurée sur la dame 512 px) : le plateau s'adapte à elles
CORPS = {"carmin": ("#EFDFC9", "#343333"), "glorius": ("#F2C041", "#443018"),
         "glacier": ("#BDE9F7", "#175A7E"), "signature": ("#EFD7B6", "#3E3A39")}
# teintes moyennes de cases proposées (contrastes du cahier tenus avec une marge)
PALETTE3 = {"carmin": ("#E9DFCE", "#903448"), "glorius": ("#E4D2AB", "#655240"),
            "glacier": ("#CDE3E7", "#18344A"), "signature": ("#E6CDAA", "#936B51")}
SURB3 = {"dernier_coup": "rgba(255,205,70,.30)", "arrivee": "rgba(255,205,70,.50)", "selection": "rgba(239,23,72,.50)",
         "indice": "rgba(26,207,214,.50)", "cible_sur_claire": "rgba(20,10,14,.34)", "cible_sur_foncee": "rgba(255,255,255,.30)"}
SKIN3 = {"version": 3, "id": "", "nom": "", "case_claire": "#E9DFCE", "case_foncee": "#903448",
         "coord_sur_claire": "#903448", "coord_sur_foncee": "#E9DFCE", "coord_cadre_pc": "#E9DFCE",
         "embleme_opacite": 0.16, "surbrillances": dict(SURB3)}


def lab(rgb):
    """sRGB (…, 3) 0-255 -> CIELAB D65 (…, 3)"""
    c = np.asarray(rgb, dtype=float)[..., :3] / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def is_dark(col, row):
    """case foncée ? col 0 = a, row 0 = rangée du HAUT de l'image (8) ; a1 foncée"""
    return (col + 7 - row) % 2 == 0


def blend(base, rgba):
    a = rgba[3] / 255
    return tuple(base[i] * (1 - a) + rgba[i] * a for i in range(3))


def _hex(rgb):
    return "#%02X%02X%02X" % tuple(int(round(v)) for v in rgb[:3])


def cmd_verifier3(d):
    bad, warn, info = [], [], []
    sid = os.path.basename(os.path.normpath(d))
    s = dict(SKIN3)
    sj = os.path.join(d, "skin.json")
    if not os.path.exists(sj):
        bad.append("manque skin.json")
    else:
        try:
            s.update(json.load(open(sj, encoding="utf-8")))
            s["surbrillances"] = {**SURB3, **(s.get("surbrillances") or {})}
        except Exception as e:
            bad.append(f"skin.json invalide : {e}")
    if s.get("version") != 3:
        bad.append("skin.json : \"version\": 3 attendu")
    sid = s.get("id") or sid
    for k in ("case_claire", "case_foncee", "coord_sur_claire", "coord_sur_foncee", "coord_cadre_pc"):
        if not hex_rgb(s.get(k)):
            bad.append(f"skin.json : {k} doit être une couleur #RRGGBB")
    for k, v in s["surbrillances"].items():
        if not rgba_css(v):
            bad.append(f"skin.json : surbrillances.{k} illisible ({v!r})")
    op = s.get("embleme_opacite")
    if not isinstance(op, (int, float)) or not 0.08 <= op <= 0.22:
        bad.append(f"skin.json : embleme_opacite entre 0,08 et 0,22 (lu : {op!r})")
        op = 0.16
    attendus = {"skin.json", "plateau/plateau_2048.png", "plateau/embleme_1024.png"}
    for conf, C in CADRE.items():
        attendus |= {f"{conf}/{n}.png" for n in list(C["parts"]) + list(C["orn"])}
    for root, _, fs in os.walk(d):
        for f in fs:
            rel = os.path.relpath(os.path.join(root, f), d).replace(os.sep, "/")
            if rel not in attendus and not rel.startswith(("sources/", "apercu/", "plateau/sources/")):
                warn.append(f"fichier inattendu : {rel} (nom ou dossier ?)")
            elif rel != rel.lower() or not re.fullmatch(r"[a-z0-9_./-]+", rel.lower()):
                bad.append(f"nom non conforme (minuscules ASCII) : {rel}")

    # ---- plateau
    means = {}
    fp = os.path.join(d, "plateau", "plateau_2048.png")
    board = None
    if not os.path.exists(fp):
        bad.append("manque plateau/plateau_2048.png")
    else:
        im = Image.open(fp)
        if im.size != (B3, B3):
            bad.append(f"plateau : {im.size[0]} × {im.size[1]} px, attendu 2048 × 2048")
        elif im.mode == "RGBA" and np.array(im.getchannel("A")).min() < 255:
            bad.append("plateau : doit être opaque (pixels transparents trouvés)")
        if im.size == (B3, B3):
            board = np.array(im.convert("RGB"))
            Lb = lab(board)[..., 0]
            light, dark, std_bad, flat, pct = [], [], [], 0, {}
            for row in range(8):
                for col in range(8):
                    blk = Lb[row * SQ3:(row + 1) * SQ3, col * SQ3:(col + 1) * SQ3]
                    m = blk.mean()
                    means[(col, row)] = board[row * SQ3:(row + 1) * SQ3, col * SQ3:(col + 1) * SQ3].reshape(-1, 3).mean(0)
                    (dark if is_dark(col, row) else light).append(m)
                    nm = "abcdefgh"[col] + str(8 - row)
                    if blk.std() > 12:                    # V3.1 : vrai dessin permis, dans le ton de la case
                        std_bad.append(f"{nm} ({blk.std():.1f})")
                    pct[(col, row)] = np.percentile(blk, 95 if is_dark(col, row) else 5)
                    if blk.std() < 1.5:
                        flat += 1
            if min(light) - max(dark) < 0:
                bad.append("plateau : parité inversée ou cases mélangées (a1 doit être FONCÉE, en bas à gauche)")
            else:
                if np.mean(light) - np.mean(dark) < 30:
                    bad.append(f"plateau : cases claires et foncées trop proches (ΔL* moyen {np.mean(light) - np.mean(dark):.0f}, 30 minimum)")
                if min(light) - max(dark) < 20:
                    bad.append(f"plateau : pire case claire / meilleure foncée ΔL* {min(light) - max(dark):.0f} (20 minimum)")
            if std_bad:
                bad.append(f"plateau : dessin trop contrasté dans {len(std_bad)} case(s) (écart type L* > 12) : {', '.join(std_bad[:6])}")
            ml, md = np.mean(light), np.mean(dark)
            sortent = ["abcdefgh"[c] + str(8 - r) for (c, r), v in pct.items() if (v > ml - 15 if is_dark(c, r) else v < md + 15)]
            if sortent:
                bad.append(f"plateau : dessin qui sort du ton de sa case (5e / 95e centile à moins de 15 L* de l'autre couleur) : {', '.join(sortent[:8])}")
            if flat > 32:
                warn.append(f"plateau : {flat} cases presque unies (V3.1 : un vrai dessin est attendu dans les cases)")
            # grille exacte et bords nets : sur chaque tronçon de frontière, le saut de luminosité le plus fort tombe PILE entre
            # les pixels 256k - 1 et 256k, et domine nettement ses voisins (un dessin qui touche le bord ne gêne pas ce contrôle)
            ok = tot = 0
            for k in range(1, 8):
                x = k * SQ3
                for row in range(8):
                    sl = slice(row * SQ3 + 8, (row + 1) * SQ3 - 8)
                    for prof in (np.abs(np.diff(Lb[sl, x - 7:x + 7], axis=1)).mean(0), np.abs(np.diff(Lb[x - 7:x + 7, sl], axis=0)).mean(1)):
                        i = int(np.argmax(prof))                    # prof[6] = saut entre x - 1 et x
                        autres = np.delete(prof, 6)
                        ok += i == 6 and prof[6] >= 2 * autres.max()
                        tot += 1
            if ok / tot < 0.9:
                bad.append(f"plateau : grille décalée ou bords flous ({ok / tot:.0%} des frontières nettes et à leur place, 90 % minimum)")
            # zones calmes des coordonnées : coin haut gauche des colonnes a / h, coin bas droit des rangées 1 / 8
            calm_bad = []
            for row in range(8):
                for col in (0, 7):
                    z = Lb[row * SQ3:row * SQ3 + CALME, col * SQ3:col * SQ3 + CALME]
                    if z.std() > 4:
                        calm_bad.append("abcdefgh"[col] + str(8 - row) + " (haut gauche)")
            for row in (0, 7):
                for col in range(8):
                    z = Lb[(row + 1) * SQ3 - CALME:(row + 1) * SQ3, (col + 1) * SQ3 - CALME:(col + 1) * SQ3]
                    if z.std() > 4:
                        calm_bad.append("abcdefgh"[col] + str(8 - row) + " (bas droite)")
            if calm_bad:
                # jusqu'à 4 cases (les angles, où aucun dessin ne libère les deux coins) : l'application détoure les coordonnées
                (bad if len(calm_bad) > 4 else warn).append(f"plateau : zones des coordonnées trop chargées (écart type L* > 4) : {', '.join(calm_bad[:6])}"
                           + (f" … (+{len(calm_bad) - 6})" if len(calm_bad) > 6 else ""))
            # couleurs des surbrillances dans le plateau (jaune, cyan saturés)
            hsv = np.array(Image.fromarray(board).convert("HSV")).reshape(-1, 3).astype(float)
            h, sat, v = hsv[:, 0] * 360 / 255, hsv[:, 1] / 255, hsv[:, 2] / 255
            for nom, lo, hi in (("jaune", 45, 70), ("cyan", 170, 200)):
                frac = ((h >= lo) & (h <= hi) & (sat > 0.55) & (v > 0.6)).mean()
                if frac > 0.002:
                    warn.append(f"plateau : {frac:.1%} de pixels {nom} saturé (couleur d'une surbrillance)")
            Lm = tuple(np.mean([means[k] for k in means if not is_dark(*k)], 0))
            Dm = tuple(np.mean([means[k] for k in means if is_dark(*k)], 0))
            info.append(f"plateau : case claire moyenne {_hex(Lm)}, foncée {_hex(Dm)}")
            for key, m in (("case_claire", Lm), ("case_foncee", Dm)):
                c = hex_rgb(s.get(key))
                if c and np.linalg.norm(lab(c) - lab(m)) > 6:
                    warn.append(f"skin.json : {key} {s[key]} ≠ moyenne mesurée {_hex(m)} (mettre la mesure)")
            if sid in CORPS:
                W, Bk = (hex_rgb(x) for x in CORPS[sid])
                for nom, a, b, mn in (("case foncée / pièce noire", Dm, Bk, 1.6), ("case foncée / pièce blanche", Dm, W, 2.4),
                                      ("case claire / pièce noire", Lm, Bk, 4.5)):
                    cr = contrast(a, b)
                    (bad if cr < mn else info).append(f"contraste {nom} : {cr:.2f} (minimum {mn})")
            else:
                warn.append(f"id « {sid} » inconnu : contraste avec les pièces non vérifié ({', '.join(CORPS)})")
            # coordonnées dans les cases et surbrillances
            for key, m in (("coord_sur_claire", Lm), ("coord_sur_foncee", Dm)):
                c = hex_rgb(s.get(key))
                if c and contrast(c, m) < 3:
                    bad.append(f"skin.json : {key} peu lisible sur sa case (contraste {contrast(c, m):.2f}, 3 minimum)")
            for key, v in s["surbrillances"].items():
                rg = rgba_css(v)
                if not rg:
                    continue
                sur = [("claire", Lm)] if key == "cible_sur_claire" else [("foncée", Dm)] if key == "cible_sur_foncee" else [("claire", Lm), ("foncée", Dm)]
                for nom, m in sur:
                    de = float(np.linalg.norm(lab(blend(m, rg)) - lab(m)))
                    if de < 12:
                        bad.append(f"surbrillance {key} invisible sur case {nom} (ΔE {de:.0f}, 12 minimum) : la remplacer dans skin.json")

    # ---- emblème
    fe = os.path.join(d, "plateau", "embleme_1024.png")
    if not os.path.exists(fe):
        warn.append("pas d'emblème (plateau/embleme_1024.png) : plateau sans emblème")
    else:
        em = Image.open(fe)
        if em.size != (1024, 1024):
            bad.append(f"emblème : {em.size[0]} × {em.size[1]} px, attendu 1024 × 1024")
        elif em.mode != "RGBA":
            bad.append("emblème : PNG transparent (RGBA) attendu")
        else:
            A = np.array(em.getchannel("A"))
            if max(A[:32].max(), A[-32:].max(), A[:, :32].max(), A[:, -32:].max()) > 8:
                bad.append("emblème : 32 px de marge transparente attendus sur les bords")
            if board is not None:
                zone = board[512:1536, 512:1536].astype(float)
                e = np.array(em).astype(float)
                a = e[..., 3:] / 255 * op
                comp = zone * (1 - a) + e[..., :3] * a
                dl = np.abs(lab(comp)[..., 0] - lab(zone)[..., 0])
                worst = float(np.percentile(dl, 99.9))
                (bad if worst > 8 else info).append(f"emblème à {op:.2f} d'opacité : écart maximal {worst:.1f} L* (8 au plus)")

    # ---- cadres
    for conf, C in CADRE.items():
        imgs = {}
        if not os.path.isdir(os.path.join(d, conf)):
            warn.append(f"cadre {conf} non livré : plateau sans cadre dans cette configuration")
            continue
        for n, (w, h, _, _) in list(C["parts"].items()) + list(C["orn"].items()):
            f = os.path.join(d, conf, n + ".png")
            if not os.path.exists(f):
                # téléphone : seules les bandes haut / bas s'affichent (côtés et coins : tablettes, plus tard)
                facultatif = n.startswith("ornement") or (conf == "mobile" and n not in ("bande_haut", "bande_bas"))
                (warn if facultatif else bad).append(f"manque {conf}/{n}.png ({w} × {h})")
                continue
            im = Image.open(f)
            if im.size != (w, h):
                bad.append(f"{conf}/{n}.png : {im.size[0]} × {im.size[1]} px, attendu {w} × {h}")
                continue
            if im.mode != "RGBA":
                warn.append(f"{conf}/{n}.png : sans transparence (RGBA attendu)")
            imgs[n] = np.array(im.convert("RGBA")).astype(float)
        # raccords coins / bandes
        def seam(a, b, nom):
            if a is None or b is None or len(a) != len(b):
                return
            m = (a[:, 3] > 128) & (b[:, 3] > 128)
            if m.sum() < 4:
                return
            de = np.linalg.norm(lab(a[m, :3]) - lab(b[m, :3]), axis=-1).mean()
            if de > 10:
                warn.append(f"{conf} : raccord visible {nom} (ΔE moyen {de:.0f})")
        g = imgs.get
        for cn, bh, bv, col_h, row_v in (("coin_hg", "bande_haut", "bande_gauche", (-1, 0), (-1, 0)),
                                         ("coin_hd", "bande_haut", "bande_droite", (0, -1), (-1, 0)),
                                         ("coin_bg", "bande_bas", "bande_gauche", (-1, 0), (0, -1)),
                                         ("coin_bd", "bande_bas", "bande_droite", (0, -1), (0, -1))):
            if g(cn) is None:
                continue
            if g(bh) is not None:
                seam(g(cn)[:, col_h[0]], g(bh)[:, col_h[1]], f"{cn} / {bh}")
            if g(bv) is not None:
                seam(g(cn)[row_v[0], :], g(bv)[row_v[1], :], f"{cn} / {bv}")
        if conf == "pc":
            cc = hex_rgb(s.get("coord_cadre_pc"))
            for n, sl in (("bande_gauche", (slice(None), slice(256 - COULOIR_PC, 256))), ("bande_droite", (slice(None), slice(0, COULOIR_PC))),
                          ("bande_haut", (slice(128 - COULOIR_PC, 128), slice(None))), ("bande_bas", (slice(0, COULOIR_PC), slice(None)))):
                if g(n) is None:
                    continue
                z = g(n)[sl]
                z = z[z[..., 3] > 128][:, :3]
                if not len(z):
                    bad.append(f"pc/{n}.png : couloir des coordonnées transparent")
                    continue
                Lz = lab(z)[..., 0]
                if Lz.std() > 4:
                    bad.append(f"pc/{n}.png : couloir des coordonnées trop chargé (écart type L* {Lz.std():.1f}, 4 au plus)")
                if cc and contrast(cc, z.mean(0)) < 4.5:
                    bad.append(f"pc/{n}.png : coord_cadre_pc peu lisible sur le couloir (contraste {contrast(cc, z.mean(0)):.2f}, 4,5 minimum)")
    for m in bad:
        print("ERREUR    " + m)
    for m in warn:
        print("ATTENTION " + m)
    for m in info:
        print("mesure    " + m)
    print("\n" + ("PLATEAU V3 VALIDE" if not bad else f"{len(bad)} erreur(s) à corriger"))
    return 0 if not bad else 1


def _pieces_dir(d, sid, given=None):
    for p in (given, os.path.join(HERE, "..", "assets", "mobile", "img", "skins", sid), os.path.join(HERE, "..", "pieces", sid)):
        if p and os.path.isdir(p):
            return p
    return None


def _piece(pdir, name, size):
    if not pdir:
        return None
    for ext in (".png", ".webp"):
        f = os.path.join(pdir, name + ext)
        if os.path.exists(f):
            return Image.open(f).convert("RGBA").resize((size, size), Image.LANCZOS)
    return None


def cmd_apercu3(d, pieces=None, out=None):
    """assemblages mobile et PC à la moitié de la taille réelle : cadre, plateau, emblème, surbrillances, coordonnées, pièces"""
    s = dict(SKIN3)
    sj = os.path.join(d, "skin.json")
    if os.path.exists(sj):
        s.update(json.load(open(sj, encoding="utf-8")))
    surb = {**SURB3, **(s.get("surbrillances") or {})}
    sid = s.get("id") or os.path.basename(os.path.normpath(d))
    pdir = _pieces_dir(d, sid, pieces)
    out = out or os.path.join(d, "apercu")
    os.makedirs(out, exist_ok=True)
    board = Image.open(os.path.join(d, "plateau", "plateau_2048.png")).convert("RGBA")
    fe = os.path.join(d, "plateau", "embleme_1024.png")
    if os.path.exists(fe):
        e = Image.open(fe).convert("RGBA")
        e.putalpha(e.getchannel("A").point(lambda v: int(v * float(s.get("embleme_opacite", 0.16)))))
        board.alpha_composite(e, (512, 512))
    ov = Image.new("RGBA", board.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for (c, r), key in (((4, 6), "dernier_coup"), ((4, 4), "arrivee"), ((6, 7), "selection"), ((2, 5), "indice")):
        od.rectangle([c * SQ3, r * SQ3, c * SQ3 + SQ3 - 1, r * SQ3 + SQ3 - 1], fill=rgba_css(surb[key]))
    for c, r in ((5, 5), (7, 5)):
        key = "cible_sur_foncee" if is_dark(c, r) else "cible_sur_claire"
        cx, cy, rad = c * SQ3 + SQ3 / 2, r * SQ3 + SQ3 / 2, SQ3 * 0.15
        od.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=rgba_css(surb[key]))
    board.alpha_composite(ov)
    for conf, C in CADRE.items():
        W, H = C["taille"]
        im = Image.new("RGBA", (W, H), (12, 12, 14, 255))
        for n, (w, h, x, y) in list(C["parts"].items()) + list(C["orn"].items()):
            f = os.path.join(d, conf, n + ".png")
            if os.path.exists(f):
                im.alpha_composite(Image.open(f).convert("RGBA"), (x, y))
        bx, by = C["plateau"]
        im.alpha_composite(board, (bx, by))
        dr = ImageDraw.Draw(im)
        fs = font(44 if conf == "mobile" else 52)
        Lc, Dc = hex_rgb(s.get("case_claire")) or (230, 230, 230), hex_rgb(s.get("case_foncee")) or (90, 90, 90)
        for i in range(8):
            if conf == "mobile":       # dans les cases du bord, couleur de la case opposée
                y, x = by + i * SQ3, bx + i * SQ3
                dr.text((bx + 12, y + 8), str(8 - i), font=fs, fill=hex_rgb(s["coord_sur_foncee" if is_dark(0, i) else "coord_sur_claire"]) or Lc)
                tw = dr.textlength("abcdefgh"[i], font=fs)
                dr.text((x + SQ3 - tw - 12, by + B3 - 56), "abcdefgh"[i], font=fs, fill=hex_rgb(s["coord_sur_foncee" if is_dark(i, 7) else "coord_sur_claire"]) or Lc)
            else:                      # dans le couloir du cadre
                cc = hex_rgb(s.get("coord_cadre_pc")) or Lc
                t = str(8 - i)
                tw = dr.textlength(t, font=fs)
                dr.text((bx - COULOIR_PC / 2 - tw / 2, by + i * SQ3 + SQ3 / 2 - 28), t, font=fs, fill=cc)
                t = "abcdefgh"[i]
                tw = dr.textlength(t, font=fs)
                dr.text((bx + i * SQ3 + SQ3 / 2 - tw / 2, by + B3 + COULOIR_PC / 2 - 30), t, font=fs, fill=cc)
        for r, row in enumerate(START):
            c = 0
            for ch in row:
                if ch.isdigit():
                    c += int(ch)
                    continue
                p = _piece(pdir, ("w" if ch.isupper() else "b") + ch.lower(), SQ3)
                if p:
                    im.alpha_composite(p, (bx + c * SQ3, by + r * SQ3))
                c += 1
        f = os.path.join(out, f"{conf}.png")
        im.resize((W // 2, H // 2), Image.LANCZOS).convert("RGB").save(f, optimize=True)
        print("aperçu :", f, "" if pdir else "(sans pièces : --pieces DOSSIER)")


def gabarit3_plateau():
    im = Image.new("RGB", (B3, B3))
    d = ImageDraw.Draw(im)
    f, f2 = font(30), font(40)
    for row in range(8):
        for col in range(8):
            dk = is_dark(col, row)
            x, y = col * SQ3, row * SQ3
            d.rectangle([x, y, x + SQ3 - 1, y + SQ3 - 1], fill=(120, 120, 124) if dk else (214, 212, 206))
            nm = "abcdefgh"[col] + str(8 - row)
            tw = d.textlength(nm, font=f2)
            d.text((x + SQ3 / 2 - tw / 2, y + SQ3 / 2 - 22), nm, font=f2, fill=(160, 160, 164) if dk else (182, 180, 174))
            zc = (255, 140, 0)
            if col in (0, 7):
                d.rectangle([x, y, x + CALME - 1, y + CALME - 1], outline=zc, width=4)
            if row in (0, 7):
                d.rectangle([x + SQ3 - CALME, y + SQ3 - CALME, x + SQ3 - 1, y + SQ3 - 1], outline=zc, width=4)
    for k in range(9):                                 # repères de la grille (1 px, hors des cases livrées)
        d.line([(k * SQ3 - (k == 8), 0), (k * SQ3 - (k == 8), B3)], fill=(255, 0, 255), width=1)
        d.line([(0, k * SQ3 - (k == 8)), (B3, k * SQ3 - (k == 8))], fill=(255, 0, 255), width=1)
    for i in range(0, 360, 6):                         # emplacement de l'emblème (1024 centré, marge 32)
        import math
        a0, a1 = math.radians(i), math.radians(i + 3)
        r = 480
        d.line([(1024 + r * math.cos(a0), 1024 + r * math.sin(a0)), (1024 + r * math.cos(a1), 1024 + r * math.sin(a1))], fill=(0, 150, 220), width=6)
    d.rectangle([512, 512, 1535, 1535], outline=(0, 150, 220), width=3)
    _etiquette(d, 1024, 1024, ["orange = zones calmes 88 × 88 des coordonnées",
                               "magenta = limites des cases (256 px)", "a1 en bas à gauche = FONCÉE",
                               "bleu = emblème 1024 × 1024 (calque séparé)"], font(40))
    return im


def _etiquette(d, cx, cy, lignes, f):
    """texte centré sur (cx, cy), sur un cartouche blanc"""
    hs = [f.size + 6 for _ in lignes]
    w = max(d.textlength(t, font=f) for t in lignes) + 16
    y = cy - sum(hs) / 2
    cx = min(max(cx, w / 2 + 2), d.im.size[0] - w / 2 - 3)     # reste dans l'image
    d.rectangle([cx - w / 2, y - 4, cx + w / 2, y + sum(hs) + 2], fill=(255, 255, 255), outline=(90, 90, 90), width=2)
    for t, h in zip(lignes, hs):
        d.text((cx - d.textlength(t, font=f) / 2, y), t, font=f, fill=(20, 20, 20))
        y += h


def gabarit3_cadre(conf):
    C = CADRE[conf]
    W, H = C["taille"]
    im = Image.new("RGB", (W, H), (250, 250, 250))
    d = ImageDraw.Draw(im)
    cols = {"bande": (190, 210, 235), "coin": (240, 190, 170)}
    bx, by = C["plateau"]
    for row in range(8):
        for col in range(8):
            d.rectangle([bx + col * SQ3, by + row * SQ3, bx + col * SQ3 + SQ3 - 1, by + row * SQ3 + SQ3 - 1],
                        fill=(150, 150, 154) if is_dark(col, row) else (222, 220, 214))
    for n, (w, h, x, y) in C["parts"].items():
        d.rectangle([x, y, x + w - 1, y + h - 1], fill=cols[n.split("_")[0]], outline=(40, 40, 40), width=2)
    if conf == "pc":                                   # couloir des coordonnées, hachuré (découpé à sa zone)
        for x0, y0, x1, y1 in ((256 - COULOIR_PC, 128, 255, 2175), (2304, 128, 2304 + COULOIR_PC - 1, 2175),
                               (256, 128 - COULOIR_PC, 2303, 127), (256, 2176, 2303, 2176 + COULOIR_PC - 1)):
            z = Image.new("RGB", (x1 - x0 + 1, y1 - y0 + 1), (255, 214, 170))
            zd = ImageDraw.Draw(z)
            for k in range(-z.height, z.width, 36):
                zd.line([(k, 0), (k + z.height, z.height)], fill=(255, 140, 0), width=3)
            zd.rectangle([0, 0, z.width - 1, z.height - 1], outline=(255, 140, 0), width=3)
            im.paste(z, (x0, y0))
    for n, (w, h, x, y) in C["orn"].items():
        d.rectangle([x + 3, y + 3, x + w - 4, y + h - 4], outline=(200, 140, 0), width=6)
    f = font(24 if conf == "mobile" else 30)
    for n, (w, h, x, y) in list(C["parts"].items()) + list(C["orn"].items()):
        if min(w, h) < 64:                             # bandes et coins de 32 px : décrits sur le plateau
            continue
        lab_ = [n, f"{w} × {h}"]
        if n.startswith("ornement"):
            cx, cy = x + w / 2, y + h / 2
        elif n in ("bande_haut", "bande_bas"):
            cx, cy = x + w * 0.16, y + h / 2
        elif n in ("bande_gauche", "bande_droite"):
            cx, cy = x + w / 2, y + h * 0.18
        else:
            cx, cy = x + w / 2, y + h / 2
        _etiquette(d, cx, cy, lab_, f)
    big = font(56)
    if conf == "mobile":
        notes = [f"PLATEAU 2048 × 2048 posé en ({bx}, {by})", f"assemblage {W} × {H}",
                 "bandes haut / bas 2048 × 96, ornements 512 × 96",
                 "bandes gauche / droite 32 × 2048, coins 32 × 96",
                 "(cachées sur téléphone en portrait :", "le plateau garde toute la largeur)"]
    else:
        notes = [f"PLATEAU 2048 × 2048 posé en ({bx}, {by})", f"assemblage {W} × {H}",
                 "orange hachuré = couloir des coordonnées", "(72 px contre le plateau, calme, sans ornement)"]
    _etiquette(d, bx + 1024, by + 1024, notes, big)
    return im


def factice3(d, sid="carmin"):
    """jeu V3 factice VALIDE (motifs simples) pour tester l'outil"""
    l, dk = PALETTE3.get(sid, PALETTE3["carmin"])
    s = {**SKIN3, "id": sid, "nom": "Factice V3", "case_claire": l, "case_foncee": dk, "coord_sur_claire": dk, "coord_sur_foncee": l, "coord_cadre_pc": l}
    Lc, Dc = hex_rgb(s["case_claire"]), hex_rgb(s["case_foncee"])
    os.makedirs(os.path.join(d, "plateau"), exist_ok=True)
    im = Image.new("RGB", (B3, B3))
    dr = ImageDraw.Draw(im)
    for row in range(8):
        for col in range(8):
            c = Dc if is_dark(col, row) else Lc
            x, y = col * SQ3, row * SQ3
            dr.rectangle([x, y, x + SQ3 - 1, y + SQ3 - 1], fill=c)
            g = tuple(max(0, v - 10) for v in c)            # gravure discrète hors des zones calmes
            for k in range(100, 220, 24):
                dr.line([(x + k, y + 96), (x + 96, y + k)], fill=g, width=4)
    im.save(os.path.join(d, "plateau", "plateau_2048.png"))
    e = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    mid = tuple((a + b) // 2 for a, b in zip(Lc, Dc)) + (255,)    # ton moyen : se devine sur les deux cases
    ImageDraw.Draw(e).ellipse([200, 200, 824, 824], outline=mid, width=40)
    e.save(os.path.join(d, "plateau", "embleme_1024.png"))
    for conf, C in CADRE.items():
        os.makedirs(os.path.join(d, conf), exist_ok=True)
        for n, (w, h, _, _) in list(C["parts"].items()) + list(C["orn"].items()):
            p = Image.new("RGBA", (w, h), (36, 20, 26, 255) if not n.startswith("ornement") else (0, 0, 0, 0))
            if n.startswith("ornement"):
                ImageDraw.Draw(p).rectangle([w * .3, h * .1, w * .7, h * .9] if w > h else [w * .1, h * .3, w * .9, h * .7], fill=(170, 40, 60, 255))
                if conf == "pc":                              # l'ornement laisse libre le couloir des coordonnées
                    q = np.array(p)
                    if n == "ornement_gauche":
                        q[:, 256 - COULOIR_PC:] = 0
                    elif n == "ornement_droite":
                        q[:, :COULOIR_PC] = 0
                    elif n == "ornement_haut":
                        q[128 - COULOIR_PC:] = 0
                    else:
                        q[:COULOIR_PC] = 0
                    p = Image.fromarray(q)
            p.save(os.path.join(d, conf, n + ".png"))
    json.dump(s, open(os.path.join(d, "skin.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)


# ------------------------------------------------------------------ V3.1 : assemblage à partir de dessins (cases, emblème, cadre)
def _reduire(im, w, h, nom):
    """réduction seulement : un dessin plus petit que sa place est refusé (pas d'agrandissement)"""
    if im.width < w or im.height < h:
        sys.exit(f"{nom} : {im.width} × {im.height} px, il en faut au moins {w} × {h} (aucun agrandissement)")
    return im.resize((w, h), Image.LANCZOS) if im.size != (w, h) else im


def cmd_cases(atlas, out, grille="4x2", marge=0.02):
    """découpe un atlas de cases dessinées (grille régulière) en claire_NN.png / foncee_NN.png, triées par luminosité"""
    nc, nr = (int(v) for v in grille.lower().split("x"))
    im = Image.open(atlas).convert("RGB")
    W, H = im.size
    tiles = []
    for r in range(nr):
        for c in range(nc):
            x0, x1, y0, y1 = W * c / nc, W * (c + 1) / nc, H * r / nr, H * (r + 1) / nr
            s = min(x1 - x0, y1 - y0) * (1 - 2 * marge)          # carré centré, sans les filets de séparation
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            t = im.crop((round(cx - s / 2), round(cy - s / 2), round(cx + s / 2), round(cy + s / 2)))
            tiles.append((float(lab(np.array(t))[..., 0].mean()), t))
    med = np.median([l for l, _ in tiles])
    os.makedirs(out, exist_ok=True)
    nl = nd = 0
    for l, t in tiles:
        if l >= med:
            nl += 1
            t.save(os.path.join(out, f"claire_{nl:02d}.png"))
        else:
            nd += 1
            t.save(os.path.join(out, f"foncee_{nd:02d}.png"))
    print(f"{nl} cases claires, {nd} foncées ({tiles[0][1].width} px) dans {out}")


ORIENTS = [None, Image.FLIP_LEFT_RIGHT, Image.FLIP_TOP_BOTTOM, Image.ROTATE_90, Image.ROTATE_180, Image.ROTATE_270, Image.TRANSPOSE, Image.TRANSVERSE]


def _calme(t, hg=True, bd=True):
    """agitation des coins où l'application écrit les coordonnées (haut gauche : colonnes a / h, bas droit : rangées 1 / 8)"""
    Lt = lab(np.array(t))[..., 0]
    return (Lt[:CALME, :CALME].std() if hg else 0) + (Lt[-CALME:, -CALME:].std() if bd else 0)


def _variante(col, row, n):
    """variante d'une case : jamais la même que ses voisines en diagonale (même couleur) ; retournée une rangée sur deux"""
    return (col + 2 * row) % n, (row // 2) % 2 == 1


def _bande(d, prefixe, w, h):
    """bande horizontale : embout gauche (+ miroir à droite), segment répété en miroir, ornement au centre"""
    def get(n):
        f = os.path.join(d, f"{prefixe}_{n}.png")
        return Image.open(f).convert("RGBA") if os.path.exists(f) else None
    emb, seg, orn = get("embout"), get("segment"), get("ornement")
    if not (emb and seg):
        return None
    k = h / emb.height
    bb = emb.getchannel("A").point(lambda v: 255 if v > 240 else 0).getbbox()
    if bb:                                               # côté segment : bord franc
        emb = emb.crop((0, 0, bb[2], emb.height))
    emb = _reduire(emb, max(1, round(emb.width * k)), h, f"{prefixe}_embout")
    seg = _reduire(seg, max(1, round(seg.width * h / seg.height)), h, f"{prefixe}_segment")
    band = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    x, i = emb.width, 0
    while x < w - emb.width:
        band.alpha_composite(seg if i % 2 == 0 else seg.transpose(Image.FLIP_LEFT_RIGHT), (x, 0))
        x, i = x + seg.width - 1, i + 1
    band.alpha_composite(emb, (0, 0))
    band.alpha_composite(emb.transpose(Image.FLIP_LEFT_RIGHT), (w - emb.width, 0))
    if orn:
        orn = _reduire(orn, max(1, round(orn.width * h / orn.height)), h, f"{prefixe}_ornement")
        band.alpha_composite(orn, ((w - orn.width) // 2, 0))
    return band


def cmd_cadre_planche(planche, out, prefixe="haut"):
    """planche du cadre sur fond uni (magenta conseillé) : en haut l'ornement central, en bas à gauche l'embout, en bas à droite
    le segment répétable -> out/<prefixe>_ornement.png, _embout.png, _segment.png (fond retiré, à la taille du dessin)"""
    arr = np.array(Image.open(planche).convert("RGBA"))
    a, bg = _mask(arr)
    boxes = sorted(_components(a, 2000), key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]))[:3]
    if len(boxes) < 3:
        sys.exit(f"{planche} : {len(boxes)} dessin(s) trouvé(s), il en faut 3 (ornement, embout, segment) séparés par le fond")
    haut = min(boxes, key=lambda b: b[1])
    bas = sorted([b for b in boxes if b is not haut], key=lambda b: b[0])
    rgba = arr.astype(float)
    if bg is not None:                                   # retire la teinte du fond des bords (comme pour les pièces)
        al = a[..., None]
        rgba[..., :3] = np.where(al > 0.02, (rgba[..., :3] - (1 - al) * np.array(bg)) / np.maximum(al, 0.02), 0)
    rgba[..., 3] = a * 255
    img = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8))
    os.makedirs(out, exist_ok=True)
    for nom, b in (("ornement", haut), ("embout", bas[0]), ("segment", bas[1])):
        t = img.crop(b)
        if nom == "segment":                             # bords francs : les segments se posent bout à bout sans liseré
            bb = t.getchannel("A").point(lambda v: 255 if v > 240 else 0).getbbox()
            t = t.crop(bb) if bb else t
        t.save(os.path.join(out, f"{prefixe}_{nom}.png"))
        print(f"{prefixe}_{nom}.png : {t.width} × {t.height} px" + ("  (192 px de haut au moins conseillés)" if t.height < 192 else ""))


def cmd_assembler(src, out, sid, foncees_k=1.0, claires_k=1.0):
    """src/cases/claire_*.png + foncee_*.png (≥ 256 px), src/embleme.png (facultatif, fond transparent ou uni),
    src/cadre/haut_embout|segment|ornement.png (+ bas_*, sinon le haut retourné) -> dossier V3 complet dans out"""
    cs = os.path.join(src, "cases")
    claires = sorted(f for f in os.listdir(cs) if f.startswith("claire_"))
    foncees = sorted(f for f in os.listdir(cs) if f.startswith("foncee_"))
    if len(claires) < 4 or len(foncees) < 4:
        sys.exit(f"il faut au moins 4 cases claires et 4 foncées dans {cs} ({len(claires)} / {len(foncees)})")
    L = [_reduire(Image.open(os.path.join(cs, f)).convert("RGB"), SQ3, SQ3, f) for f in claires]
    D = [_reduire(Image.open(os.path.join(cs, f)).convert("RGB"), SQ3, SQ3, f) for f in foncees]
    from PIL import ImageEnhance
    if foncees_k != 1.0:                                 # luminosité des cases foncées (contraste avec les pièces noires)
        D = [ImageEnhance.Brightness(t).enhance(foncees_k) for t in D]
    if claires_k != 1.0:
        L = [ImageEnhance.Brightness(t).enhance(claires_k) for t in L]
    os.makedirs(os.path.join(out, "plateau"), exist_ok=True)
    board = Image.new("RGB", (B3, B3))
    pose = {}
    for row in range(8):
        for col in range(8):
            jeu = D if is_dark(col, row) else L
            v, miroir = _variante(col, row, len(jeu))
            t = jeu[v].transpose(Image.FLIP_LEFT_RIGHT) if miroir else jeu[v]
            hg, bd = col in (0, 7), row in (0, 7)
            if hg or bd:
                # case du bord : la variante et l'orientation (rotation / miroir, dessin intact) qui dégagent les coins des
                # coordonnées, sans reprendre le dessin d'une voisine en diagonale déjà posée
                voisins = {pose.get((col - 1, row - 1)), pose.get((col + 1, row - 1))}
                cands = [(_calme(c, hg, bd), i, c) for i, base in enumerate(jeu) if i not in voisins or len(jeu) <= 2
                         for c in [base if o is None else base.transpose(o) for o in ORIENTS]]
                _, v, t = min(cands, key=lambda x: x[0])
            pose[(col, row)] = v
            board.paste(t, (col * SQ3, row * SQ3))
    board.save(os.path.join(out, "plateau", "plateau_2048.png"))
    arr = np.array(board)
    lm = tuple(np.mean([arr[r * SQ3:(r + 1) * SQ3, c * SQ3:(c + 1) * SQ3].reshape(-1, 3).mean(0) for r in range(8) for c in range(8) if not is_dark(c, r)], 0))
    dm = tuple(np.mean([arr[r * SQ3:(r + 1) * SQ3, c * SQ3:(c + 1) * SQ3].reshape(-1, 3).mean(0) for r in range(8) for c in range(8) if is_dark(c, r)], 0))
    fe = os.path.join(src, "embleme.png")
    if os.path.exists(fe):
        e = Image.open(fe).convert("RGBA")
        a, _ = _mask(np.array(e))
        e.putalpha(Image.fromarray((a * 255).astype(np.uint8)))
        e = e.crop(e.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox())
        k = min(960 / e.width, 960 / e.height, 1.0)                 # jamais agrandi : un petit emblème reste petit
        if max(e.size) * k < 640:
            sys.exit(f"embleme.png : dessin de {e.width} × {e.height} px, trop petit (640 px au moins sur le grand côté)")
        e = e.resize((round(e.width * k), round(e.height * k)), Image.LANCZOS)
        em = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
        em.alpha_composite(e, ((1024 - e.width) // 2, (1024 - e.height) // 2))
        em.save(os.path.join(out, "plateau", "embleme_1024.png"))
    cd = os.path.join(src, "cadre")
    if os.path.isdir(cd):
        os.makedirs(os.path.join(out, "mobile"), exist_ok=True)
        haut = _bande(cd, "haut", 2048, 96)
        bas = _bande(cd, "bas", 2048, 96) or (haut.transpose(Image.FLIP_TOP_BOTTOM) if haut else None)
        if haut:
            haut.save(os.path.join(out, "mobile", "bande_haut.png"))
            bas.save(os.path.join(out, "mobile", "bande_bas.png"))
    l, dk = _hex(lm), _hex(dm)
    s = {**SKIN3, "id": sid, "nom": sid, "case_claire": l, "case_foncee": dk, "coord_sur_claire": dk, "coord_sur_foncee": l, "coord_cadre_pc": l}
    old = os.path.join(out, "skin.json")
    if os.path.exists(old):
        s = {**s, **{k: v for k, v in json.load(open(old, encoding="utf-8")).items() if k in ("nom", "embleme_opacite", "surbrillances")}}
    json.dump(s, open(old, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"plateau assemblé dans {out} (cases {l} / {dk})")
    return cmd_verifier3(out)


def cmd_brief_lisible(out):
    """zip à transmettre : commande, pièces actuelles des 4 collections (512 px, référence de style), gabarits, outil"""
    root, files = "ENOS-pieces-lisibles", {}
    b = io.BytesIO()
    gabarit_tailles().convert("RGB").save(b, "PNG", optimize=True)
    files["gabarits/tailles_des_pieces.png"] = b.getvalue()
    b = io.BytesIO()
    gabarit_planche().convert("RGB").save(b, "PNG", optimize=True)
    files["gabarits/planche_a_joindre_1536x1024.png"] = b.getvalue()
    files["COMMANDE_PIECES_LISIBLES.md"] = open(os.path.join(HERE, "skin_brief", "COMMANDE_PIECES_LISIBLES.md"), "rb").read()
    for sid in CORPS:
        d = os.path.join(HERE, "..", "art", "skins", sid)
        for k in STD:
            for c in "wb":
                f = os.path.join(d, c + k + ".png")
                if os.path.exists(f):
                    files[f"pieces_actuelles/{sid}/{c}{k}.png"] = open(f, "rb").read()
    files["outils/skin_kit.py"] = open(os.path.abspath(__file__), "rb").read()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(f"{root}/{n}", data)
    print(f"{out} : {len(files)} fichiers")


def cmd_brief3(out):
    root = "ENOS-plateaux-V3"
    files = {}

    def add_img(name, im):
        b = io.BytesIO()
        im.save(b, "PNG", optimize=True)
        files[name] = b.getvalue()

    add_img("gabarits_v3/1_plateau_2048x2048.png", gabarit3_plateau())
    add_img("gabarits_v3/2_cadre_mobile_2112x2240.png", gabarit3_cadre("mobile"))
    add_img("gabarits_v3/3_cadre_pc_2560x2304.png", gabarit3_cadre("pc"))
    for n in ("CAHIER_PLATEAUX_V3.md", "COMMANDE_DESSINS_V3_1.md"):
        files[n] = open(os.path.join(HERE, "skin_brief", n), "rb").read()
    for sid in CORPS:
        l, dk = PALETTE3[sid]
        m = {**SKIN3, "id": sid, "nom": {"carmin": "E.N.O.S. Carmin", "glorius": "GLORIUS", "glacier": "ETO Glacier", "signature": "Signature"}[sid],
             "case_claire": l, "case_foncee": dk, "coord_sur_claire": dk, "coord_sur_foncee": l, "coord_cadre_pc": l}
        files[f"modeles/{sid}/skin.json"] = json.dumps(m, ensure_ascii=False, indent=2).encode("utf-8")
        pd = os.path.join(HERE, "..", "assets", "mobile", "img", "skins", sid)
        if os.path.isdir(pd):                          # pièces actuelles (référence de lisibilité)
            for f in sorted(os.listdir(pd)):
                files[f"pieces/{sid}/{f}"] = open(os.path.join(pd, f), "rb").read()
    files["outils/skin_kit.py"] = open(os.path.abspath(__file__), "rb").read()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(f"{root}/{n}", data)
    print(f"{out} : {len(files)} fichiers")




def cmd_brief(out):
    root = "ENOS-skins"
    tmp = os.path.join(os.path.dirname(os.path.abspath(out)), "_skin_brief_tmp")
    os.makedirs(tmp, exist_ok=True)
    files = {}

    def add_img(name, im):
        b = io.BytesIO()
        im.convert("RGB").save(b, "PNG", optimize=True)
        files[name] = b.getvalue()

    add_img("gabarits/1_tailles_des_pieces.png", gabarit_tailles())
    add_img("gabarits/2_planche_a_joindre_1536x1024.png", gabarit_planche())
    add_img("gabarits/3_plateau_et_surbrillances.png", gabarit_plateau())
    ph = os.path.join(tmp, "factice")
    placeholder_set(ph)
    cmd_apercu(ph, os.path.join(tmp, "apercu.png"), sq=96)
    files["exemple/apercu_jeu_factice.png"] = open(os.path.join(tmp, "apercu.png"), "rb").read()
    for f in sorted(os.listdir(ph)):
        files["exemple/jeu_factice/" + f] = open(os.path.join(ph, f), "rb").read()
    files["skin_modele.json"] = json.dumps({**DEFAULT_SKIN, "nom": "Nom du skin", "auteur": "", "_aide": "Couleurs #RRGGBB ; surbrillances en rgba(r,g,b,opacité). Supprime cette ligne."},
                                           ensure_ascii=False, indent=2).encode("utf-8")
    for n in ("LISEZMOI.md", "PROMPTS_CHATGPT.md"):
        files[n] = open(os.path.join(HERE, "skin_brief", n), "rb").read()
    files["outils/skin_kit.py"] = open(os.path.abspath(__file__), "rb").read()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(f"{root}/{n}", data)
    import shutil
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"{out} : {len(files)} fichiers")


def cmd_integrer(d, sid):
    if not re.fullmatch(r"[a-z0-9_]{2,24}", sid or ""):
        sys.exit("ID = lettres minuscules, chiffres ou _ (ex. carmin)")
    if cmd_verifier(d):
        sys.exit("skin refusé : corriger les erreurs ci-dessus")
    out = os.path.join(HERE, "..", "assets", "mobile", "img", "skins", sid)
    os.makedirs(out, exist_ok=True)
    for c in "wb":
        for k in STD:
            Image.open(os.path.join(d, c + k + ".png")).convert("RGBA").resize((256, 256), Image.LANCZOS).save(os.path.join(out, c + k + ".webp"), "WEBP", quality=90, method=6)
    s = dict(DEFAULT_SKIN)
    if os.path.exists(os.path.join(d, "skin.json")):
        s.update(json.load(open(os.path.join(d, "skin.json"), encoding="utf-8")))
    print(f"\n12 pièces écrites dans {os.path.normpath(out)}. Ligne à ajouter dans LIST de js/skins.js :")
    print(f'    {{ id: "{sid}", n: "{s["nom"]}", s: "…", l: "{s["case_claire"]}", d: "{s["case_foncee"]}" }},')
    print("puis : python build_learn_data.py --sync, et python android/tests/t_skins.py")


def main(a):
    if len(a) >= 2 and a[0] == "brief":
        return cmd_brief(a[1])
    if len(a) >= 3 and a[0] == "decouper":
        col = a[a.index("--couleur") + 1] if "--couleur" in a else ""
        pcs = a[a.index("--pieces") + 1] if "--pieces" in a else STD
        return cmd_decouper(a[1], a[2], col, pcs)
    if len(a) >= 2 and a[0] == "verifier":
        return cmd_verifier(a[1])
    if len(a) >= 3 and a[0] == "integrer":
        return cmd_integrer(a[1], a[2])
    if len(a) >= 2 and a[0] == "lisibilite":
        return cmd_lisibilite(a[1])
    if len(a) >= 2 and a[0] == "brief_lisible":
        return cmd_brief_lisible(a[1])
    if len(a) >= 2 and a[0] == "brief3":
        return cmd_brief3(a[1])
    if len(a) >= 2 and a[0] == "verifier3":
        return cmd_verifier3(a[1])
    if len(a) >= 2 and a[0] == "apercu3":
        return cmd_apercu3(a[1], a[a.index("--pieces") + 1] if "--pieces" in a else None)
    if len(a) >= 3 and a[0] == "cases":
        return cmd_cases(a[1], a[2], a[a.index("--grille") + 1] if "--grille" in a else "4x2")
    if len(a) >= 3 and a[0] == "cadre":
        return cmd_cadre_planche(a[1], a[2], "bas" if "--bas" in a else "haut")
    if len(a) >= 4 and a[0] == "assembler":
        return cmd_assembler(a[1], a[2], a[3], float(a[a.index("--foncees") + 1]) if "--foncees" in a else 1.0,
                             float(a[a.index("--claires") + 1]) if "--claires" in a else 1.0)
    if len(a) >= 2 and a[0] == "factice3":
        return factice3(a[1], a[2] if len(a) > 2 else "carmin")
    if len(a) >= 2 and a[0] == "apercu":
        return cmd_apercu(a[1], a[2] if len(a) > 2 else None)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]) or 0)
