"""Détourage d'une paire de planches (blancs / noirs, même dessin) sur fond sombre.
Silhouette lue sur les BLANCS (corps clair, sans ambiguïté), contour noir régulier de K px,
reportée sur les noirs après recalage pièce par pièce."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

K = int(os.environ.get("K", 3))
TW = float(os.environ.get("TW", 25))
GAP = int(os.environ.get("GAP", 6))


def load(p):
    im = Image.open(p).convert("RGB")
    a = np.array(im).astype(float)
    s = np.array(im.filter(ImageFilter.MedianFilter(5))).astype(float)
    edge = np.concatenate([s[0], s[-1], s[:, 0], s[:, -1]])
    return im, a, s, np.median(edge, 0)


def flood_border(mask, seed=None):
    """pixels de mask (bool) reliés au bord (départ : pixels du bord dans seed, s'il est donné)"""
    H, W = mask.shape
    c = Image.fromarray((mask * 255).astype(np.uint8), "L").copy()
    px = c.load()
    for p in [(x, 0) for x in range(W)] + [(x, H - 1) for x in range(W)] + [(0, y) for y in range(H)] + [(W - 1, y) for y in range(H)]:
        if px[p] == 255 and (seed is None or seed[p[1], p[0]]):
            ImageDraw.floodfill(c, p, 128)
    return np.array(c) == 128


def components(mask):
    c = Image.fromarray((mask * 255).astype(np.uint8), "L").copy()
    px = c.load()
    out = []
    for y, x in zip(*np.nonzero(mask)):
        if px[int(x), int(y)] != 255:
            continue
        ImageDraw.floodfill(c, (int(x), int(y)), 77)
        comp = np.array(c) == 77
        out.append(comp)
        c.paste(10, mask=Image.fromarray((comp * 255).astype(np.uint8)))
    return out


def body_white(s, bg):
    lum = s.mean(-1)
    outside = flood_border(lum < bg.mean() + TW)
    body = ~outside
    # poches fermées : vraies ouvertures si leur couleur est celle du fond
    d = np.sqrt(((s - bg) ** 2).sum(-1))
    for comp in components(body & (lum < bg.mean() + TW)):
        if comp.sum() > 60 and d[comp].mean() < 7:
            body &= ~comp
    keep = np.zeros_like(body)
    for c in components(body):
        if c.sum() > 40:
            keep |= c
    # pièces = groupes de colonnes séparés par au moins 6 colonnes vides
    cols = keep.any(0)
    runs, x = [], 0
    W = len(cols)
    while x < W:
        if cols[x]:
            x0 = x
            gap = 0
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
    return keep, pieces


def dil(m, r):
    return np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * r + 1))) > 127


def rgba(im, sil):
    a = Image.fromarray((sil * 255).astype(np.uint8))
    soft = np.array(a.filter(ImageFilter.GaussianBlur(0.7)))
    out = im.convert("RGBA")
    out.putalpha(Image.fromarray(np.minimum(soft, np.array(a)).astype(np.uint8)))
    return out


def bbox(m):
    ys, xs = np.nonzero(m)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def main(wp, bp, outdir, order):
    os.makedirs(outdir, exist_ok=True)
    imw, aw, sw, bgw = load(wp)
    imb, ab, sb, bgb = load(bp)
    body, pieces = body_white(sw, bgw)
    pieces.sort(key=lambda c: bbox(c)[0])
    if os.environ.get("PICK"):
        pieces = [max(pieces, key=lambda c: c.sum())]
    if len(pieces) != len(order):
        sys.exit(f"{len(pieces)} pièces trouvées, {len(order)} attendues")
    db = np.sqrt(((sb - bgb) ** 2).sum(-1))
    Hb, Wb = db.shape
    rep = {}
    for comp, k in zip(pieces, order):
        sil = dil(comp, K)
        x0, y0, x1, y1 = bbox(sil)
        pad = 2
        x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(sil.shape[1], x1 + pad), min(sil.shape[0], y1 + pad)
        rgba(imw, sil).crop((x0, y0, x1, y1)).save(f"{outdir}/w{k}.png")
        # recalage sur les noirs : translation qui met le corps blanc sur le « non-fond » des noirs
        bodyc = comp[y0:y1, x0:x1]
        best = None
        for dy in range(-24, 25):
            for dx in range(-24, 25):
                X0, Y0 = x0 + dx, y0 + dy
                if X0 < 0 or Y0 < 0 or X0 + (x1 - x0) > Wb or Y0 + (y1 - y0) > Hb:
                    continue
                nb = db[Y0:Y0 + y1 - y0, X0:X0 + x1 - x0] > 10
                sc = (nb & bodyc).sum() - 2 * (~nb & bodyc).sum()
                if best is None or sc > best[0]:
                    best = (sc, dx, dy)
        _, dx, dy = best
        X0, Y0 = x0 + dx, y0 + dy
        silc = sil[y0:y1, x0:x1]
        region = ab[Y0:Y0 + y1 - y0, X0:X0 + x1 - x0]
        dreg = db[Y0:Y0 + y1 - y0, X0:X0 + x1 - x0]
        # contrôle : part du corps blanc qui tombe sur du fond chez les noirs ; part de « pièce » noire hors silhouette
        miss = float(((dreg < 5) & bodyc).sum() / bodyc.sum())
        extra = float(((dreg > 25) & ~dil(silc, 2)).sum() / bodyc.sum())
        rep[k] = {"decalage": [dx, dy], "corps_sur_fond": round(miss, 4), "noir_hors_silhouette": round(extra, 4)}
        imc = Image.fromarray(region.astype(np.uint8))
        rgba(imc, silc).save(f"{outdir}/b{k}.png")
    print(json.dumps(rep))


if __name__ == "__main__":
    main(*sys.argv[1:5])
