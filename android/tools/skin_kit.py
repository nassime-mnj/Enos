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


# ------------------------------------------------------------------ dossier à transmettre
HERE = os.path.dirname(os.path.abspath(__file__))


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
    if len(a) >= 2 and a[0] == "apercu":
        return cmd_apercu(a[1], a[2] if len(a) > 2 else None)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]) or 0)
