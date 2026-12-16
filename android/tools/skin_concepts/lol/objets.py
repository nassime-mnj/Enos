import sys, os
import numpy as np
from PIL import Image
P, OUT, T = sys.argv[1:4]
sys.path.insert(0, T)
from sombre2 import flood_border, components, bbox
im0 = Image.open(P).convert("RGB")
BOX = {"etoile": (575, 775, 765, 960), "cristal": (900, 760, 1130, 960), "banniere": (1110, 760, 1250, 960)}
for name, box in BOX.items():
    s = np.array(im0.crop(box)).astype(float); lum = s.mean(-1); chroma = s.max(-1) - s.min(-1)
    bgish = ((lum < 46) & (chroma < 16)) | ((lum < 62) & (chroma < 60) & (s[..., 2] > s[..., 0] + 6))
    keep = np.zeros(lum.shape, bool)
    body = ~flood_border(bgish, seed=(lum < 40) & (chroma < 12))
    for cc in components(body):
        if cc.sum() > 400: keep |= cc
    a = keep.astype(float)
    edge = keep & ~(np.roll(keep, 1, 0) & np.roll(keep, -1, 0) & np.roll(keep, 1, 1) & np.roll(keep, -1, 1))
    a = np.where(edge, np.clip((lum - 34) / 30, 0.2, 1), a)
    out = Image.fromarray(np.dstack([s, a * 255]).astype(np.uint8), "RGBA")
    bb = bbox(keep); out = out.crop((bb[0] - 1, bb[1] - 1, bb[2] + 2, bb[3] + 2))
    out.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=90, method=6); out.save(os.path.join(OUT, name + "_prev.png"))
    print(name, out.size)
