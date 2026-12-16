import sys
import numpy as np
from PIL import Image
src, out, prev = sys.argv[1:4]
a = np.array(Image.open(src).convert("RGB"))
H = a.shape[0]
def top(a, w, x0=0, x1=None):
    x1 = x1 or a.shape[1]
    for y in range(w):
        a[y, x0:x1] = a[2 * w - 1 - y, x0:x1]
def rot(a, k): return np.ascontiguousarray(np.rot90(a, k))
# bandes extérieures (ombre du cadre), puis pointe de l'écusson en haut et embout en bas
for k in range(4):
    a = rot(a, 1); top(a, 14)
top(a, 30, 470, 556)
a = rot(a, 2); top(a, 20); top(a, 22, 470, 556); a = rot(a, 2)
im = Image.fromarray(a)
im.save(out)
im.resize((512, 512), Image.LANCZOS).save(prev)
