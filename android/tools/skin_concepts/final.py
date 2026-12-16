"""Assemble les meilleures découpes, nettoie (miettes, liseré pointillé), écrit les 12 pièces par jeu."""
import sys, os, shutil
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from sombre2 import components, dil, bbox

S, OUT = sys.argv[1:3]
SRC = {  # jeu -> {couleur: dossier}
    "obsidian": {"w": "cut_obsidian", "b": "tr_obsidian"},
    "arctic": {"w": "cut_arctic", "b": "cut_arctic"},
    "jade_imperial": {"w": "cut_jade_imperial", "b": "cut_jade_imperial"},
    "amethyst": {"w": "cut_amethyst", "b": "cut_amethyst"},
}


def ero(m, r):
    return np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * r + 1))) > 127


def clean(im):
    a = np.array(im)
    m = a[..., 3] > 128
    comps = components(m)
    big = max(c.sum() for c in comps)
    keep = np.zeros_like(m)
    for c in comps:
        if c.sum() > 0.05 * big:
            keep |= c
    keep = dil(ero(keep, 1), 1) & keep | (ero(keep, 3))        # ouverture r=1 : retire les pointillés du liseré
    comps = components(keep)
    big = max(c.sum() for c in comps)
    k2 = np.zeros_like(keep)
    for c in comps:
        if c.sum() > 0.05 * big:
            k2 |= c
    alpha = np.where(k2, a[..., 3], 0)
    soft = np.array(Image.fromarray(k2.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(0.6)))
    a[..., 3] = np.minimum(np.maximum(alpha, 0), np.where(k2, np.maximum(soft, 0), 0)).astype(np.uint8)
    out = Image.fromarray(a, "RGBA")
    return out.crop(bbox(k2))


for sk, src in SRC.items():
    os.makedirs(f"{OUT}/{sk}", exist_ok=True)
    for c in "wb":
        for k in "kqbnrp":
            clean(Image.open(f"{S}/{src[c]}/{c}{k}.png").convert("RGBA")).save(f"{OUT}/{sk}/{c}{k}.png")
print("ok")
