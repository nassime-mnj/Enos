"""Illustrations des outils (PC) : static/apps/<clé>.webp, utilisées par static/toolart.js (en-tête illustré + animation d'ouverture).
Les originaux sont générés en rouge E.N.O.S. (#ef1748) dans un même style ; ce script les recolore dans la couleur de l'outil
(rotation de teinte : les noirs et gris restent neutres) puis les enregistre en WebP 1600 px.
  python android/tools/tool_art.py <image.png> <clé> [#couleur]"""
import colorsys, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
CRIMSON_HUE = colorsys.rgb_to_hsv(0xef / 255, 0x17 / 255, 0x48 / 255)[0]


def recolor(im, hexc):
    if not hexc:
        return im
    r, g, b = (int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5))
    th, ts, tv = colorsys.rgb_to_hsv(r, g, b)
    hsv = np.asarray(im.convert("HSV")).astype(np.float32)
    hsv[..., 0] = (hsv[..., 0] + (th - CRIMSON_HUE) * 255) % 255
    if ts < 0.8:                                    # couleurs plus douces (or, citron) : on baisse un peu la saturation
        hsv[..., 1] *= max(ts, 0.55) / 0.9
    out = Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")
    return out


def main():
    src, key = sys.argv[1], sys.argv[2]
    col = sys.argv[3] if len(sys.argv) > 3 else ""
    im = Image.open(src).convert("RGB")
    im = recolor(im, col)
    w = 1600
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    out = os.path.join(ROOT, "static", "apps", key + ".webp")
    im.save(out, "WEBP", quality=84, method=6)
    print(out, os.path.getsize(out) // 1024, "Ko")


if __name__ == "__main__":
    main()
