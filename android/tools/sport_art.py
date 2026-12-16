"""Illustrations des exercices de la fenêtre Sport (PC, static/sport.js) : static/apps/sp_<id>.webp.
Les illustrations sont générées par ChatGPT en planche (grille de cases égales, rouge E.N.O.S.) ; ce script découpe la planche,
passe chaque case en 4:3 sans la rogner, la recolore dans la couleur du module (comme tool_art.py) et l'enregistre en WebP 720 px.
  python android/tools/sport_art.py <planche.png> <colonnes> <lignes> <id1,id2,…> [#couleur] [--inset 0.02]
Un « - » dans la liste des identifiants saute la case."""
import os, sys
from PIL import Image, ImageEnhance, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tool_art import recolor, ROOT  # noqa: E402


def to43(cell):
    """Case carrée -> 4:3 SANS rien couper (le personnage reste entier) : les côtés sont prolongés par un fond flou assombri,
    la case est posée au centre avec un fondu sur ses bords gauche et droit."""
    W, H = 720, 540
    cell = cell.resize((round(cell.width * H / cell.height), H), Image.LANCZOS)
    if cell.width >= W:
        x = (cell.width - W) // 2
        return cell.crop((x, 0, x + W, H))
    bg = cell.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(40))
    bg = ImageEnhance.Brightness(bg).enhance(0.55)
    f = max(8, cell.width // 7)
    mask = Image.new("L", cell.size, 255)
    px = mask.load()
    for x in range(f):
        a = round(255 * x / f)
        for y in range(H):
            px[x, y] = a; px[cell.width - 1 - x, y] = a
    bg.paste(cell, ((W - cell.width) // 2, 0), mask)
    return bg


def main():
    args = [a for a in sys.argv[1:]]
    inset = 0.02
    if "--inset" in args:
        k = args.index("--inset"); inset = float(args[k + 1]); del args[k:k + 2]
    src, cols, rows, ids = args[0], int(args[1]), int(args[2]), args[3].split(",")
    col = args[4] if len(args) > 4 else ""
    im = recolor(Image.open(src).convert("RGB"), col)
    cw, ch = im.width / cols, im.height / rows
    for n, key in enumerate(ids):
        if key == "-" or n >= cols * rows:
            continue
        x, y = (n % cols) * cw, (n // cols) * ch
        dx, dy = cw * inset, ch * inset
        cell = im.crop((round(x + dx), round(y + dy), round(x + cw - dx), round(y + ch - dy)))
        cell = to43(cell)
        out = os.path.join(ROOT, "static", "apps", "sp_%s.webp" % key)
        cell.save(out, "WEBP", quality=84, method=6)
        print(out, os.path.getsize(out) // 1024, "Ko")


if __name__ == "__main__":
    main()
