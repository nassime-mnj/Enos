"""Plateau à partir de 1 ou 2 cases dessinées par couleur : 8 orientations par case (rotation / miroir, dessin intact),
jamais la même (case, orientation) que ses voisines, coins des coordonnées dégagés sur le bord. Taille native (aucun agrandissement)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageEnhance
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from skin_kit import ORIENTS, lab, is_dark, _hex

src, out = sys.argv[1:3]
kd = float(os.environ.get("KD", 1.0)); kl = float(os.environ.get("KL", 1.0))
cs = os.path.join(src, "cases")
L = [Image.open(os.path.join(cs, f)).convert("RGB") for f in sorted(os.listdir(cs)) if f.startswith("claire")]
D = [Image.open(os.path.join(cs, f)).convert("RGB") for f in sorted(os.listdir(cs)) if f.startswith("foncee")]
T = min(min(t.size) for t in L + D)
T = min(T, 192)
L = [t.resize((T, T), Image.LANCZOS) for t in L]
D = [t.resize((T, T), Image.LANCZOS) for t in D]
if kd != 1: D = [ImageEnhance.Brightness(t).enhance(kd) for t in D]
if kl != 1: L = [ImageEnhance.Brightness(t).enhance(kl) for t in L]
var = lambda jeu: [(i, o, t if o is None else t.transpose(o)) for i, t in enumerate(jeu) for o in ORIENTS]
VL, VD = var(L), var(D)
C = round(88 * T / 256)


def calme(t, hg, bd):
    Lt = lab(np.array(t))[..., 0]
    return (Lt[:C, :C].std() if hg else 0) + (Lt[-C:, -C:].std() if bd else 0)


rng = np.random.default_rng(7)
board = Image.new("RGB", (8 * T, 8 * T))
pose = {}
for row in range(8):
    for col in range(8):
        jeu = VD if is_dark(col, row) else VL
        voisins = {pose.get((col + dc, row + dr)) for dc, dr in ((-1, -1), (1, -1), (-2, 0), (0, -2))}
        cands = [v for v in range(len(jeu)) if (jeu[v][0], jeu[v][1]) not in voisins] or list(range(len(jeu)))
        hg, bd = col in (0, 7), row in (0, 7)
        if hg or bd:
            sc = sorted(cands, key=lambda v: calme(jeu[v][2], hg, bd))
            v = sc[0]
        else:
            v = cands[rng.integers(len(cands))]
        pose[(col, row)] = (jeu[v][0], jeu[v][1])
        board.paste(jeu[v][2], (col * T, row * T))
os.makedirs(out, exist_ok=True)
board.save(os.path.join(out, "plateau.png"))
a = np.array(board).astype(float)
lm = np.mean([a[r*T:(r+1)*T, c*T:(c+1)*T].reshape(-1, 3).mean(0) for r in range(8) for c in range(8) if not is_dark(c, r)], 0)
dm = np.mean([a[r*T:(r+1)*T, c*T:(c+1)*T].reshape(-1, 3).mean(0) for r in range(8) for c in range(8) if is_dark(c, r)], 0)
print(json.dumps({"case": T, "plateau": 8 * T, "claire": _hex(lm), "foncee": _hex(dm)}))
