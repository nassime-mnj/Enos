#!/usr/bin/env python3
"""Edit noir et blanc « E.N.O.S. × ETO » calé sur une musique (style des edits de fin de short).

Rend une vidéo verticale (ou horizontale) : cadre presque carré au centre sur un fond flou,
images de ChatGPT (android/art/edit_duo/assets) en noir et blanc où seul le rouge d'E.N.O.S.
survit, échiquier EN COULEUR (bois, surbrillance jaune, pièces « classiques ») zoomé sur la
fin de partie, coups brillants « !! », lettres E N O S de la voix « monstre », impact frame
sur le drop, mat, couronne.

  python3 android/tools/edit_duo/render_edit.py --music MUSIQUE.mp3 --out edit.mp4 \
      [--start 7.44] [--format v|h] [--game 22] [--opp ETO] [--fps 30] [--preview T,T,...]

La musique n'est PAS dans le dépôt (usage personnel du propriétaire) ; la grille de temps
(BEAT0, BEAT, sections) correspond à « Cosmico x Atomico » : pour une autre musique, refaire
la grille `TL` plus bas. Temps = secondes de la musique d'origine.
"""
import argparse, math, os, subprocess, sys, json, random
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageOps
import chess

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
MOB = os.path.join(ROOT, "android", "assets", "mobile")
ART = os.path.join(ROOT, "android", "art", "edit_duo")
FONT = os.path.join(ART, "fonts", "Anton-Regular.ttf")
FONT2 = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"

ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

# ---------------------------------------------------------------- grille musicale
BEAT0, BEAT = 9.209, 0.68767          # mesuré : dérive < 10 ms sur tout le morceau
E8 = BEAT / 2
def b(k):
    return BEAT0 + k * BEAT

# ---------------------------------------------------------------- partie
def load_game(idx):
    src = open(os.path.join(MOB, "js", "cup_stars.js"), encoding="utf8").read()
    i = src.index("{ g: ") + 5
    j = src.index("] }", i) + 1
    g = json.loads(src[i:j])[idx]
    raw = g["raw"]
    bd = chess.Board()
    plies, chances = [], []
    for p in range(2, len(raw), 3):
        f, t, c = ALPHA.index(raw[p]), ALPHA.index(raw[p + 1]), ALPHA.index(raw[p + 2])
        mv = chess.Move(f, t)
        if bd.piece_type_at(f) == chess.PAWN and chess.square_rank(t) in (0, 7):
            mv = chess.Move(f, t, chess.QUEEN)
        assert mv in bd.legal_moves, (p, mv)
        plies.append(mv)
        chances.append(c / 63)
        bd.push(mv)
    return g, plies, chances


# ---------------------------------------------------------------- utilitaires image
def ease_out(u):
    u = min(1, max(0, u))
    return 1 - (1 - u) ** 3

def ease_io(u):
    u = min(1, max(0, u))
    return u * u * (3 - 2 * u)

def cover(im, w, h, zoom=1.0, cx=0.5, cy=0.5, rot=0.0):
    """Recadre `im` pour couvrir w×h, zoom autour de (cx, cy) relatifs."""
    iw, ih = im.size
    s = max(w / iw, h / ih) * zoom
    vw, vh = w / s, h / s
    x0 = min(max(cx * iw - vw / 2, 0), max(iw - vw, 0)) if zoom >= 1 else cx * iw - vw / 2
    y0 = min(max(cy * ih - vh / 2, 0), max(ih - vh, 0)) if zoom >= 1 else cy * ih - vh / 2
    out = im.transform((w, h), Image.AFFINE, (1 / s, 0, x0, 0, 1 / s, y0), resample=Image.BILINEAR)
    if rot:
        out = out.rotate(rot, resample=Image.BILINEAR)
    return out

def outline(im, px=12, col=(255, 255, 255, 255)):
    """Contour blanc « autocollant » autour d'une image détourée."""
    a = im.getchannel("A")
    big = a.filter(ImageFilter.MaxFilter(3))
    for _ in range(px // 2):
        big = big.filter(ImageFilter.MaxFilter(3))
    big = big.filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: 255 if v > 90 else int(v * 2.8))
    st = Image.new("RGBA", im.size, col)
    st.putalpha(big)
    st.alpha_composite(im)
    return st

def pad(im, p):
    out = Image.new("RGBA", (im.width + 2 * p, im.height + 2 * p), (0, 0, 0, 0))
    out.paste(im, (p, p))
    return out

