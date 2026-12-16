import sys, os
import numpy as np
from PIL import Image
P, OUT, T = sys.argv[1:4]
sys.path.insert(0, T)
from sombre2 import flood_border, components, bbox
im0 = Image.open(P).convert("RGB")
ROWS = {"b": (0, 40, 845, 372), "w": (0, 378, 845, 722)}        # rouge = Noirs (haut), bleu = Blancs
os.makedirs(OUT, exist_ok=True)
HALO = {"w": [(262, 0, 340, 150), (615, 20, 725, 125), (340, 20, 445, 110)]}   # coordonnées dans la rangée
for c, box in ROWS.items():
    s = np.array(im0.crop(box)).astype(float)
    lum = s.mean(-1); chroma = s.max(-1) - s.min(-1)
    bgish = (lum < 46) & (chroma < 16)
    halo = (lum < 62) & (chroma < 60) & (s[..., 2] > s[..., 0] + 6)          # halo bleuté de la flamme (dame) et du cristal (tour), seulement là
    for x0, y0, x1, y1 in HALO.get(c, []):
        bgish[y0:y1, x0:x1] |= halo[y0:y1, x0:x1]
    bg = flood_border(bgish, seed=(lum < 40) & (chroma < 12))
    body = ~bg
    keep = np.zeros_like(body)
    for cc in components(body):
        if cc.sum() > 300: keep |= cc
    col = keep.sum(0)
    # creux entre pièces
    cuts = [lo + int(np.argmin(col[lo:hi])) for lo, hi in ((160, 195), (300, 345), (430, 465), (585, 615), (720, 755))]
    print(c, "coupes", cuts, [int(col[x]) for x in cuts])
    edges = [0] + cuts + [keep.shape[1] - 1]
    runs = list(zip(edges[:-1], edges[1:]))
    # alpha : bord adouci selon la luminance (fond ~30-38)
    alpha = np.where(keep, 1.0, 0.0)
    edge = keep & ~(np.roll(keep, 1, 0) & np.roll(keep, -1, 0) & np.roll(keep, 1, 1) & np.roll(keep, -1, 1))
    soft = np.clip((lum - 34) / 30, 0.2, 1)
    alpha = np.where(edge, np.minimum(alpha, soft), alpha)
    bgc = np.array([31, 31, 37.])
    a3 = np.clip(alpha, 1e-3, 1)[..., None]
    rgb = np.clip((s - (1 - a3) * bgc) / a3, 0, 255)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    for (x0, x1), k in zip(runs, "kqbnrp"):
        m = np.zeros_like(keep); m[:, x0:x1 + 1] = keep[:, x0:x1 + 1]
        comps = components(m); big = max(cc.sum() for cc in comps); m = np.zeros_like(m)
        for cc in comps:
            if cc.sum() > 0.04 * big: m |= cc
        bb = bbox(m)
        piece = rgba.copy(); piece[..., 3] = np.where(m, piece[..., 3], 0)
        Image.fromarray(piece, "RGBA").crop((max(0, bb[0] - 2), max(0, bb[1] - 2), bb[2] + 2, bb[3] + 2)).save(f"{OUT}/{c}{k}.png")
        print(c, k, [int(v) for v in bb])
