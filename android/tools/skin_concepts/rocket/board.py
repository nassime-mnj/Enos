import sys
from PIL import Image
src, out, prev = sys.argv[1:4]
im = Image.open(src).convert("RGB")
X = [int(v) for v in sys.argv[5].split(",")]
Y = [int(v) for v in sys.argv[4].split(",")]
C = 128
b = Image.new("RGB", (8 * C, 8 * C))
for r in range(8):
    for c in range(8):
        b.paste(im.crop((X[c], Y[r], X[c + 1], Y[r + 1])).resize((C, C), Image.LANCZOS), (c * C, r * C))
b.save(out)
b.resize((512, 512), Image.LANCZOS).save(prev)
