import sys, os
sys.path.insert(0, sys.argv[3])
from PIL import Image
from skin_kit import normalize, bbox
src, out, _, web = sys.argv[1:5]
for c in "wb":
    for k in "kqbnrp":
        im = Image.open(os.path.join(src, c + k + ".png")).convert("RGBA")
        im = im.crop(bbox(im, 8) or (0, 0) + im.size)
        n = normalize(im, k, 512)
        n.save(os.path.join(out, c + k + ".png"))
        n.resize((256, 256), Image.LANCZOS).save(os.path.join(web, c + k + ".webp"), "WEBP", quality=92, method=6)
        print(c + k, im.size)
