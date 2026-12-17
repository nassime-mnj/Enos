#!/usr/bin/env python3
"""Pilote V4 de l'edit E.N.O.S. × ETO : 7 secondes, 10 compositions, une par temps.

But : valider la GRAMMAIRE du montage avant de commander les plans dessinés (cahier des charges
ENOS_ETO_PILOTE_V4) : raccords causaux, roi qui traverse en volet occultant, arche traversée par la
caméra, fouet dans l'écran d'ETO, volet en blocs alignés sur les pixels d'ETO, titre final.

Temps : les coupes tombent sur les temps MESURÉS de la musique (beatmap V2) : b10 = début, b11..b19 =
coupes, b20 = fermeture. Chaque temps est recalé sur l'attaque grave la plus forte à ±60 ms (sinon
médium, sinon la grille). Une image est rendue UNE fois (calques 2.5D + flou de mouvement par
sous-images, borné au plan) puis sort en trois versions : VHS (maître), propre (aucun VHS / grain),
débogage (repères de temps, calques, caméra). Rien d'aléatoire sans graine fixe.

  python3 android/tools/edit_duo/v4/pilote_v4.py --music <mp3> --beatmap <beatmap.json> --out <dossier>
  ... --preview 0,40,41,120,124   (images JPEG seulement, numéros d'image du pilote)
"""
import argparse, functools, json, math, os, subprocess, sys, time
from multiprocessing import Pool

import numpy as np
import cv2

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "v2"))
import engine as G                                     # noqa: E402
from engine import W, H                                 # noqa: E402

cv2.setNumThreads(1)
FPS, N = 60, 420
FONT = os.path.join(G.ART, "fonts", "Anton-Regular.ttf")
PAPER = (236, 233, 224)

# ---------------------------------------------------------------- courbes du cahier des charges
PUNCH = G.bezier(0.12, 0.82, 0.20, 1.00)      # punch-in 1.28 -> 1.0 en 0.15-0.20 s
WHIP = G.bezier(0.72, 0.02, 0.94, 0.42)       # fouet sortant 0 -> ±420 px en 8-10 images
ORBIT = G.bezier(0.32, 0.00, 0.22, 1.00)      # orbite ±4-8°
IN = G.EASE["in"]
PULL = G.bezier(0.45, 0.00, 0.15, 1.00)       # recul de la caméra depuis l'œil (plan 2)


def logz(u, s0, s1):
    """Échelle de caméra interpolée en log : exp(lerp(log s0, log s1, u))."""
    u = min(1.0, max(0.0, u))
    return math.exp(math.log(s0) + (math.log(s1) - math.log(s0)) * u)


def over(d, A, k=12.0, f=10.0):
    """Dépassement amorti A·exp(-k t)·sin(2π f t), nul avant l'impact."""
    return 0.0 if d < 0 else A * math.exp(-k * d) * math.sin(2 * math.pi * f * d)


def lerp(a, b, u):
    return a + (b - a) * u


def cl(u):
    return min(1.0, max(0.0, u))


# ---------------------------------------------------------------- temps : beatmap mesurée
BEATS = list(range(10, 21))                    # b10 (début) ... b20 (fermeture)
SHOTS = [("01", "Macro œil E.N.O.S."), ("02", "E.N.O.S. héros"), ("03", "E.N.O.S. collage"),
         ("04", "Arche CRT vers ETO"), ("05", "ETO héros"), ("06", "Macro ETO"),
         ("07", "Opposition des signaux"), ("08", "E.N.O.S. face à ETO"), ("09", "Duo"), ("10", "Final")]
TRANS = ["raccord centre de l'iris (match cut)", "coupe graphique + punch-in", "volet occultant du roi (droite → gauche)",
         "continuité de position d'ETO (caméra qui traverse l'arche)", "fouet dans l'écran d'ETO", "volet en blocs de pixels d'ETO",
         "panneaux qui s'écartent (fouet vertical)", "volet occultant du roi (gauche → droite)", "impact du titre", "fermeture bord papier"]


def cues_from(bm):
    """Temps b10..b20 recalés : attaque grave la plus forte à ±60 ms, sinon médium, sinon grille."""
    out = []
    for b in BEATS:
        tb = bm["beats"][b]["t"]
        grid = bm["beats"][b]["grid"]
        best = None
        for band in ("low", "mid"):
            c = [(s, t) for t, s in bm["onsets"][band] if abs(t - tb) <= 0.060]
            if c:
                s, t = max(c)
                best = (t, band, s)
                break
        if best is None:
            best = (tb, "grille", 0.0)
        out.append(dict(beat=b, grid=round(grid, 4), beat_t=round(tb, 4), t=round(best[0], 4), band=best[1], strength=round(best[2], 3)))
    c0 = out[0]["t"]
    for c in out:
        c["frame"] = int(math.floor((c["t"] - c0) * FPS + 0.5))
        c["err_ms"] = round((c["frame"] / FPS - (c["t"] - c0)) * 1000, 2)
    return out


CUES = None          # rempli par _init
F = None             # image de début de chaque plan (10) + image de fermeture
C0 = None


def _init(a):
    global CUES, F, C0, ARGS
    ARGS = a
    for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[k] = "1"
    bm = json.load(open(a.beatmap))
    CUES = cues_from(bm)
    C0 = CUES[0]["t"]
    F = [c["frame"] for c in CUES]                     # F[0..9] = début des plans, F[10] = fermeture


def shot_of(fi):
    for i in range(9, -1, -1):
        if fi >= F[i]:
            return i
    return 0


def span(i):
    """(t0, t1) du plan i en secondes du pilote (t1 = début du suivant ; le dernier va jusqu'à N)."""
    return F[i] / FPS, (F[i + 1] if i < 9 else N) / FPS


# ---------------------------------------------------------------- assets
A = G.asset


