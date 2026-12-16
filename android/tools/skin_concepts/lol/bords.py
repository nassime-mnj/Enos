import sys
import numpy as np
from PIL import Image
src, out, prev = sys.argv[1:4]
a = np.array(Image.open(src).convert("RGB")); C = a.shape[0] // 8
cell = lambda r, c: a[r*C:(r+1)*C, c*C:(c+1)*C].copy()
def put(r, c, v): a[r*C:(r+1)*C, c*C:(c+1)*C] = v
# colonnes du bord (lignes 1-6) : miroir vertical de la colonne voisine (même couleur de case, terrain symétrique)
for r in range(1, 7):
    put(r, 0, cell(7 - r, 1)[::-1]); put(r, 7, cell(7 - r, 6)[::-1])
# rangées du bord : miroir horizontal de la rangée voisine (coins compris)
row1, row6 = a[C:2*C].copy(), a[6*C:7*C].copy()
a[0:C] = row1[:, ::-1]; a[7*C:8*C] = row6[:, ::-1]
a = a[:, ::-1]                                   # a1 foncée (herbe), a8 claire (pierre)
im = Image.fromarray(np.ascontiguousarray(a)); im.save(out); im.resize((512, 512), Image.LANCZOS).save(prev)
