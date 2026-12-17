"""Scènes insérées dans la version finale (demande du propriétaire, 17 décembre 2026) :

1. INTRO — la vraie partie, ÉCHIQUIER ENTIER, en couleur : trois coups joués, puis le coup brillant
   (…Rxf3+!!, partie n° 22 de cup_stars.js) qui se pose SUR le premier temps (b0) ; badge « !! »,
   « BRILLIANT MOVE », passage au noir et blanc sur un temps, fouet vers la boucle.
2. LETTRES — E, N, O, S une par temps (attaques mesurées LET_T), en POLICE (Anton, pas les lettres
   dessinées A12), chacune arrive par son geste ; puis ENOS entier au centre sur le temps 24 : impact
   frames (aplats blanc / noir / rouge), voix « ENOS » et coup de feu (son mixé par version_finale.py).

Pièces de l'échiquier = jeu Vecteezy de l'application : seulement dans la vidéo, jamais redistribuées.
"""
import functools, json, math, os, sys

import numpy as np
import cv2
import chess
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "v2"))
sys.path.insert(0, os.path.join(HERE, ".."))
import engine as G                                      # noqa: E402
from engine import W, H                                 # noqa: E402
import pilote_v4 as PV                                  # noqa: E402  (lettrage, pose, courbes)

FPS = 60
MOB = os.path.join(G.ROOT, "android", "assets", "mobile")
FONT = PV.FONT
SUB_FONT = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
GAME, BRI = 22, 85                                      # partie de cup_stars.js, demi-coup brillant (…Rxf3+!!)
PRE_MOVES = ((82, 7.62), (83, 8.06), (84, 8.50))        # (demi-coup, début de la glissade, temps musique)
SLIDE = 0.20
LET_T = (23.0413, 23.6563, 24.3413, 25.0063)            # E N O S : attaques mesurées (temps 20 à 23)
VOICE_ATTACK = {"E": 0.025, "N": 0.017, "O": 0.020, "S": 0.021, "ENOS": 0.047}


# ---------------------------------------------------------------- échiquier
@functools.lru_cache(maxsize=None)
def board():
    import render_edit as R1
    src = open(os.path.join(MOB, "js", "cup_stars.js"), encoding="utf8").read()
    i = src.index("{ g: ") + 5
    j = src.index("] }", i) + 1
    g = json.loads(src[i:j])[GAME]
    bd = chess.Board()
    plies = []
    for p in range(2, len(g["raw"]), 3):
        f, t = R1.ALPHA.index(g["raw"][p]), R1.ALPHA.index(g["raw"][p + 1])
        mv = chess.Move(f, t)
        if bd.piece_type_at(f) == chess.PAWN and chess.square_rank(t) in (0, 7):
            mv = chess.Move(f, t, chess.QUEEN)
        plies.append(mv)
        bd.push(mv)
    return R1, R1.Board(plies, flip=g["w"] != "w")


def _key(p):
    return ("w" if p.color else "b") + p.symbol().lower()


@functools.lru_cache(maxsize=None)
def move_layers(n, mark=None):
    """Demi-coup n : plateau AVANT (pièce qui part retirée, pièce prise encore là), plateau APRÈS (pièce
    arrivée retirée), pièce qui bouge (calque), centres des cases de départ / arrivée (px du plateau)."""
    R1, B = board()
    mv = B.plies[n]
    pre = B.base(n).copy()
    post = B.base(n + 1, mark).copy()
    o = int(B.S * 0.015)
    for img, k, skip in ((pre, n, mv.from_square), (post, n + 1, mv.to_square)):
        for sq, p in B.pos[k].piece_map().items():
            if sq != skip:
                x, y = B.xy(sq)
                img.paste(B.pc[_key(p)], (x + o, y + o), B.pc[_key(p)])
    if mark == "bri":
        B.badge(post, mv.to_square, "!!", R1.BRI_D)
    piece = np.array(B.pc[_key(B.pos[n].piece_at(mv.from_square))])
    S = B.S
    (fx, fy), (tx, ty) = B.xy(mv.from_square), B.xy(mv.to_square)
    badge = None
    if mark == "bri":                                   # le badge seul, pour le faire « claquer »
        lay = Image.new("RGBA", post.size, (0, 0, 0, 0))
        B.badge(lay, mv.to_square, "!!", R1.BRI_D)
        badge = np.array(lay)
    return dict(pre=np.array(pre.convert("RGBA")), post=np.array(post.convert("RGBA")), piece=piece, S=S,
                f=(fx + S / 2 + o, fy + S / 2 + o), t=(tx + S / 2 + o, ty + S / 2 + o), badge=badge)


