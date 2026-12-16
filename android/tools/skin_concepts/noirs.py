"""Détourage autonome d'une planche de pièces SOMBRES sur fond sombre : corps = plus clair que le fond,
fentes sombres refermées (fermeture morphologique) avant de boucher l'intérieur, contour régulier de K px."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from sombre2 import load, flood_border, components, dil, rgba, bbox

TB = float(os.environ.get("TB", 8))
CL = int(os.environ.get("CL", 3))
K = int(os.environ.get("K", 3))
GAP = int(os.environ.get("GAP", 6))


def ero(m, r):
    return np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * r + 1))) > 127


def main(src, outdir, order):
    im, a, s, bg = load(src)
    lum = s.mean(-1)
    d = np.sqrt(((s - bg) ** 2).sum(-1))
    cand = (lum > bg.mean() + TB) | (d > float(os.environ.get("TD", 18)))
    cand = ero(dil(cand, CL), CL)                        # referme les fentes
    body = ~flood_border(~cand)
    for comp in components(body & ~cand):
        if comp.sum() > 60 and d[comp].mean() < 7:
            body &= ~comp
    keep = np.zeros_like(body)
    for c in components(body):
        if c.sum() > 40:
            keep |= c
    cols = keep.any(0)
    runs, x, W = [], 0, len(cols)
    while x < W:
        if cols[x]:
            x0, gap = x, 0
            while x < W and gap < GAP:
                gap = 0 if cols[x] else gap + 1
                x += 1
            runs.append((x0, x - gap))
        else:
            x += 1
    pieces = []
    for x0, x1 in runs:
        m = np.zeros_like(keep)
        m[:, x0:x1] = keep[:, x0:x1]
        if m.sum() > 500:
            pieces.append(m)
    if os.environ.get("PICK"):
        pieces = [max(pieces, key=lambda c: c.sum())]
    if len(pieces) != len(order):
        sys.exit(f"{len(pieces)} pièces trouvées, {len(order)} attendues")
    os.makedirs(outdir, exist_ok=True)
    for comp, k in zip(pieces, order):
        sil = dil(comp, K)
        x0, y0, x1, y1 = bbox(sil)
        x0, y0, x1, y1 = max(0, x0 - 2), max(0, y0 - 2), min(sil.shape[1], x1 + 2), min(sil.shape[0], y1 + 2)
        rgba(im, sil).crop((x0, y0, x1, y1)).save(f"{outdir}/{os.environ.get('C', 'b')}{k}.png")
    print(len(pieces), "pièces")


if __name__ == "__main__":
    main(*sys.argv[1:4])
