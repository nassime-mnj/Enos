"""Remplace la croix des rois par une pointe en losange (même trait sombre, couleurs de la pièce)."""
import sys
import numpy as np
from PIL import Image, ImageDraw
S = sys.argv[1]
CFG = {"w": {"cut": 39, "cx": 88}, "b": {"cut": 35, "cx": 90}}     # rangée où le pied de la croix rejoint la pointe centrale
for c, cf in CFG.items():
    im = Image.open(f"{S}/{c}k.png").convert("RGBA")
    a = np.array(im)
    y1, cx = cf["cut"], cf["cx"]
    reg = a[:y1, cx - 26:cx + 26]
    op = reg[..., 3] > 200
    rgb = reg[..., :3][op].astype(float)
    lum = rgb.mean(1)
    fill = np.median(rgb[lum > np.percentile(lum, 55)], 0)
    hi = np.percentile(rgb[lum > np.percentile(lum, 85)], 60, axis=0)
    dark = np.median(rgb[lum < np.percentile(lum, 12)], 0)
    sh = fill * 0.72
    a[:y1, cx - 26:cx + 26] = 0                                          # la croix disparaît
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    top, mid, bot, hw = 4, 22, y1 + 6, 15                                 # losange : pointe en haut, large au milieu, posé sur la couronne
    T = lambda v: tuple(int(x) for x in v) + (255,)
    d.polygon([(cx, top), (cx + hw, mid), (cx, bot), (cx - hw, mid)], fill=T(dark))
    o = 3
    d.polygon([(cx, top + o + 1), (cx + hw - o, mid), (cx, bot - o - 1), (cx - hw + o, mid)], fill=T(fill))
    d.polygon([(cx, top + o + 1), (cx, bot - o - 1), (cx + hw - o, mid)], fill=T(sh))          # facette droite dans l'ombre
    d.polygon([(cx - 1, top + o + 4), (cx - 1, mid - 1), (cx - hw + o + 4, mid - 1)], fill=T(hi))  # reflet
    im.save(f"{S}/{c}k.png")
    big = im.resize((im.width * 3, im.height * 3), Image.NEAREST)
    bg = Image.new("RGBA", big.size, (230, 222, 205, 255)); bg.alpha_composite(big); bg.save(f"{S}/zk_{c}_new.png")
    print(c, "fond", fill.round(), "reflet", hi.round(), "trait", dark.round())
