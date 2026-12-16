"""Tournois : décors et trophées dessinés avec ChatGPT (android/art/cup) -> img/cup/<univers>.webp et t_<univers>.webp.
  python android/tools/cup_art.py"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC, OUT = os.path.join(A, "art", "cup"), os.path.join(A, "assets", "mobile", "img", "cup")
IDS = ["cyber", "asie", "colisee", "polaire", "soie", "deco"]
os.makedirs(OUT, exist_ok=True)
for k in IDS:
    im = Image.open(os.path.join(SRC, k + ".png")).convert("RGB"); p = os.path.join(OUT, k + ".webp"); im.save(p, "WEBP", quality=84, method=6); print(k, im.size, os.path.getsize(p) // 1024, "Ko")
sh = Image.open(os.path.join(SRC, "trophees.png")).convert("RGBA"); arr = np.asarray(sh); W, H = sh.size; print("planche", sh.size, "alpha min", arr[..., 3].min())
lab, n = ndimage.label(ndimage.binary_dilation(arr[..., 3] > 40, iterations=2)); cm = ndimage.center_of_mass(np.ones_like(lab), lab, range(1, n + 1))
for i, k in enumerate(IDS):
    mine = [j + 1 for j, (y, x) in enumerate(cm) if int(x * 3 / W) == i % 3 and int(y * 2 / H) == i // 3]
    o = arr.copy(); o[~np.isin(lab, mine)] = 0; ys, xs = np.where(o[..., 3] > 24); im = Image.fromarray(o[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    p = os.path.join(OUT, "t_" + k + ".webp"); im.save(p, "WEBP", quality=92, method=6); print("t_" + k, im.size, os.path.getsize(p) // 1024, "Ko")