BW_ = 1000.0                                             # largeur de l'échiquier à l'écran (px) : il est vu EN ENTIER
BY_ = 860.0                                              # centre vertical de l'échiquier


def sc_board(ctx, tm, b0, b1, b2):
    """tm = temps musique. b0 = temps du coup brillant, b2 = fin de la scène (fouet vers la boucle)."""
    _, B = board()
    s = BW_ / (8 * B.S)
    Ht = b0
    beat = b1 - b0
    # caméra : léger avancement, punch au contact, puis poussée vers la case du coup, fouet de sortie
    pin = PV.logz(PV.PUNCH(PV.cl((tm - Ht) / 0.18)), 1.10, 1.0) if tm >= Ht else 1.0
    z = (1.0 + 0.035 * G.ramp(tm, 7.44, Ht, "inout")) * pin * (1 + 0.05 * G.EASE["inout"](PV.cl((tm - b1) / (b2 - b1))))
    w = PV.WHIP(PV.cl((tm - (b2 - 9 / FPS)) / (9 / FPS)))
    ctx.cam = (0.0, -420 * w, z, -6 * w)
    ctx.layers = []
    PV.bg(ctx, G.asset("D01"), 1.0, 0.4, 0.5, 0.5, key="D01 (fond)")
    ctx.poly([(0, 0), (W, 0), (W, H), (0, H)], (6, 6, 6), 0.55, key="voile")
    # quel coup est en cours ?
    cur, u, mark = None, 1.0, None
    if tm >= Ht - 0.30:
        cur, mark = BRI, "bri"
    else:
        for n, t0 in PRE_MOVES:
            if tm >= t0:
                cur, u = n, PV.cl((tm - t0) / SLIDE)
    if cur is None:                                      # position de départ (avant le premier coup montré)
        L = move_layers(PRE_MOVES[0][0])
        ctx.place(L["pre"], W / 2, BY_, s, 0, anchor=(0.5, 0.5), key="échiquier")
        ctx.place(L["piece"], W / 2 + (L["f"][0] - 4 * B.S) * s, BY_ + (L["f"][1] - 4 * B.S) * s, s, 0, key="pièce")
        _subtitle(ctx, tm)
        ctx.post.update(bw=0.0, vhs=0.30)
        return
    L = move_layers(cur, mark)
    if cur != BRI:
        e = G.EASE["snap"](u)
        img = L["pre"] if u < 1 else L["post"]
        ctx.place(img, W / 2, BY_, s, 0, anchor=(0.5, 0.5), key="échiquier")
        px = L["f"][0] + (L["t"][0] - L["f"][0]) * e
        py = L["f"][1] + (L["t"][1] - L["f"][1]) * e
        lift = 1 + 0.10 * math.sin(math.pi * u)
        ctx.place(L["piece"], W / 2 + (px - 4 * B.S) * s, BY_ + (py - 4 * B.S) * s - (lift - 1) * B.S * s, s * lift, 0, key="pièce")
        _subtitle(ctx, tm)
        ctx.post.update(bw=0.0, vhs=0.30)
        return
    # le coup brillant : soulevé (anticipation), fouet, contact SUR le temps, recul
    d = tm - Ht
    img = L["pre"] if d < 0 else L["post"]
    ctx.place(img, W / 2, BY_, s, 0, anchor=(0.5, 0.5), key="échiquier")
    k = G.keys(d, [(-0.30, 0.0, "anticipate"), (-0.13, 0.04, "whip"), (0.0, 1.0, "settle"), (0.1, 1.0, "linear")])
    lift = G.keys(d, [(-0.30, 1.0, "anticipate"), (-0.13, 1.16, "whip"), (-0.02, 1.12, "snap"), (0.0, 0.96, "settle"), (0.12, 1.0, "linear")])
    px = L["f"][0] + (L["t"][0] - L["f"][0]) * k
    py = L["f"][1] + (L["t"][1] - L["f"][1]) * k
    ctx.place(L["piece"], W / 2 + (px - 4 * B.S) * s, BY_ + (py - 4 * B.S) * s - (lift - 1) * B.S * s * 0.8, s * lift, 0, key="tour")
    if d >= 0:
        bs = 1.9 * (1 + PV.over(d, 0.35)) + 0.8 * (1 - PV.PUNCH(PV.cl(d / 0.12)))   # le « !! » claque (agrandi : lisible plateau entier)
        bx = W / 2 + (L["t"][0] + B.S * 0.36 - 4 * B.S) * s
        by = BY_ + (L["t"][1] - B.S * 0.36 - 4 * B.S) * s
        ctx.place(L["badge"], bx, by, s * bs, 0, anchor=((L["t"][0] + B.S * 0.36) / (8 * B.S), (L["t"][1] - B.S * 0.36) / (8 * B.S)), key="badge !!")
    if d >= 0.10:
        a = PV.cl((d - 0.10) / 0.16)
        y = BY_ + BW_ / 2 + 170 + 60 * (1 - G.EASE["settle"](a))
        ctx.place(PV.label("BRILLIANT MOVE", 118), W / 2, y, 1.0, 0, alpha=a, depth=0.6, key="BRILLIANT MOVE")
    # couleur jusqu'au contact, puis noir et blanc sur un temps (le rouge et le jaune restent)
    m = G.EASE["inout"](PV.cl((d - 0.05) / beat)) if d >= 0 else 0.0
    ctx.post.update(bw=m, vhs=0.30 + 0.70 * m, yellow=0.0, red=0.0)   # bois et cyan → vrai gris


