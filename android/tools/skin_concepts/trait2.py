"""Détourage des rangées de pièces d'une planche concept sur fond sombre.
Fond = pixels reliés au bord dont la luminance reste entre le trait noir (lo) et le corps des pièces (hi).
Pièces séparées par les colonnes des recadrages fournis (boites.json)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from sombre2 import flood_border, components, rgba, bbox

M = 10


def row(concept, boxes, out, c, lo_k=0.55, hi_d=8):
    im0 = Image.open(concept).convert("RGB")
    xs = sorted({b[0] for b in boxes.values()} | {b[2] for b in boxes.values()})
    y0, y1 = min(b[1] for b in boxes.values()) - M, max(b[3] for b in boxes.values()) + M
    X0, X1 = xs[0] - M, xs[-1] + M
    im = im0.crop((X0, y0, X1, y1))
    s = np.array(im.filter(ImageFilter.MedianFilter(3))).astype(float)
    edge = np.concatenate([s[0], s[-1], s[:, 0], s[:, -1]])
    bg = np.median(edge, 0)
    lum = s.mean(-1)
    d0 = np.sqrt(((s - bg) ** 2).sum(-1))
    L = bg.mean()
    outside = flood_border((lum > lo_k * L) & (lum < L + hi_d) & (d0 < 25), seed=d0 < 10)
    body = ~outside
    for comp in components(body & (d0 < 8)):
        if comp.sum() > 60 and d0[comp].mean() < 5:           # ouverture fermée, couleur du fond
            body &= ~comp
    rep = {}
    for k, b in boxes.items():
        m = np.zeros_like(body)
        m[:, b[0] - X0:b[2] - X0] = body[:, b[0] - X0:b[2] - X0]
        comps = components(m)
        big = max(cc.sum() for cc in comps)
        keep = np.zeros_like(m)
        for cc in comps:
            if cc.sum() > 0.03 * big:
                keep |= cc
        bx = bbox(keep)
        touche = bx[0] <= b[0] - X0 + 1 or bx[2] >= b[2] - X0 - 1 or bx[1] <= 1 or bx[3] >= keep.shape[0] - 1
        x0, yy0, x1, yy1 = max(0, bx[0] - 2), max(0, bx[1] - 2), min(keep.shape[1], bx[2] + 2), min(keep.shape[0], bx[3] + 2)
        rgba(im, keep).crop((x0, yy0, x1, yy1)).save(f"{out}/{c}{k}.png")
        rep[k] = {"taille": [int(x1 - x0), int(yy1 - yy0)], "touche_bord": bool(touche)}
    return rep


if __name__ == "__main__":
    D, O, sk, B = sys.argv[1:5]
    boxes = json.load(open(B))[sk]
    os.makedirs(O, exist_ok=True)
    for c in "wb":
        bx = boxes[c]
        if "p" not in bx:                                      # dernier recadrage non retrouvé : jusqu'au bout de la planche
            last = max(bx.values(), key=lambda b: b[2])
            bx["p"] = [last[2], last[1], last[2] + 113, last[3]]
        print(sk, c, json.dumps(row(f"{D}/concept_original.png", bx, O, c,
                                    float(os.environ.get("LO", 0.55)), float(os.environ.get("HI", 8)))))