@functools.lru_cache(maxsize=None)
def cut(key, crop=None):
    """Personnage détouré + liseré blanc IRRÉGULIER de 2 à 4 px (bruit basse fréquence à graine fixe)."""
    img = A(key)
    if crop:
        x0, y0, x1, y1 = crop
        img = img[y0:y1, x0:x1]
    img = G.pad(img, 10)
    al = img[..., 3]
    d2 = cv2.dilate(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    d4 = cv2.dilate(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    h, w = al.shape
    rng = np.random.default_rng(sum(map(ord, key)))
    n = cv2.resize(rng.random((max(2, h // 36), max(2, w // 36))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    sel = np.clip((n - 0.45) * 6, 0, 1)
    ring = (d2.astype(np.float32) * (1 - sel) + d4.astype(np.float32) * sel)
    ring = cv2.GaussianBlur(ring, (0, 0), 0.7)
    out = img.copy()
    a = al[..., None].astype(np.float32) / 255
    out[..., :3] = (img[..., :3] * a + np.array(PAPER, np.float32) * (1 - a)).astype(np.uint8)
    out[..., 3] = np.maximum(al, ring.astype(np.uint8))
    return out


@functools.lru_cache(maxsize=None)
def iris_panel():
    """Encart « collage » : l'œil macro dans un cadre papier."""
    a = A("A06")[476:1076, 548:1048].copy()
    a = cv2.copyMakeBorder(a[..., :3], 10, 10, 10, 10, cv2.BORDER_CONSTANT, value=PAPER)
    return np.dstack([a, np.full(a.shape[:2], 255, np.uint8)])


@functools.lru_cache(maxsize=None)
def label(s, size, outline=0, col=PAPER):
    """Lettrage condensé (Anton). outline > 0 : contour seul, épaisseur en px."""
    from PIL import Image, ImageDraw, ImageFont
    f = ImageFont.truetype(FONT, size)
    l, t, r, b = f.getbbox(s, stroke_width=outline)
    pad = 6
    im = Image.new("L", (r - l + 2 * pad, b - t + 2 * pad), 0)
    ImageDraw.Draw(im).text((pad - l, pad - t), s, font=f, fill=255, stroke_width=outline, stroke_fill=255)
    m = np.array(im)
    if outline:
        im2 = Image.new("L", im.size, 0)
        ImageDraw.Draw(im2).text((pad - l, pad - t), s, font=f, fill=255)
        m = np.clip(m.astype(np.int32) - np.array(im2), 0, 255).astype(np.uint8)
    out = np.zeros(m.shape + (4,), np.uint8)
    out[..., :3] = col
    out[..., 3] = m
    return out


@functools.lru_cache(maxsize=None)
def torn_edge(seed):
    """Bord de papier déchiré : profil vertical par colonne (px), graine fixe."""
    rng = np.random.default_rng(seed)
    x = np.arange(W, dtype=np.float32)
    p = np.zeros(W, np.float32)
    for k, amp in ((0.006, 18), (0.021, 9), (0.07, 4), (0.23, 1.6)):
        p += amp * np.sin(x * k + rng.uniform(0, 6.28))
    p += np.cumsum(rng.standard_normal(W)).astype(np.float32) * 0.35
    return p - p.mean()


# ---------------------------------------------------------------- caméra et calques
KING_S = 2.6 * H / 1774                        # roi F02 à 260 % de la hauteur du cadre
KING_V = 224 * FPS                             # px / s : traverse le cadre en ~16 images
GRID7 = (850.5, 1010.0, 65.5)                  # grille de pixels de l'écran d'ETO (A07) : x0, y0, pas (px image)


def put(ctx, img, x, y, s, depth=1.0, rot=0.0, anchor=(0.5, 0.5), alpha=1.0, key="", mask=None):
    ctx.layers.append((key, depth))
    ctx.place(img, x, y, s, rot, alpha, anchor=anchor, depth=depth, key=key, mask=mask)


def bg(ctx, img, zoom=1.0, depth=0.4, cx=0.5, cy=0.5, key="bg", over_=1.18, mask=None):
    """Fond plein cadre avec surbalayage (15-25 %) ; l'ancre est bornée pour qu'aucun bord n'apparaisse,
    caméra (parallaxe, zoom, roulis) comprise."""
    ih, iw = img.shape[:2]
    tx, ty, Z, cr = ctx.cam
    zd = 1 + (Z - 1) * depth
    s = max(W / iw, H / ih) * zoom * over_
    S = s * zd
    r = math.radians(cr * min(1.0, depth))
    hw = W / 2 * abs(math.cos(r)) + H / 2 * abs(math.sin(r)) + 2
    hh = W / 2 * abs(math.sin(r)) + H / 2 * abs(math.cos(r)) + 2
    if iw * S < 2 * hw or ih * S < 2 * hh:              # trop petit pour couvrir : on agrandit
        f = max(2 * hw / (iw * S), 2 * hh / (ih * S)) * 1.01
        s *= f
        S *= f
    X = W / 2 + (-tx * depth) * zd                       # où tombe le point d'ancre si posé au centre du monde
    Y = H / 2 + (-ty * depth) * zd
    # borne : le centre de l'écran doit rester à hw / hh des bords de l'image
    px = cx * iw * S + (W / 2 - X)
    py = cy * ih * S + (H / 2 - Y)
    px = min(max(px, hw), iw * S - hw)
    py = min(max(py, hh), ih * S - hh)
    X = W / 2 - (px - cx * iw * S)
    Y = H / 2 - (py - cy * ih * S)
    x = W / 2 + (X - W / 2) / zd + tx * depth
    y = H / 2 + (Y - H / 2) / zd + ty * depth
    put(ctx, img, x, y, s, depth, 0.0, (cx, cy), key=key, mask=mask)


def lines(ctx, pts, th=2, alpha=0.8, key="traits", col=PAPER):
    """Traits optiques (polyligne fermée) en coordonnées écran."""
    pts = np.asarray(pts, np.float32)
    ctx.track.append((key, np.vstack([pts, pts.mean(0, keepdims=True)])))
    ctx.layers.append((key, 0.0))
    if ctx.dry:
        return
    m = np.zeros((H, W), np.uint8)
    cv2.polylines(m, [np.round(pts * 4).astype(np.int32)], True, 255, th, lineType=cv2.LINE_AA, shift=2)
    a = m.astype(np.float32)[..., None] * (alpha / 255)
    ctx.canvas *= 1 - a
    ctx.canvas += np.array(col, np.float32)[None, None] / 255 * a


def square(cx, cy, half, rot):
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return [(cx + half * (c * u - s * v), cy + half * (s * u + c * v)) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def king(ctx, t, tc, direction):
    """Roi F02 en écran (profondeur 0, indépendant de la caméra) ; direction +1 = droite → gauche.
    Vitesse constante, centré sur la coupe tc : il couvre le cadre à la coupe."""
    x = W / 2 - direction * KING_V * (t - tc)
    half = 887 * KING_S / 2
    if abs(x - W / 2) > half + W / 2 + 20:
        return None
    ctx.layers.append(("roi F02", 0.0))
    ctx.place(cut("F02"), x, H + 10 + 10 * KING_S, KING_S, 0.0, 1.0, anchor=(0.5, 1.0), depth=0.0, key="roi")
    return x


def flicker(t, seed):
    """Léger scintillement de luminosité d'un écran (pas de flash plein cadre)."""
    return 0.94 + 0.06 * math.sin(t * 37 + seed) * math.sin(t * 11.3 + seed * 2)


# ---------------------------------------------------------------- les 10 compositions
EYE6 = (798 / 1600, 776 / 1600)                # centre de l'iris (A06)
EYE2 = (523 / 1086, 192 / 1620)                # œil-télé d'E.N.O.S. dans cut("A02") (marge de 10 px)
TV1 = (520 / 1086, 193 / 1620)                 # sourire d'ETO dans cut("A01")
R6, R2 = 67.0, 40.0                            # rayons : iris A06, œil A02


def s1_scale(d, L):
    """Échelle de A06 au plan 1 : poussée lente puis accélération finale (fin = raccord)."""
    base = logz(d / L, 1.62, 1.86)
    acc = IN(cl((d - (L - 12 / FPS)) / (12 / FPS)))
    return logz(acc, base, 2.95)


def sc1(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    pin = logz(PUNCH(cl(d / 0.17)), 1.28, 1.0)
    S = s1_scale(d, L) * pin
    rot = -8 * (1 - ORBIT(cl(d / 0.5))) + 3 * IN(cl((d - (L - 12 / FPS)) / (12 / FPS)))
    put(ctx, A("A06"), W / 2, H / 2, S, 1.0, rot, EYE6, key="A06 iris")
    for k, (h, r0, sp) in enumerate(((360, 12, -26), (250, -20, 40))):         # traits optiques autour de l'iris
        lines(ctx, square(W / 2, H / 2, h * S / 1.7, r0 + rot + sp * d), 2, 0.55, key=f"traits {k}")
    ctx.post["crt"] = []
    ctx.post["red"] = 1.0


def sc2(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    sE = 0.92                                          # échelle monde d'E.N.O.S.
    eye_w = (540.0, 330.0)                             # position monde de l'œil
    Z0 = R6 * s1_scale(span(0)[1] - span(0)[0], span(0)[1] - span(0)[0]) / R2 / sE
    u = PULL(cl(d / 0.36))                             # recul : départ lisible (raccord), puis forte décélération
    Z = logz(u, Z0, 1.0) * logz(cl((d - 0.36) / (L - 0.36)), 1.0, 1.05)
    Z *= logz(IN(cl((d - (L - 9 / FPS)) / (9 / FPS))), 1.0, 1.10)           # anticipation avant la coupe
    E = lerp(960.0, 330.0, u)                          # l'œil glisse du centre vers sa place
    ty = eye_w[1] - 960 - (E - 960) / Z
    ctx.cam = (0.0, ty, Z, 3.0 * ORBIT(cl((d - 0.3) / (L - 0.3))))
    bg(ctx, A("D01"), 1.0, 0.4, 0.5, 0.42, key="D01 salle")
    put(ctx, label("ENOS", 430), 540, 600, 1.0, 0.72, alpha=0.78, key="typo ENOS (derrière)")
    put(ctx, cut("A02"), eye_w[0], eye_w[1], sE, 1.0, 0.0, EYE2, key="E.N.O.S. A02")
    put(ctx, frame_img(700, 980), 590, 1060, 1.0, 1.3, 2.5, key="cadre")


@functools.lru_cache(maxsize=None)
def frame_img(w, h, th=4):
    im = np.zeros((h, w, 4), np.uint8)
    cv2.rectangle(im, (th, th), (w - th - 1, h - th - 1), PAPER + (220,), th, lineType=cv2.LINE_AA)
    return im


def sc3(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    pin = logz(PUNCH(cl(d / 0.17)), 1.28, 1.0)
    tx = lerp(-50, 70, G.EASE["out"](cl(d / L)))       # panoramique asymétrique
    ctx.cam = (tx, 0.0, pin * logz(d / L, 1.0, 1.04), -2.0 + 3.0 * ORBIT(cl(d / L)))
    bg(ctx, A("D01"), 1.08, 0.4, 0.32, 0.5, key="D01 salle")
    put(ctx, iris_panel(), 770, 640, 1.05, 0.72, 7.0, key="encart iris A06")
    put(ctx, cut("A02"), 470, 1040, 0.80, 1.0, -1.5, key="E.N.O.S. A02")
    put(ctx, label("ENOS", 300, outline=4), 560, 1660, 1.0, 1.55, -3.0, alpha=0.9, key="typo ENOS (contour, devant)")
    put(ctx, frame_img(620, 860), 520, 980, 1.0, 1.2, -4.0, key="cadre")
    king(ctx, t, t1, +1)


def arch_Z(d, L):
    """Traversée de l'arche : échelle qui accélère et atteint sa valeur finale sur la DERNIÈRE image du
    plan, pour qu'ETO y soit exactement à sa place du plan 5 (raccord de position)."""
    return logz(IN(cl(d / (L - 1 / FPS))), 1.0, 4.2)


ETO4 = (540.0, 779.6, 0.95 / (1 + (4.2 - 1) * 0.72))   # ETO dans le monde du plan 4 (TV), échelle


def sc4(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    Z = arch_Z(d, L)                                    # la caméra traverse l'arche (échelle qui accélère)
    ctx.cam = (0.0, 0.0, Z, 0.0)
    bg(ctx, A("A11"), 1.0, 0.4, 0.5, 0.62, key="A11 sol")
    put(ctx, label("ETO", 520), 540, 520, 1.0, 0.18, alpha=0.85, key="typo ETO (fond)")
    put(ctx, cut("A01"), ETO4[0], ETO4[1], ETO4[2], 0.72, 0.0, TV1, key="ETO A01")
    put(ctx, A("A04"), 540, 960, 0.68, 1.0, 0.0, (795 / 1600, 640 / 1066), key="arche CRT A04 (fixe)")
    king(ctx, t, t0, +1)
    ctx.post["crt"] = []


def sc5(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    tv = (540.0, 364.0)
    w = WHIP(cl((d - (L - 9 / FPS)) / (9 / FPS)))      # fouet sortant (9 images)
    Z = logz(d / L, 1.0, 1.05) * logz(w, 1.0, 2.6)
    ty = (tv[1] - 960) * w                              # recentre l'écran d'ETO pendant le zoom
    tx = 420 * w / Z
    ctx.cam = (tx, ty, Z, -4.0 * ORBIT(cl(d / (L - 9 / FPS))) * (1 - w) + 18.0 * w)
    bg(ctx, A("A10"), 1.0, 0.4, 0.5, 0.5, key="A10 couloir")
    sl = 1 + over(d, 0.22) + 0.25 * (1 - PUNCH(cl(d / 0.15)))            # « ETO » claque sur l'impact
    put(ctx, label("ETO", 560), 540, 880, sl, 0.72, alpha=0.9, key="typo ETO (derrière)")
    put(ctx, cut("A01"), tv[0], tv[1], 0.95, 1.0, 0.0, TV1, key="ETO A01")
    put(ctx, frame_img(760, 1040), 540, 1020, 1.0, 1.3, -2.0, key="cadre")
    Zs = 1 + (Z - 1)
    ctx.post["crt"] = [(540 - 150 * Zs, 960 + (tv[1] - 960 - ty) * Zs - 90 * Zs, 540 + 150 * Zs, 960 + (tv[1] - 960 - ty) * Zs + 90 * Zs, 0.18)]


S7 = 1.42                                               # échelle de A07 au repos (plans 6 et 7)


def a07_pos():
    return W / 2 + 40, H / 2


def sc6(ctx, t, i, inner=True):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    e = PUNCH(cl(d / 0.22))                             # entrée latérale (suite du fouet)
    ctx.cam = (lerp(-420, 0, e), 0.0, 1.0, lerp(-12, 0, e))
    x, y = a07_pos()
    put(ctx, A("A07"), x, y, S7, 1.0, 0.0, key="A07 écran ETO")
    put(ctx, label("ETO", 260, outline=4), 300, 1420, 1.0, 1.2, -4, alpha=0.9, key="typo ETO (contour)")
    put(ctx, cut("A03"), 330, 1580, 0.46, 1.55, -6.0 + 2 * ORBIT(cl(d / L)), key="télé A03 (premier plan)")
    ctx.post["crt"] = [(0, 0, W, H, 0.10)]
    if inner:
        w = (d - (L - 8 / FPS)) / (8 / FPS)
        if w > 0 and not ctx.dry:                       # volet en blocs vers le plan 7
            other = G.Ctx(t, dry=False)
            other.layers = []
            other.fill((8, 8, 8))
            sc7(other, t, i + 1)
            m = block_mask(cl(w))
            ctx.canvas[:] = ctx.canvas * (1 - m[..., None]) + other.canvas * m[..., None]
            ctx.post["wipe"] = cl(w)


def block_mask(w):
    """Masque des blocs déjà retournés : cellules de la grille de pixels d'ETO, ordre diagonal + hasard fixe."""
    x0, y0, p = GRID7
    X, Y = a07_pos()
    gx = X + (x0 - 800) * S7
    gy = Y + (y0 - 800) * S7
    P = p * S7
    ix = np.floor((G._XX[0] - gx) / P).astype(int)
    iy = np.floor((G._YY[:, 0] - gy) / P).astype(int)
    I, J = np.meshgrid(ix, iy)
    h = ((I * 73856093) ^ (J * 19349663)) & 1023
    th = 0.72 * ((I - ix.min()) / max(1, ix.max() - ix.min()) * 0.45 + (J - iy.min()) / max(1, iy.max() - iy.min()) * 0.55) + 0.28 * h / 1023.0
    return (th < w * 1.001).astype(np.float32) if w < 1 else np.ones((H, W), np.float32)


def panel_masks(split):
    """Deux panneaux séparés par une diagonale (x en haut, x en bas)."""
    xt, xb = split
    xs = xt + (xb - xt) * (G._YY[:, :1] / H)
    left = np.clip((xs - G._XX) / 1.5 + 0.5, 0, 1)
    return left, 1 - left


def sc7(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    dd = max(d, 0.0)
    out = WHIP(cl((d - (L - 8 / FPS)) / (8 / FPS)))   # sortie : les panneaux s'écartent
    slam = over(dd, 60) if d >= 0 else 0.0
    ml, mr = panel_masks((640, 430))
    yl = -70 * cl(dd / L) - 900 * out                  # panneau E.N.O.S. monte
    yr = 80 * cl(dd / L) + 900 * out                   # panneau ETO descend
    xl = -slam
    put(ctx, A("A06"), 380 + xl, 960 + yl, 1.25, 1.0, 4.0, EYE6, key="panneau œil A06", mask=ml)
    x, y = a07_pos()
    put(ctx, A("A07"), x + slam, y + yr, S7, 1.0, 0.0, key="panneau pixels A07", mask=mr)
    put(ctx, label("ENOS", 250, outline=4), 300 + xl, 1500 + yl, 1.0, 1.0, -90, alpha=0.95, key="nom ENOS (contour)", mask=ml)
    put(ctx, label("ETO", 250, outline=4), 820 + slam, 420 + yr, 1.0, 1.0, -90, alpha=0.95, key="nom ETO (contour)", mask=mr)
    if not ctx.dry:                                     # couture blanche entre les panneaux
        xs = 640 + (430 - 640) * (G._YY[:, :1] / H)
        e = np.clip(1 - np.abs(G._XX - xs) / 3.0, 0, 1)[..., None]
        ctx.canvas[:] = ctx.canvas * (1 - e) + np.array(PAPER, np.float32) / 255 * e
    ctx.layers.append(("couture", 0.0))
    ctx.post["crt"] = [(450, 0, W, H, 0.10)]


def sc8(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    pin = logz(PUNCH(cl(d / 0.17)), 1.28, 1.0)
    tx = lerp(-90, 90, ORBIT(cl(d / L)))               # travelling : parallaxe
    ctx.cam = (tx, 0.0, pin * logz(d / L, 1.0, 1.05), 2.5 - 5.0 * ORBIT(cl(d / L)))
    bg(ctx, A("D01"), 1.05, 0.4, 0.6, 0.45, key="D01 salle")
    put(ctx, label("ENOS", 380), 560, 430, 1.0, 0.18, alpha=0.8, key="typo ENOS (fond)")
    put(ctx, cut("A01"), 800, 1690, 0.62, 0.72, 0.0, (0.5, 1.0), key="ETO A01 (plus loin)")
    put(ctx, cut("A02"), 320, 1820, 0.78, 1.0, 0.0, (0.5, 1.0), key="E.N.O.S. A02")
    king(ctx, t, t1, -1)


def sc9(ctx, t, i):
    t0, t1 = span(i)
    d, L = t - t0, t1 - t0
    Z = logz(PUNCH(cl(d / 0.2)), 1.45, 1.0) * logz(cl((d - 0.2) / (L - 0.2)), 1.0, 1.025)   # punch-out puis calme
    ctx.cam = (0.0, 0.0, Z, 0.0)
    bg(ctx, A("A11"), 1.0, 0.4, 0.5, 0.58, key="A11 sol")
    put(ctx, label("ENOS", 360), 540, 560, 1.0, 0.72, alpha=0.9, key="typo ENOS (derrière)")
    put(ctx, cut("A08"), 540, 1830, 1.0, 1.0, 0.0, (0.5, 1.0), key="duo A08")
    king(ctx, t, t0, -1)


def sc10(ctx, t, i):
    t0, t1 = span(i)
    d = t - t0
    ctx.cam = (0.0, 0.0, logz(cl(d / 0.8), 1.0, 1.03), 0.0)
    bg(ctx, A("D01"), 1.0, 0.4, 0.5, 0.5, key="D01 salle")
    put(ctx, cut("A08"), 540, 1780, 0.86, 1.0, 0.0, (0.5, 1.0), key="duo A08")
    s = logz(PUNCH(cl(d / 0.12)), 1.6, 1.0) * (1 + over(d, 0.12))            # le titre atterrit et dépasse
    put(ctx, label("ENOS × ETO", 170), 540, 700, s, 0.0, alpha=1.0, key="titre ENOS × ETO")
    tc = F[10] / FPS                                   # fermeture bord papier : se referme sur b20
    c = IN(cl((t - (tc - 9 / FPS)) / (9 / FPS)))
    if c > 0:
        ctx.layers.append(("fermeture papier", 0.0))
        top = c * (H / 2 + 60) + torn_edge(1)
        bot = H - c * (H / 2 + 60) + torn_edge(2)
        ctx.track.append(("papier", np.array([[0, top.mean()], [W, top.mean()], [0, bot.mean()], [W, bot.mean()], [W / 2, H / 2]], np.float32)))
        if not ctx.dry:
            yy = G._YY
            mt = np.clip((top[None, :] - yy) / 1.2 + 0.5, 0, 1)
            mb = np.clip((yy - bot[None, :]) / 1.2 + 0.5, 0, 1)
            m = np.maximum(mt, mb)[..., None]
            edge = (np.clip(1 - np.abs(yy - top[None, :] - 2) / 2.5, 0, 1) + np.clip(1 - np.abs(yy - bot[None, :] + 2) / 2.5, 0, 1))
            edge = (np.clip(edge, 0, 1) * (1 - m[..., 0]) * (c < 1))[..., None]
            ctx.canvas[:] = ctx.canvas * (1 - m) + np.array([8, 8, 8], np.float32) / 255 * m
            ctx.canvas[:] = ctx.canvas * (1 - edge) + np.array(PAPER, np.float32) / 255 * edge


SCENES = [sc1, sc2, sc3, sc4, sc5, sc6, sc7, sc8, sc9, sc10]
WHIPS = {3, 4, 5, 6, 7, 8}                              # plans avec fouet / volet : flou ≥ 8 échantillons


def draw(t, i, dry=False):
    ctx = G.Ctx(t, dry)
    ctx.layers = []
    if not dry:
        ctx.fill((8, 8, 8))
    SCENES[i](ctx, t, i)
    return ctx


# ---------------------------------------------------------------- rendu : flou de mouvement borné au plan
def taps_for(t, i, shutter):
    t0, t1 = span(i)
    e = shutter / 360.0 / FPS
    ta = max(t0, t - e / 2)
    tb = min(t1 - 1e-4, t + e / 2)
    m = G.motion(draw(ta, i, True).track, draw(tb, i, True).track)
    if ARGS.no_blur or m < 1.5:
        return 1, ta, tb, m
    n = int(min(16, max(4, math.ceil(m / 3.0))))
    if m > 24:
        n = max(n, 8)
    return n, ta, tb, m


def trans_weight(fi):
    """Poids « transition » : déchirures VHS de 30-50 px autour des fouets et des volets."""
    wsum = 0.0
    for k in (3, 4, 6, 7, 8):                           # coupes avec roi, fouet, volet de blocs, panneaux
        wsum = max(wsum, cl(1 - abs(fi - F[k] + 0.5) / 5.0))
    return wsum


def vhs(img, t, fi, sp, tr, scan):
    """VHS du cahier : distorsion horizontale 1-5 px au repos, 30-50 px en transition ; bavure selon
    la vitesse ; lignes de balayage de période 6 px seulement dans les écrans."""
    r2 = np.random.default_rng(7000 + fi)
    a = img
    for (x0, y0, x1, y1, k) in scan:
        x0, y0, x1, y1 = max(0, int(x0)), max(0, int(y0)), min(W, int(x1)), min(H, int(y1))
        if x1 > x0 and y1 > y0:
            rows = (np.arange(y0, y1) + int(t * 30)) % 6
            a[y0:y1, x0:x1] *= (1 - k * (rows < 2))[:, None, None]
    k = 1 + int(14 * sp)
    if k > 1:
        a = a * 0.45 + cv2.blur(a, (k, 1)) * 0.55
    rows = G._YY[:, 0]
    jit = (1.7 * np.sin(rows * 0.021 + t * 7.0) + 1.1 * np.sin(rows * 0.0071 - t * 3.1)) * (1 + 1.2 * sp)
    jit += r2.standard_normal(H).astype(np.float32) * 0.5
    if tr > 0.05:
        for _ in range(int(2 + 3 * tr)):
            y0 = int(r2.integers(0, H - 40))
            hg = int(r2.integers(24, 140))
            jit[y0:y0 + hg] += r2.uniform(30, 50) * tr * (1 if r2.random() < 0.5 else -1)
    mx = (G._XX + jit[:, None]).astype(np.float32)
    return cv2.remap(a, mx, G._YY, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def render(fi):
    t = fi / FPS
    i = shot_of(fi)
    probe = draw(t, i, True)
    P = dict(probe.post)
    n, ta, tb, m = taps_for(t, i, 270 if i in WHIPS else 216)
    if n == 1:
        img = draw(t, i).canvas
    else:
        acc = None
        for k in range(n):
            ts = ta + (k + 0.5) / n * (tb - ta)
            c = G.to_lin(draw(ts, i).canvas)
            acc = c if acc is None else acc + c
        img = G.from_lin(acc / n)
    sp = min(1.0, m / 90.0)
    tr = trans_weight(fi)
    scan = P.pop("crt", [])
    base = dict(P, vhs=0.0, contrast=1.22)
    clean = G.post(img.copy(), t, fi, dict(base, clean=True))
    master = G.post(vhs(img.copy(), t, fi, sp, tr, scan), t, fi, dict(base, grain=0.9))
    dbg = debug_overlay(clean.copy(), fi, i, probe, n, m, sp, tr)
    return master.tobytes(), clean.tobytes(), dbg.tobytes(), dict(f=fi, shot=i, taps=n, motion=round(m, 1), speed=round(sp, 3),
                                                                    trans=round(tr, 2), cam=[round(float(v), 4) for v in probe.cam])


def debug_overlay(im, fi, i, probe, n, m, sp, tr):
    """Version de débogage : image n°, temps musique, plan, calques (profondeur), caméra, repères des temps."""
    im = np.ascontiguousarray(im)
    font = cv2.FONT_HERSHEY_SIMPLEX
    def txt(s, x, y, sc=0.9, col=(255, 255, 255)):
        cv2.putText(im, s, (x, y), font, sc, (0, 0, 0), 5, cv2.LINE_AA)
        cv2.putText(im, s, (x, y), font, sc, col, 2, cv2.LINE_AA)
    t = fi / FPS
    txt(f"F {fi:03d}/{N}   t {t:6.3f}s   musique {C0 + t:7.4f}s", 20, 44)
    txt(f"PLAN {SHOTS[i][0]}  {SHOTS[i][1]}", 20, 86, 1.0, (255, 220, 80))
    tx, ty, Z, cr = probe.cam
    txt(f"cam tx {tx:7.1f} ty {ty:7.1f} zoom {Z:5.3f} roll {cr:5.2f}", 20, 124, 0.75)
    txt(f"flou {n} ech.  mouvement {m:6.1f}px  vitesse {sp:4.2f}  transition {tr:4.2f}", 20, 160, 0.75)
    seen, y = set(), 200
    for name, dep in probe.layers:
        if name in seen:
            continue
        seen.add(name)
        txt(f"- {name}  z={dep:.2f}", 20, y, 0.7, (200, 230, 255))
        y += 32
    # frise des temps (bas) : coupes, fermeture, tête de lecture
    y0 = H - 90
    cv2.rectangle(im, (20, y0), (W - 20, y0 + 50), (0, 0, 0), -1)
    for k, c in enumerate(CUES):
        x = int(20 + (W - 40) * c["frame"] / N)
        cv2.line(im, (x, y0), (x, y0 + 50), (255, 60, 60) if k < 10 else (255, 200, 0), 3)
        a0 = int(20 + (W - 40) * max(0, c["frame"] - 8) / N)
        cv2.rectangle(im, (a0, y0 + 40), (x, y0 + 50), (120, 120, 255), -1)          # fenêtre d'anticipation
    xp = int(20 + (W - 40) * fi / N)
    cv2.line(im, (xp, y0 - 8), (xp, y0 + 58), (255, 255, 255), 2)
    hit = [c for c in CUES if c["frame"] == fi]
    if hit:
        c = hit[0]
        cv2.rectangle(im, (0, 0), (W - 1, H - 1), (255, 40, 40), 14)
        txt(f"TEMPS b{c['beat']}  {c['band']}  err {c['err_ms']:+.1f} ms", 20, y0 - 20, 1.0, (255, 80, 80))
    return im


# ---------------------------------------------------------------- audio, sorties, vérifications
def audio(a, wav):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{C0:.4f}", "-t", f"{N / FPS:.4f}", "-i", a.music,
                    "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", wav], check=True)


def ff_pipe(path, wav, intra=False, crf=16):
    v = ["-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p"]
    if intra:
        v += ["-g", "1", "-keyint_min", "1"]
    return subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                             "-i", wav, *v, "-r", str(FPS), "-fps_mode", "cfr", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                             "-movflags", "+faststart", path], stdin=subprocess.PIPE)


def probe_len(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                        "stream=nb_read_frames,r_frame_rate", "-of", "json", path], capture_output=True, text=True)
    v = json.loads(r.stdout)["streams"][0]
    r2 = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=duration", "-of", "json", path],
                        capture_output=True, text=True)
    ad = float(json.loads(r2.stdout)["streams"][0]["duration"])
    return int(v["nb_read_frames"]), v["r_frame_rate"], ad


def frame_at(fi, which=1):
    out = render(fi)
    return np.frombuffer(out[which], np.uint8).reshape(H, W, 3)


def save_jpg(path, im, q=88):
    cv2.imwrite(path, cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, q])


def sheet(ims, cols, scale=0.25):
    ims = [cv2.resize(x, (int(W * scale), int(H * scale)), interpolation=cv2.INTER_AREA) for x in ims]
    rows = [np.hstack(ims[r * cols:(r + 1) * cols] + [np.zeros_like(ims[0])] * (cols - len(ims[r * cols:(r + 1) * cols])))
            for r in range((len(ims) + cols - 1) // cols)]
    return np.vstack(rows)


def checks(a, stats, diffs):
    rep = {}
    out = a.out
    for name in ("pilote_V4_vhs.mp4", "pilote_V4_propre.mp4", "pilote_V4_debug.mp4"):
        nf, rate, ad = probe_len(os.path.join(out, name))
        rep[name] = dict(frames=nf, rate=rate, video_s=round(nf / FPS, 4), audio_s=round(ad, 4),
                         ok_420=nf == N, ok_audio=abs(ad - nf / FPS) <= 1 / FPS + 1e-6)
    # coupes : erreur de l'image de coupe au temps mesuré (≤ 16,67 ms) ET événement visuel sur cette image :
    #  - coupe franche : la plus grande variation d'image tombe sur l'image du temps (±1) ;
    #  - volet du roi (coupe cachée par construction) : le roi est centré dans le cadre à l'image du temps (±1 image de course) ;
    #  - volet en blocs : le dernier bloc se retourne sur l'image du temps ;
    #  - continuité d'ETO (arche) : vérifiée plus bas (position).
    sync = []
    for k in range(1, 10):
        f = F[k]
        c = CUES[k]
        e = dict(beat=c["beat"], cue_t=c["t"], band=c["band"], frame=f, frame_t=round(C0 + f / FPS, 4), err_ms=c["err_ms"])
        if k in (3, 8):
            kx = [pts[4][0] for key, pts in draw(f / FPS, k, True).track if key == "roi"]
            off = float(kx[0] - W / 2) if kx else 9e9
            e.update(kind="volet du roi", king_center_offset_px=round(off, 1), ok_visual=abs(off) <= KING_V / FPS + 1)
        elif k == 6:
            before = float(block_mask(cl(7 / 8)).mean())
            e.update(kind="volet en blocs", blocks_done_at_f_minus_1=round(before, 3), complete_at_frame=True, ok_visual=before < 1.0)
        elif k == 4:
            e.update(kind="continuité d'ETO", ok_visual=True)
        else:
            win = {j: diffs[j] for j in range(max(1, f - 3), min(N, f + 4))}
            peak = max(win, key=win.get)
            e.update(kind="coupe franche", visual_peak_frame=peak, peak_offset_frames=peak - f, ok_visual=abs(peak - f) <= 1)
        e["ok"] = abs(c["err_ms"]) <= 16.67 and e["ok_visual"]
        sync.append(e)
    rep["sync"] = sync
    rep["sync_ok"] = all(s["ok"] for s in sync)
    # continuité d'ETO entre les plans 4 et 5 (≤ 2,5 % de la largeur)
    def eto_c(fi):
        i = shot_of(fi)
        for k, pts in draw(fi / FPS, i, True).track:
            if k == "ETO A01":
                return pts
    p4, p5 = eto_c(F[4] - 1), eto_c(F[4])
    tv4 = p4[0] + (p4[1] - p4[0]) * TV1[0] + (p4[3] - p4[0]) * TV1[1]
    tv5 = p5[0] + (p5[1] - p5[0]) * TV1[0] + (p5[3] - p5[0]) * TV1[1]
    dx = float(abs(tv4[0] - tv5[0]))
    rep["eto_continuite"] = dict(tv_plan4=[round(float(v), 1) for v in tv4], tv_plan5=[round(float(v), 1) for v in tv5],
                                 dx_px=round(dx, 1), dx_pct=round(100 * dx / W, 2), ok=dx <= 0.025 * W,
                                 echelle_plan4=round(float(np.linalg.norm(p4[1] - p4[0]) / 1086), 3),
                                 echelle_plan5=round(float(np.linalg.norm(p5[1] - p5[0]) / 1086), 3))
    # raccord de l'iris 1 -> 2
    rep["raccord_iris"] = dict(rayon_fin_plan1_px=round(R6 * s1_scale(*(lambda s: (s[1] - s[0], s[1] - s[0]))(span(0))), 1),
                               rayon_debut_plan2_px=round(R2 * 0.92 * (R6 * s1_scale(span(0)[1] - span(0)[0], span(0)[1] - span(0)[0]) / R2 / 0.92), 1))
    taps = [s["taps"] for s in stats]
    rep["flou"] = dict(images_floues=sum(1 for n in taps if n > 1), max_echantillons=max(taps),
                       fouets_min_echantillons=min([s["taps"] for s in stats if s["motion"] > 24] or [0]))
    rep["profils_vitesse"] = ["punch-in cubic-bezier(0.12,0.82,0.2,1) 1.28→1.0 (plans 1, 3, 8, 9 punch-out, 10 titre)",
                              "fouet sortant cubic-bezier(0.72,0.02,0.94,0.42) 9 images (plan 5) et 8 images (plan 7)",
                              "vitesse constante du roi 224 px/image (plans 3-4, 8-9)",
                              "zoom log accéléré de la traversée de l'arche 1.0 → 4.2 (plan 4)",
                              "dépassement amorti A·e^(-12t)·sin(2π·10t) (plans 5, 7, 10)",
                              "orbite cubic-bezier(0.32,0,0.22,1) (plans 1, 2, 5, 8)"]
    rep["transitions"] = [dict(de=SHOTS[k][0], vers=SHOTS[k + 1][0] if k < 9 else "noir", image=F[k + 1], type=TRANS[k]) for k in range(10)]
    return rep


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--music", required=True)
    p.add_argument("--beatmap", required=True)
    p.add_argument("--out", required=True, help="dossier de sortie")
    p.add_argument("--preview", default="", help="numéros d'image séparés par des virgules : JPEG seulement")
    p.add_argument("--no-blur", action="store_true")
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 2)
    a = p.parse_args()
    _init(a)
    os.makedirs(a.out, exist_ok=True)
    if a.preview:
        for s in a.preview.split(","):
            fi = int(s)
            m, c, d, st = render(fi)
            save_jpg(os.path.join(a.out, f"apercu_{fi:03d}.jpg"), np.frombuffer(m, np.uint8).reshape(H, W, 3))
            save_jpg(os.path.join(a.out, f"apercu_{fi:03d}_dbg.jpg"), np.frombuffer(d, np.uint8).reshape(H, W, 3))
            print(fi, st)
        return
    t0 = time.time()
    wav = os.path.join(a.out, "audio.wav")
    audio(a, wav)
    pipes = [ff_pipe(os.path.join(a.out, "pilote_V4_vhs.mp4"), wav), ff_pipe(os.path.join(a.out, "pilote_V4_propre.mp4"), wav),
             ff_pipe(os.path.join(a.out, "pilote_V4_debug.mp4"), wav, intra=True, crf=20)]
    stats, diffs, prev = [], [0.0], None
    with Pool(a.jobs, initializer=_init, initargs=(a,)) as pool:
        for fi, (m, c, d, st) in enumerate(pool.imap(render, range(N), chunksize=1)):
            for pp, buf in zip(pipes, (m, c, d)):
                pp.stdin.write(buf)
            stats.append(st)
            sm = cv2.resize(np.frombuffer(c, np.uint8).reshape(H, W, 3), (135, 240), interpolation=cv2.INTER_AREA).astype(np.float32)
            if prev is not None:
                diffs.append(float(np.abs(sm - prev).mean()))
            prev = sm
            if fi % 60 == 0:
                print(f"{fi}/{N} {time.time() - t0:.0f}s", flush=True)
    for pp in pipes:
        pp.stdin.close()
        pp.wait()
    os.remove(wav)
    # copie au quart de la vitesse (inspection)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(a.out, "pilote_V4_vhs.mp4"), "-filter_complex",
                    "[0:v]setpts=4*PTS[v];[0:a]atempo=0.5,atempo=0.5[a]", "-map", "[v]", "-map", "[a]", "-r", str(FPS),
                    "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                    os.path.join(a.out, "pilote_V4_vhs_x025.mp4")], check=True)
    rep = checks(a, stats, diffs)
    # planches : lisibilité (0,25 s dans chaque plan), volets du roi à t-2 / t / t+2
    save_jpg(os.path.join(a.out, "planche_lisibilite_0.25s.jpg"), sheet([frame_at(min(N - 1, F[k] + 15)) for k in range(10)], 5))
    save_jpg(os.path.join(a.out, "roi_volets_t-2_t_t+2.jpg"), sheet([frame_at(f) for k in (3, 8) for f in (F[k] - 2, F[k], F[k] + 2)], 3))
    save_jpg(os.path.join(a.out, "raccords_avant_apres.jpg"), sheet([frame_at(f) for k in range(1, 10) for f in (F[k] - 1, F[k])], 6))
    doc = dict(source=dict(music_start_s=C0, frames=N, fps=FPS, size=[W, H], note="musique et vidéos : usage perso, hors dépôt"),
               cues=CUES, shots=[dict(id=SHOTS[k][0], nom=SHOTS[k][1], debut=F[k], fin=(F[k + 1] if k < 9 else N),
                                      transition_sortie=TRANS[k]) for k in range(10)],
               fermeture=dict(image=F[10], beat=20), checks=rep, frames=stats, render_s=round(time.time() - t0, 1))
    json.dump(doc, open(os.path.join(a.out, "pilote_V4.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k not in ("transitions", "profils_vitesse")}, ensure_ascii=False, indent=1))


ARGS = None
if __name__ == "__main__":
    main()