def grade_bw(rgb, keep_red=True, contrast=1.25, lift=0.0):
    a = np.asarray(rgb, dtype=np.float32) / 255.0
    r, g, bl = a[..., 0], a[..., 1], a[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * bl
    y = np.clip((y - 0.5) * contrast + 0.5 + lift, 0, 1)
    y = y * y * (3 - 2 * y) * 0.55 + y * 0.45          # courbe en S douce
    out = np.repeat(y[..., None], 3, axis=2)
    if keep_red:
        m = np.clip((r - np.maximum(g, bl) - 0.18) / 0.25, 0, 1)[..., None]
        red = np.stack([np.clip(r * 1.25, 0, 1), g * 0.35, bl * 0.35], axis=2)
        out = out * (1 - m) + red * m
    return Image.fromarray((out * 255).astype(np.uint8))


# ---------------------------------------------------------------- échiquier
LIGHT, DARK = (240, 217, 181), (181, 136, 99)
HL_L, HL_D = (247, 236, 116), (218, 195, 75)
BRI_L, BRI_D = (55, 200, 190), (27, 172, 166)
MATE_L, MATE_D = (236, 90, 80), (214, 60, 52)

class Board:
    S = 220   # pixels par case dans l'image complète

    def __init__(self, plies, flip=True):
        self.plies = plies
        self.flip = flip
        self.pos = [chess.Board()]
        for m in plies:
            nb = self.pos[-1].copy()
            nb.push(m)
            self.pos.append(nb)
        S = self.S
        self.pc = {}
        for c in "wb":
            for k in "kqrbnp":
                im = Image.open(os.path.join(MOB, "img", "chess", c + k + ".png")).convert("RGBA")
                im = im.resize((int(S * 0.97),) * 2, Image.LANCZOS)
                im = im.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
                self.pc[c + k] = im
        self.fnt = ImageFont.truetype(FONT2, int(S * 0.15))
        self.badge_f = ImageFont.truetype(FONT2, int(S * 0.2))
        self.cache = {}

    def xy(self, sq):
        f, r = chess.square_file(sq), chess.square_rank(sq)
        if self.flip:
            return (7 - f) * self.S, r * self.S
        return f * self.S, (7 - r) * self.S

    def center(self, sq):
        x, y = self.xy(sq)
        return (x + self.S / 2) / self.S, (y + self.S / 2) / self.S

    def base(self, n, mark=None):
        """Plateau vide après n demi-coups, surbrillance du dernier coup."""
        key = (n, mark)
        if key in self.cache:
            return self.cache[key]
        S = self.S
        im = Image.new("RGB", (8 * S, 8 * S))
        d = ImageDraw.Draw(im)
        last = self.plies[n - 1] if n > 0 else None
        for sq in range(64):
            x, y = self.xy(sq)
            light = (chess.square_file(sq) + chess.square_rank(sq)) % 2 == 1
            col = LIGHT if light else DARK
            if last and sq in (last.from_square, last.to_square):
                col = HL_L if light else HL_D
                if mark == "bri" and sq == last.to_square:
                    col = BRI_L if light else BRI_D
            if mark == "mate":
                k = self.pos[n].king(self.pos[n].turn)
                if sq == k:
                    col = MATE_L if light else MATE_D
            d.rectangle([x, y, x + S - 1, y + S - 1], fill=col)
        # coordonnées discrètes comme sur un vrai site
        for i in range(8):
            sq = chess.square(i, 0 if self.flip else 0)
            f = chess.square_file(sq)
            x, y = self.xy(chess.square(f, 7 if self.flip else 0))
            light = (f + (7 if self.flip else 0)) % 2 == 1
            d.text((x + S - S * 0.15, y + S - S * 0.2), "abcdefgh"[f], font=self.fnt, fill=DARK if light else LIGHT)
            rk = i
            x, y = self.xy(chess.square(0 if not self.flip else 7, rk))
            light = ((7 if self.flip else 0) + rk) % 2 == 1
            d.text((x + S * 0.05, y + S * 0.02), str(rk + 1), font=self.fnt, fill=DARK if light else LIGHT)
        self.cache[key] = im
        return im

    def render(self, n, u=1.0, mark=None):
        """Position après n demi-coups ; u = avancée de la glissade du dernier coup (0 → 1)."""
        im = self.base(n, mark).copy()
        pos = self.pos[n]
        last = self.plies[n - 1] if n > 0 else None
        mover = None
        for sq, p in pos.piece_map().items():
            if last and sq == last.to_square and u < 1:
                mover = p
                continue
            x, y = self.xy(sq)
            key = ("w" if p.color else "b") + p.symbol().lower()
            o = int(self.S * 0.015)
            im.paste(self.pc[key], (x + o, y + o), self.pc[key])
        if mover is not None:
            prev = self.pos[n - 1]
            cap = prev.piece_at(last.to_square)
            if cap is not None:
                x, y = self.xy(last.to_square)
                key = ("w" if cap.color else "b") + cap.symbol().lower()
                im.paste(self.pc[key], (x, y), self.pc[key])
            pm = prev.piece_at(last.from_square)
            x0, y0 = self.xy(last.from_square)
            x1, y1 = self.xy(last.to_square)
            e = ease_out(u)
            x, y = int(x0 + (x1 - x0) * e), int(y0 + (y1 - y0) * e)
            key = ("w" if pm.color else "b") + pm.symbol().lower()
            im.paste(self.pc[key], (x, y), self.pc[key])
        if mark in ("bri", "mate") and last and u >= 1:
            self.badge(im, last.to_square, "!!" if mark == "bri" else "#", BRI_D if mark == "bri" else MATE_D)
        return im

    def badge(self, im, sq, txt, col):
        S = self.S
        x, y = self.xy(sq)
        r = int(S * 0.2)
        cx, cy = x + S - r * 0.6, y + r * 0.6
        d = ImageDraw.Draw(im)
        d.ellipse([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], fill=(255, 255, 255))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.text((cx, cy + 1), txt, font=self.badge_f, fill=(255, 255, 255), anchor="mm")

    def view(self, im, w, h, cx, cy, vw):
        """Cadre (w×h) sur le plateau : centre (cx, cy) en cases, largeur visible vw cases."""
        S = self.S
        s = w / (vw * S)
        vh = h / s
        x0 = cx * S - vw * S / 2
        y0 = cy * S - vh / 2
        if vw <= 8:
            x0 = min(max(x0, 0), 8 * S - vw * S)
        else:
            x0 = 4 * S - vw * S / 2
        if vh <= 8 * S:
            y0 = min(max(y0, 0), 8 * S - vh)
        else:
            y0 = 4 * S - vh / 2
        bg = Image.new("RGB", im.size, (14, 14, 14))
        return im.transform((w, h), Image.AFFINE, (1 / s, 0, x0, 0, 1 / s, y0),
                            resample=Image.BICUBIC, fillcolor=(10, 10, 10))


# ---------------------------------------------------------------- montage
FULL = ["A05", "A06", "A07", "A10", "A11", "A17"]          # images plein cadre
STICK = ["A01", "A02", "A03", "A04", "A08", "A09", "A13", "A14", "A15", "A16"]   # détourées

# Structure de « Cosmico x Atomico » en temps (k = n° de temps depuis BEAT0) :
#   plein = une image par temps ; air = sans basses (plans longs) ;
#   cassure = passe-bas, lettres E N O S puis drop ; montee = lettres sur chaque temps puis drop.
# E N O S (lettres + voix) une seule fois, à la première cassure ; ENOS entier = impact frame + coup de feu.
SECTIONS = [(2, 20, "plein"), (20, 24, "cassure"), (24, 36, "plein"), (36, 44, "air"), (44, 76, "plein"),
            (76, 80, "air"), (80, 84, "montee"), (84, 116, "plein"), (116, 132, "demi"), (132, 136, "air"),
            (136, 148, "plein"), (148, 152, "air"), (152, 160, "plein"), (160, 165.5, "fin")]
DROPS = {24}                     # ENOS assemblé + impact frame + coup de feu
ACCENTS = {44, 84, 136, 152}     # retours des basses : impact simple


def timeline(br, end):
    """Plans (temps de la musique). Un seul coup brillant au début, puis l'edit en boucle."""
    L = []
    rng = random.Random(11)
    deck = {"f": [], "s": []}
    last = []

    def draw(kind=None):
        kind = kind or ("s" if rng.random() < 0.55 else "f")
        for _ in range(40):
            if not deck[kind]:
                deck[kind] = (FULL if kind == "f" else STICK)[:]
                rng.shuffle(deck[kind])
            a = deck[kind].pop()
            if a not in last[-4:]:
                break
        last.append(a)
        return a

    def img(t0, t1, a=None, **kw):
        a = a or draw()
        if a in STICK and "bg" not in kw:
            kw["bg"] = rng.choice(["A10", "A11", "A17", "A05"])
        if "move" not in kw:
            kw["move"] = rng.choice(["drop", "drop", "head", "float"]) if a in STICK else rng.choice(["push", "pan", "rush", "push"])
        L.append(dict(t0=t0, t1=t1, kind="img", a=a, **kw))

    img(7.44, 8.33, "A05", move="push", sub="[that was horrible]")
    p = br + 1                                          # position après le coup brillant
    L.append(dict(t0=8.33, t1=b(2), kind="board", plies=[(b(0), p)], n0=p - 1, mark="bri", vw=3.6, vw1=4.8,
                  hit=True, text="BRILLIANT MOVE"))
    for k0, k1, kind in SECTIONS:
        k = k0
        if kind == "plein":
            while k < k1:
                bar = (k - k0) % 8
                hit = k in DROPS or k in ACCENTS
                if hit and k in DROPS:
                    img(b(k), b(k + 1), "A04", bg="A17", move="drop", enos=True, impact=True)
                elif bar == 6 and k + 2 <= k1:             # deux temps hachés à la croche
                    for j in range(4):
                        img(b(k + j / 2), b(k + (j + 1) / 2), move="cut")
                    k += 2
                    continue
                else:
                    img(b(k), b(k + 1), impact=k in ACCENTS, hit=bar == 0 and k != k0)
                k += 1
        elif kind in ("air", "demi"):
            step = 2
            while k < k1:
                img(b(k), b(min(k1, k + step)), move="slow" if kind == "air" else None, dim=0.8 if kind == "air" else None)
                k += step
        elif kind == "cassure":
            img(b(k0), b(k1), "A06", move="slow", dim=0.55,
                letters=[(b(k0 + 0.5), "E"), (b(k0 + 1.5), "N"), (b(k0 + 2.5), "O"), (b(k0 + 3), "S")])
        elif kind == "montee":                          # la tension monte : temps, puis croches
            img(b(k0), b(k0 + 1))
            img(b(k0 + 1), b(k0 + 2))
            for j in range(4):
                img(b(k0 + 2 + j / 2), b(k0 + 2 + (j + 1) / 2), move="cut")
        elif kind == "fin":
            img(b(k0), min(end, b(k1)), "A06", move="slow")
    return L


class Edit:
    def __init__(self, a):
        self.a = a
        self.W, self.H = (1080, 1920) if a.format == "v" else (1920, 1080)
        if a.format == "v":
            self.FW, self.FH = 1000, 1100
        else:
            self.FW, self.FH = 940, 1000
        g, plies, ch = load_game(a.game)
        self.hero_white = g["w"] == "w"
        self.board = Board(plies, flip=not self.hero_white)
        self.br = a.ply if a.ply >= 0 else g["br"][-1]
        random.seed(5)
        self.tl = timeline(self.br, a.end)
        self.t_start = a.start
        self.t_end = self.tl[-1]["t1"]
        self.assets = {}
        self.font_big = ImageFont.truetype(FONT, 150 if a.format == "v" else 130)
        self.font_mid = ImageFont.truetype(FONT, 84)
        self.font_sub = ImageFont.truetype(FONT2, 38)
        rng = np.random.default_rng(3)
        self.grain = [rng.normal(0, 6, (self.H, self.W)).astype(np.float32) for _ in range(6)]
        yy, xx = np.mgrid[0:self.H, 0:self.W].astype(np.float32)
        d = np.sqrt(((xx - self.W / 2) / (self.W / 2)) ** 2 + ((yy - self.H / 2) / (self.H / 2)) ** 2)
        self.vig = np.clip(1.08 - 0.45 * d ** 2, 0.35, 1)[..., None]
        sh = Image.new("L", (self.FW + 160, self.FH + 160), 0)
        ImageDraw.Draw(sh).rounded_rectangle([80, 80, 80 + self.FW, 80 + self.FH], 18, fill=200)
        self.shadow = sh.filter(ImageFilter.GaussianBlur(28))
        self.mask = Image.new("L", (self.FW, self.FH), 0)
        ImageDraw.Draw(self.mask).rounded_rectangle([0, 0, self.FW - 1, self.FH - 1], 16, fill=255)
        q = Image.open(os.path.join(ART, "assets", "A12_lettres_E_N_O_S.webp")).convert("RGBA")
        w, h = q.size
        self.letters = {}
        for i, L in enumerate("ENOS"):
            x, y = (i % 2) * w // 2, (i // 2) * h // 2
            c = q.crop((x, y, x + w // 2, y + h // 2))
            c = c.crop(c.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())
            self.letters[L] = outline(pad(c, 24), 10)
        # événements globaux
        self.flashes, self.inverts, self.glitches, self.shakes, self.impacts = [], [], [], [], []
        for s in self.tl:
            if s["kind"] == "board" and s.get("hit"):
                t0 = s["plies"][0][0]
                self.flashes.append((t0, 0.85))
                self.shakes.append((t0, 34))
                self.glitches.append((t0, 0.12))
            elif s.get("impact") and not s.get("enos"):
                self.flashes.append((s["t0"], 0.85))
                self.shakes.append((s["t0"], 30))
                self.glitches.append((s["t0"], 0.12))
            elif s.get("hit"):
                self.flashes.append((s["t0"], 0.4))
                self.shakes.append((s["t0"], 16))
                self.glitches.append((s["t0"], 0.06))
            if s.get("impact"):
                self.shakes.append((s["t0"], 46))
                if s.get("enos"):
                    self.impacts.append(s["t0"])
                else:
                    self.inverts.append((s["t0"], 2 / a.fps))
            if s.get("move") in ("glitch", "cut"):
                self.glitches.append((s["t0"], s["t1"] - s["t0"]))
            if s.get("letters"):
                for t, _ in s["letters"]:
                    self.flashes.append((t, 0.45))
                    self.shakes.append((t, 18))
                    self.glitches.append((t, 0.07))
            if s["kind"] == "img" and not s.get("letters") and s["t0"] > 9:
                self.glitches.append((s["t0"], 0.04))

    # -------------------------------------------------------- assets
    def asset(self, key, sticker=False):
        k = (key, sticker)
        if k not in self.assets:
            fn = [f for f in os.listdir(os.path.join(ART, "assets")) if f.startswith(key)][0]
            im = Image.open(os.path.join(ART, "assets", fn))
            im = im.convert("RGBA") if im.mode == "RGBA" else im.convert("RGB")
            if sticker and im.mode == "RGBA":
                im = outline(pad(im, 30), 14)
            self.assets[k] = im
        return self.assets[k]

    # -------------------------------------------------------- plans
    def shot_img(self, s, t):
        FW, FH = self.FW, self.FH
        u = (t - s["t0"]) / max(1e-6, s["t1"] - s["t0"])
        mv = s.get("move", "push")
        src = self.asset(s["a"])
        color_keep = True
        if src.mode == "RGBA":
            bg = self.asset(s.get("bg") or "A17")
            bz = 1.05 + 0.08 * u
            canvas = cover(bg.convert("RGB"), FW, FH, bz)
            canvas = Image.fromarray((np.asarray(canvas) * 0.5).astype(np.uint8)).convert("RGBA")
            st = self.asset(s["a"], sticker=True)
            fit = min(FW * 0.92 / st.width, FH * 0.86 / st.height)
            if mv == "drop":
                sc, rot = fit * (1.35 - 0.35 * ease_out(u * 4)) * (1 + 0.05 * u), -4 + 4 * ease_out(u * 4)
            elif mv == "cut":
                sc, rot = fit * 1.08, 0
            elif mv == "head":
                sc, rot = fit * (1.0 + 1.3 * ease_io(u)), 0
            else:
                sc, rot = fit * (1.0 + 0.1 * u), 2 - 4 * u
            im = st.resize((max(1, int(st.width * sc)), max(1, int(st.height * sc))), Image.BILINEAR)
            if rot:
                im = im.rotate(rot, resample=Image.BILINEAR, expand=True)
            ox = (FW - im.width) // 2
            oy = (FH - im.height) // 2 + (int(FH * 0.06) if mv != "crown" else -int(FH * 0.08))
            if mv == "head":
                oy += int(im.height * 0.32 * ease_io(u))
            canvas.paste(im, (ox, oy), im)
            out = grade_bw(canvas.convert("RGB"), True, 1.15)
        else:
            if mv == "push":
                z, cx, cy = 1.0 + 0.18 * ease_io(u), 0.5, 0.45
            elif mv == "rush":
                z, cx, cy = 1.0 + 0.9 * u * u, 0.5, 0.5
            elif mv == "slow":
                z, cx, cy = 1.05 + 0.4 * ease_io(u), 0.5, 0.5
            elif mv == "pan":
                z, cx, cy = 1.25, 0.35 + 0.3 * u, 0.5
            elif mv in ("glitch", "cut"):
                z, cx, cy = 1.3 + 0.2 * u, 0.5, 0.5
            else:
                z, cx, cy = 1.1 + 0.1 * u, 0.5, 0.5
            out = grade_bw(cover(src, FW, FH, z, cx, cy), True, 1.2)
            if mv == "rush":
                out = zoom_blur(out, 0.06 * u + 0.01)
        if s.get("dim"):
            out = Image.fromarray((np.asarray(out) * s["dim"]).astype(np.uint8))
        out = out.convert("RGBA")
        if s.get("letters"):
            cur = [L for tt, L in s["letters"] if t >= tt]
            if cur:
                tt = [x for x, L in s["letters"] if t >= x][-1]
                L = self.letters[cur[-1]]
                k = 1.0 + 0.6 * (1 - ease_out((t - tt) / 0.18))
                h = int(FH * 0.62 * k)
                im = L.resize((int(L.width * h / L.height), h), Image.BILINEAR)
                out.paste(im, ((FW - im.width) // 2, (FH - im.height) // 2), im)
        if s.get("enos"):
            src = [self.letters[c] for c in "ENOS"]
            ov = 0.08                                     # chevauchement relatif des lettres
            tw = sum(r.width / r.height for r in src) - ov * 3
            k = 1.0 - 0.04 * ease_out(u)                  # entier dès la première image, léger recul
            h = int(min(FH * 0.36, FW * 0.94 / tw) * k)
            x = (FW - int(tw * h)) // 2
            y = (FH - h) // 2
            for r in src:
                r = r.resize((int(r.width * h / r.height), h), Image.BILINEAR)
                out.paste(r, (x, y), r)
                x += r.width - int(ov * h)
        return out.convert("RGB")

    def shot_board(self, s, t):
        B = self.board
        FW, FH = self.FW, self.FH
        n = s.get("n0")
        uu = 1.0
        if n is None:
            n = s["plies"][0][1] - 1
        focus = []
        for tt, nn in s["plies"]:
            if t >= tt:
                n = nn
                uu = min(1, (t - tt) / 0.11)
            m = B.plies[nn - 1]
            focus += [B.center(m.from_square), B.center(m.to_square)]
        if s.get("mark") == "mate":
            focus = [B.center(B.pos[s["plies"][-1][1]].king(B.pos[s["plies"][-1][1]].turn)), B.center(B.plies[s["plies"][-1][1] - 1].to_square)]
        if not focus:
            m = B.plies[n]
            focus = [B.center(m.from_square), B.center(m.to_square)]
        cx = sum(f[0] for f in focus) / len(focus)
        cy = sum(f[1] for f in focus) / len(focus)
        u = (t - s["t0"]) / (s["t1"] - s["t0"])
        vw0 = s.get("vw", 4.5)
        vw1 = s.get("vw1", vw0 * (0.9 if s.get("slow") else 0.95))
        vw = vw0 + (vw1 - vw0) * ease_io(u)
        if s.get("n0") is not None and not s["plies"]:
            cx, cy = 4, 4
        punch = 1 - 0.1 * (1 - ease_out((t - s["t0"]) / 0.2))
        mark = s.get("mark") if s["plies"] and n == s["plies"][-1][1] else None
        im = B.render(n, uu, mark)
        out = B.view(im, FW, FH, cx, cy, vw * punch)
        a = np.asarray(out, dtype=np.float32)
        a = np.clip((a - 128) * 1.08 + 128, 0, 255)       # léger contraste, couleurs gardées
        return Image.fromarray(a.astype(np.uint8))

    # -------------------------------------------------------- image finale
    def frame(self, t):
        W, H, FW, FH = self.W, self.H, self.FW, self.FH
        s = next((x for x in self.tl if x["t0"] <= t < x["t1"]), self.tl[-1])
        content = self.shot_board(s, t) if s["kind"] == "board" else self.shot_img(s, t)
        # fond : copie floue, agrandie, sombre, toujours en noir et blanc
        small = content.resize((W // 10, H // 10), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2.2))
        bg = grade_bw(small.resize((W, H), Image.BILINEAR), False, 1.1)
        bg = np.asarray(bg, dtype=np.float32) * 0.42
        canvas = Image.fromarray(bg.astype(np.uint8))
        # punch sur chaque plan + tremblement
        u0 = t - s["t0"]
        sc = 1 + 0.07 * (1 - ease_out(u0 / 0.22))
        dx = dy = 0.0
        for t0, amp in self.shakes:
            if 0 <= t - t0 < 0.45:
                k = amp * (1 - (t - t0) / 0.45) ** 2
                rr = random.Random(int(t * 1000))
                dx += rr.uniform(-k, k)
                dy += rr.uniform(-k, k)
        fw, fh = int(FW * sc), int(FH * sc)
        c = content.resize((fw, fh), Image.BILINEAR) if sc != 1 else content
        m = self.mask.resize((fw, fh), Image.BILINEAR) if sc != 1 else self.mask
        x = int((W - fw) / 2 + dx)
        y = int((H - fh) / 2 + dy)
        sh = self.shadow.resize((fw + 160, fh + 160)) if sc != 1 else self.shadow
        canvas.paste((0, 0, 0), (x - 80, y - 80), sh)
        canvas.paste(c, (x, y), m)
        d = ImageDraw.Draw(canvas)
        d.rounded_rectangle([x - 3, y - 3, x + fw + 2, y + fh + 2], 18, outline=(8, 8, 8), width=6)
        a = np.asarray(canvas, dtype=np.float32)
        # glitch : bandes décalées
        g = [x for x in self.glitches if 0 <= t - x[0] < x[1]]
        if g:
            rr = random.Random(int(t * 1000) + 7)
            for _ in range(rr.randint(4, 9)):
                y0 = rr.randint(0, H - 40)
                hh = rr.randint(8, 90)
                a[y0:y0 + hh] = np.roll(a[y0:y0 + hh], rr.randint(-90, 90), axis=1)
        # grain, vignette, lignes
        a = a + self.grain[int(t * 30) % 6][..., None]
        a = a * self.vig
        a[::3] *= 0.94
        # flash, inversion
        for t0, st in self.flashes:
            if 0 <= t - t0 < 0.16:
                k = st * (1 - (t - t0) / 0.16)
                a = a * (1 - k) + 255 * k
        if any(0 <= t - t0 < d0 for t0, d0 in self.inverts):
            a = 255 - a
        for t0 in self.impacts:                          # impact frame : 3 images en aplats
            f = int(math.floor((t - t0) * self.a.fps + 1e-6))    # première image où ENOS est entier
            if t >= t0 and f < 3:
                y = (a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11) > 105
                if f == 0:
                    a = np.where(y[..., None], 0.0, 255.0) * np.ones(3)
                elif f == 1:
                    a = np.where(y[..., None], 255.0, 0.0) * np.ones(3)
                else:
                    a = np.where(y[..., None], np.array([235.0, 25, 25]), 0.0)
        out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        self.texts(out, s, t, x, y, fw, fh)
        # fondus d'entrée / de sortie
        fade = min(1, (t - self.t_start) / 0.12, max(0, (self.t_end - t) / 1.5))
        if fade < 1:
            out = Image.fromarray((np.asarray(out, dtype=np.float32) * fade).astype(np.uint8))
        return out

    def texts(self, im, s, t, x, y, fw, fh):
        d = ImageDraw.Draw(im)
        W, H = self.W, self.H
        if s.get("sub") and t > s["t0"] + 0.04:
            d.text((W // 2, y + fh - 46), s["sub"], font=self.font_sub, fill=(236, 205, 60), anchor="mm",
                   stroke_width=3, stroke_fill=(0, 0, 0))
        t0 = s["plies"][0][0] if s["kind"] == "board" and s.get("plies") else s["t0"]
        if s.get("text") and t >= t0 + 0.12:
            u = (t - t0 - 0.12) / 0.2
            k = 1 + 0.5 * (1 - ease_out(u))
            f = ImageFont.truetype(FONT, int(self.font_big.size * 0.8 * k))
            col = (60, 220, 210) if s.get("mark") == "bri" else (235, 50, 45)
            d.text((W // 2, y + fh * (0.87 if s["kind"] == "board" else 0.13)), s["text"], font=f, fill=col, anchor="mm", stroke_width=9, stroke_fill=(0, 0, 0))

    # -------------------------------------------------------- son
    def audio(self, out_wav):
        a, st = self.a, self.a.start
        dur = self.t_end - st
        V = os.path.join(ART, "voice")
        ev = []
        for s in self.tl:
            for t, L in s.get("letters") or []:
                ev.append((t, os.path.join(V, f"{L}_monstre.wav"), 2.6))
            if s.get("enos"):
                ev.append((s["t0"], os.path.join(V, "ENOS_monstre.wav"), 2.8))
        booms = [s["t0"] for s in self.tl if s.get("impact") and not s.get("enos")] if a.booms else []
        if a.gunshot and os.path.exists(a.gunshot):
            for s in self.tl:
                if s.get("enos"):
                    ev.append((s["t0"] - a.gun_at, a.gunshot, 1.1))
        if a.booms:
            booms += [s["plies"][0][0] for s in self.tl if s["kind"] == "board" and s.get("hit")]
        duck = "+".join(f"between(t,{s['letters'][0][0] - st - 0.02:.3f},{s['t1'] - st:.3f})" for s in self.tl if s.get("letters"))
        inputs = ["-ss", f"{st}", "-t", f"{dur + 0.05}", "-i", a.music]
        fc = [f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.04,afade=t=out:st={dur - 2.5}:d=2.5,"
              f"volume='if({duck},0.42,1)':eval=frame[m]"]
        mix = ["[m]"]
        i = 1
        for t, f, vol in ev:
            inputs += ["-i", f]
            ms = int((t - st) * 1000)
            fc.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[v{i}]")
            mix.append(f"[v{i}]")
            i += 1
        for t in booms:
            for f, vol in ((a.boom, 0.9), (a.impact, 0.7)):
                if f and os.path.exists(f):
                    inputs += ["-i", f]
                    ms = int((t - st) * 1000)
                    fc.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[v{i}]")
                    mix.append(f"[v{i}]")
                    i += 1
        fc.append("".join(mix) + f"amix=inputs={len(mix)}:normalize=0,alimiter=limit=0.95,atrim=0:{dur}[out]")
        subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(fc), "-map", "[out]", out_wav], check=True)


def zoom_blur(im, amt):
    base = im.convert("RGB")
    acc = np.asarray(base, dtype=np.float32)
    w, h = base.size
    for i in range(1, 4):
        z = 1 + amt * i / 3
        c = cover(base, w, h, z)
        acc += np.asarray(c, dtype=np.float32)
    return Image.fromarray((acc / 4).astype(np.uint8))


ED = None
def _init(a):
    global ED
    ED = Edit(a)

def _frame(t):
    return ED.frame(t).tobytes()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--music", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--start", type=float, default=7.44)
    p.add_argument("--format", default="v", choices=["v", "h"])
    p.add_argument("--game", type=int, default=22)
    p.add_argument("--opp", default="ETO")
    p.add_argument("--ply", type=int, default=85, help="demi-coup brillant montré au début (-1 = le dernier)")
    p.add_argument("--end", type=float, default=122.6)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--boom", default=os.path.join(ART, "voice", "boom.wav"))
    p.add_argument("--impact", default=os.path.join(ART, "voice", "impact.wav"))
    p.add_argument("--booms", action="store_true", help="ajoute un boom grave sous les flashs (masque la musique : coupé par défaut)")
    p.add_argument("--gunshot", default="", help="son posé pile sur l'apparition d'ENOS (fichier perso, hors dépôt)")
    p.add_argument("--gun-at", type=float, default=0.434, help="position de la détonation dans ce fichier (s)")
    p.add_argument("--preview", default="")
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 2)
    a = p.parse_args()
    ed = Edit(a)
    if a.preview:
        for t in a.preview.split(","):
            ed.frame(float(t)).save(f"{a.out}_{t}.jpg", quality=88)
        return
    wav = a.out + ".wav"
    ed.audio(wav)
    times = [a.start + i / a.fps for i in range(int((ed.t_end - a.start) * a.fps))]
    W, H = ed.W, ed.H
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(a.fps), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", a.out],
                          stdin=subprocess.PIPE)
    with Pool(a.jobs, initializer=_init, initargs=(a,)) as pool:
        for i, buf in enumerate(pool.imap(_frame, times, chunksize=4)):
            ff.stdin.write(buf)
            if i % 60 == 0:
                print(f"{i}/{len(times)}", flush=True)
    ff.stdin.close()
    ff.wait()
    os.remove(wav)
    print("ok", a.out)


if __name__ == "__main__":
    main()
