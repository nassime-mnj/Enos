"""Monnaie (Enyx) et emblèmes de rang : découpe des dessins plats de ChatGPT (android/art/eco) -> img/eco/enyx.webp, img/rank/<rang>.webp.
  python android/tools/eco_art.py"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC, OUT = os.path.join(A, "art", "eco"), os.path.join(A, "assets", "mobile", "img")
IDS = ["humain", "calculette", "programme", "algorithme", "moteur", "supercalculateur", "singularite", "enos"]


def fit(im, n, m):
    """détoure, centre dans un carré n × n avec une marge m"""
    a = np.asarray(im)[..., 3] > 24
    ys, xs = np.where(a); im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); k = (n - 2 * m) / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS); o = Image.new("RGBA", (n, n)); o.paste(im, ((n - im.width) // 2, (n - im.height) // 2)); return o


def save(im, rel):
    p = os.path.join(OUT, rel); im.save(p, "WEBP", quality=92, method=6); print(rel, im.size, os.path.getsize(p) // 1024, "Ko")


save(fit(Image.open(os.path.join(SRC, "enyx.png")).convert("RGBA"), 256, 2), "eco/enyx.webp")
sh = Image.open(os.path.join(SRC, "rangs.png")).convert("RGBA"); arr = np.asarray(sh)
lab, n = ndimage.label(ndimage.binary_dilation(arr[..., 3] > 40, iterations=3)); W, H = sh.size
cm = ndimage.center_of_mass(np.ones_like(lab), lab, range(1, n + 1))
for i, k in enumerate(IDS):
    if k == "singularite":
        save(fit(Image.open(os.path.join(SRC, "rang_7.png")).convert("RGBA"), 384, 4), "rank/singularite.webp"); continue
    mine = [j + 1 for j, (y, x) in enumerate(cm) if int(x * 4 / W) == i % 4 and int(y * 2 / H) == i // 4]      # éléments dont le centre est dans la case
    o = arr.copy(); o[~np.isin(lab, mine)] = 0
    save(fit(Image.fromarray(o), 384, 4), "rank/" + k + ".webp")
