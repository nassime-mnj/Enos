import sys, os
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from skin_kit import normalize
S, out = sys.argv[1:3]
SKINS = sys.argv[3].split(",")
POS = ["rnbqkb1r", "pppp1ppp", "5n2", "4p3", "2B1P3", "5N2", "PPPP1PPP", "RNBQK2R"]
sq = 110
tiles = []
for sk in SKINS:
    b = Image.open(f"{S}/board_{sk}/plateau.png").convert("RGBA").resize((8 * sq, 8 * sq), Image.LANCZOS)
    P = {c + k: normalize(Image.open(f"{S}/final/{sk}/{c}{k}.png").convert("RGBA"), k, sq) for c in "wb" for k in "kqbnrp"}
    for r, line in enumerate(POS):
        c = 0
        for ch in line:
            if ch.isdigit():
                c += int(ch); continue
            b.alpha_composite(P[("w" if ch.isupper() else "b") + ch.lower()], (c * sq, r * sq)); c += 1
    tiles.append(b)
n = len(tiles); cols = 2 if n > 1 else 1; rows = (n + 1) // 2
im = Image.new("RGBA", (cols * 8 * sq + (cols - 1) * 20, rows * 8 * sq + (rows - 1) * 20), (20, 20, 24, 255))
for i, t in enumerate(tiles):
    im.paste(t, ((i % 2) * (8 * sq + 20), (i // 2) * (8 * sq + 20)))
im.convert("RGB").save(out)