def _subtitle(ctx, tm):
    if 7.47 <= tm < 8.45:
        ctx.text("[that was horrible]", W / 2, H * 0.86, SUB_FONT, 46, (243, 240, 231), 4, key="sous-titre")


# ---------------------------------------------------------------- lettres
@functools.lru_cache(maxsize=None)
def glyph(c, size=820):
    """Lettre en police Anton, blanc papier, liseré noir fin ; le O porte l'œil rouge d'E.N.O.S."""
    im = PV.label(c, size, 0, PV.PAPER).copy()
    if c == "O":
        h, w = im.shape[:2]
        cv2.circle(im, (w // 2, h // 2), int(w * 0.13), (217, 20, 36, 255), -1, cv2.LINE_AA)
        cv2.circle(im, (w // 2, h // 2), int(w * 0.05), (255, 120, 110, 255), -1, cv2.LINE_AA)
    return im


@functools.lru_cache(maxsize=None)
def word(size=430):
    """ENOS entier (lettres collées comme un logo), le O avec l'œil."""
    gl = [glyph(c, size) for c in "ENOS"]
    gap = int(size * 0.035)
    hh = max(g.shape[0] for g in gl)
    ww = sum(g.shape[1] for g in gl) + gap * 3
    out = np.zeros((hh, ww, 4), np.uint8)
    x = 0
    for g in gl:
        y = (hh - g.shape[0]) // 2
        a = g[..., 3:4].astype(np.float32) / 255
        roi = out[y:y + g.shape[0], x:x + g.shape[1]]
        roi[..., :3] = (g[..., :3] * a + roi[..., :3] * (1 - a)).astype(np.uint8)
        roi[..., 3] = np.maximum(roi[..., 3], g[..., 3])
        x += g.shape[1] + gap
    return out


@functools.lru_cache(maxsize=None)
def white_of(key):
    im = word() if key == "word" else glyph(key)
    w = im.copy()
    w[..., :3] = 255
    return w


def sc_letters(ctx, tm, Ht, t_end, flat=False):
    """E N O S une par temps, puis ENOS entier sur Ht (impact). flat=True : seulement la silhouette blanche
    du mot sur noir (masque des impact frames)."""
    ctx.layers = []
    te = LET_T
    sh = G.shake(tm, Ht, 18, 14, 10, seed=5, dur=0.4)
    pin = PV.logz(PV.PUNCH(PV.cl((tm - Ht) / 0.18)), 1.25, 1.0) if tm >= Ht else 1.0
    cur = max([k for k in range(4) if tm >= te[k] - 0.16] or [0])
    if tm < Ht:
        d = tm - te[cur]
        pin = PV.logz(PV.PUNCH(PV.cl(d / 0.16)), 1.22, 1.0) if d >= 0 else 1.0
    ctx.cam = (sh[0], sh[1], pin, sh[2])
    if flat:
        ctx.fill((0, 0, 0))
    else:
        # fond : l'œil d'E.N.O.S., très sombre, qui avance sur toute la séquence
        z = PV.logz(PV.cl((tm - te[0]) / (t_end - te[0])), 1.25, 1.9)
        ctx.place(G.asset("A06"), W / 2, H / 2, max(W / 1600, H / 1600) * z * 1.05, 0, alpha=1.0, anchor=PV.EYE6, depth=0.3, key="œil (fond)")
        ctx.poly([(0, 0), (W, 0), (W, H), (0, H)], (4, 4, 4), 0.62 if tm < Ht else 0.70, key="voile")
    if tm < Ht:                                          # une lettre à la fois, chacune par son geste
        c = "ENOS"[cur]
        g = glyph(c)
        d = tm - te[cur]
        s = H * 0.40 / g.shape[0]
        x, y, r = W / 2, H / 2, 0.0
        if cur == 0:     # E : arrive de la gauche
            x += G.keys(d, [(-0.16, -0.9 * W, "whip"), (0.0, 0.0, "settle"), (0.3, 0.0, "linear")])
            r = G.keys(d, [(-0.16, -9.0, "whip"), (0.0, 0.0, "settle")])
        elif cur == 1:   # N : tombe du haut
            y += G.keys(d, [(-0.16, -0.75 * H, "whip"), (0.0, 0.0, "settle"), (0.3, 0.0, "linear")])
        elif cur == 2:   # O : sort de l'iris (grandit depuis le centre)
            s *= G.keys(d, [(-0.16, 0.05, "anticipate"), (0.0, 1.18, "snap"), (0.18, 1.0, "settle")])
        else:            # S : balayage en diagonale
            x += G.keys(d, [(-0.16, 0.8 * W, "whip"), (0.0, 0.0, "settle"), (0.3, 0.0, "linear")])
            y += G.keys(d, [(-0.16, -0.35 * H, "whip"), (0.0, 0.0, "settle")])
            r = G.keys(d, [(-0.16, 14.0, "whip"), (0.0, 0.0, "settle")])
        if d >= 0:
            y += PV.over(d, 22)
        ctx.place(white_of(c) if flat else g, x, y, s, r, key="lettre " + c)
        ctx.post["crt"] = []
        return
    # ENOS entier : convergence sur le temps, vibration en chaîne
    wd = word()
    s = W * 0.86 / wd.shape[1]
    d = tm - Ht
    y = H / 2 + PV.over(d, 26) * (1 if int(d * 30) % 2 else -1)
    ctx.place(white_of("word") if flat else wd, W / 2, y, s, 0, key="ENOS (mot)")


def impact_frame(k, mask):
    """3 impact frames en aplats (le mot en négatif) : blanc / noir / rouge."""
    bg, fg = [((0.953, 0.941, 0.906), (0.03, 0.03, 0.03)), ((0.02, 0.02, 0.02), (0.953, 0.941, 0.906)),
              ((0.851, 0.078, 0.141), (0.02, 0.02, 0.02))][k]
    m = np.clip(mask.mean(2, keepdims=True) * 1.4, 0, 1)
    return (np.array(bg, np.float32) * (1 - m) + np.array(fg, np.float32) * m).astype(np.float32)
