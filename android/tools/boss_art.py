#!/usr/bin/env python3
"""Images du BOSS E.N.O.S. (pat dans une partie des Défis) : tirées des dessins de l'edit (android/art/edit_duo/assets),
détourées (alpha), recadrées et réduites pour le téléphone → android/assets/mobile/img/boss/.

  python3 android/tools/boss_art.py      (affiche les repères à recopier dans js/enos_boss.js : œil du corps)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "android", "art", "edit_duo", "assets")
OUT = os.path.join(ROOT, "android", "assets", "mobile", "img", "boss")


def trim(im, pad=6):
    a = np.array(im)[..., 3]
    ys, xs = np.nonzero(a > 12)
    return im.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + pad + 1), min(im.height, ys.max() + pad + 1)))


def save(im, name, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name), "WEBP", quality=86, method=6)
    return im


def main():
    os.makedirs(OUT, exist_ok=True)
    a02 = Image.open(os.path.join(SRC, "A02_costume_tv_ENOS.webp")).convert("RGBA")
    box = (230, 20, 820, 900)                                   # tête-télé + buste (jusqu'à la taille)
    body = a02.crop(box)
    # bas du buste fondu dans le noir (le boss sort de l'ombre)
    al = np.array(body)[..., 3].astype(np.float32)
    h = al.shape[0]
    fade = np.clip((h - np.arange(h)) / (h * 0.28), 0, 1)[:, None]
    arr = np.array(body)
    arr[..., 3] = (al * fade).astype(np.uint8)
    body = Image.fromarray(arr)
    b = save(body, "corps.webp", 720)
    # œil rouge : centre mesuré sur le dessin (pixels rouges), ramené au recadrage puis à la réduction
    rgb = np.array(a02).astype(int)
    m = (rgb[..., 0] - np.maximum(rgb[..., 1], rgb[..., 2]) > 80) & (rgb[..., 3] > 200)
    ys, xs = np.nonzero(m)
    k = b.width / (box[2] - box[0])
    print(f"corps {b.width}x{b.height}  œil = ({(xs.mean() - box[0]) * k / b.width:.4f}, {(ys.mean() - box[1]) * k / b.height:.4f})  rayon ≈ {(xs.max() - xs.min()) / 2 * k / b.width:.4f} (fractions)")
    hands = Image.open(os.path.join(SRC, "A09_mains_robot.webp")).convert("RGBA")
    for name, x0, x1 in (("main_g.webp", 0, 800), ("main_d.webp", 800, 1600)):
        im = save(trim(hands.crop((x0, 0, x1, hands.height))), name, 640)
        print(name, im.size)
    print("couronne", save(trim(Image.open(os.path.join(SRC, "A16_cables_couronne.webp")).convert("RGBA")), "couronne.webp", 900).size)
    print("murs", save(Image.open(os.path.join(SRC, "A04_mur_de_teles_ENOS.webp")).convert("RGBA"), "murs.webp", 1000).size)


if __name__ == "__main__":
    main()
