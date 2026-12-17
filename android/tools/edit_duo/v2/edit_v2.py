#!/usr/bin/env python3
"""Edit E.N.O.S. × ETO — VERSION 2 (refonte : calques 2.5D, raccords causaux, vrai flou de mouvement).

V1 (android/tools/edit_duo/render_edit.py) reste intacte. Tout est déterministe : la musique est
mesurée (beatmap.py), chaque plan est une fonction du temps continu, le flou de mouvement vient de
sous-images recalculées pendant l'obturation.

    # carte des temps
    python3 android/tools/edit_duo/v2/beatmap.py MUSIQUE.mp3 OUT/beatmap.json
    # extrait test / master / comparatifs flou ON-OFF
    python3 android/tools/edit_duo/v2/edit_v2.py --music MUSIQUE.mp3 --beatmap OUT/beatmap.json --out OUT/v2.mp4 \
        [--gunshot COUP.mp3] [--fps 60] [--from 7.44 --to 26.6] [--preview t,t] [--no-blur] [--json OUT/]

Choix voulus par le propriétaire (conservés de V1) : départ sur « that was horrible », UN coup
brillant au début (échiquier en couleur, pièces Vecteezy uniquement dans la vidéo), lettres E N O S +
voix monstre UNE seule fois à la première cassure, ENOS entier = impact frame + coup de feu, aucun
boom ajouté sous la musique ; ensuite l'edit vit sur toute la musique en rappels transformés.
"""
import argparse, json, math, os, subprocess, sys, time, functools
for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")                 # un processus par cœur : pas de sur-souscription
from multiprocessing import Pool
import numpy as np
import cv2
import chess
cv2.setNumThreads(1)

sys.path.insert(0, os.path.dirname(__file__))
import engine as G
from engine import W, H, EASE, keys, ramp, shake, asset, part, outline, pad, Ctx

ROOT = G.ROOT
MOB = os.path.join(ROOT, "android", "assets", "mobile")
FONT_T = os.path.join(G.ART, "fonts", "Anton-Regular.ttf")
FONT_S = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"

# ================================================================ temps musicaux
BM = None
def load_beatmap(path):
    global BM
    BM = json.load(open(path))

def b(k):
    """Temps (s, musique) du temps n° k ; mesuré quand le kick est détecté, sinon grille ajustée."""
    beats = BM["beats"]
    i = int(math.floor(k))
    f = k - i
    if 0 <= i < len(beats) - 1:
        return beats[i]["t"] + f * (beats[i + 1]["t"] - beats[i]["t"])
    g = BM["grid"]
    return g["phase_s"] + (k + g["first_full_beat_k"]) * g["period_s"]

BEAT = 0.68768


# ================================================================ calques préparés
@functools.lru_cache(maxsize=None)
def L(name):
    """Calques nommés, préparés une fois (étalonnés, détourés, liserés modulés)."""
    if name == "enos":
        return outline(pad(asset("A02"), 12), 4)
    if name == "eto":
        return outline(pad(asset("A01"), 12), 4)
    if name in ("duo_enos", "duo_eto"):
        return outline(pad(part("A08", 0 if name == "duo_enos" else 1), 10), 4)
    if name in ("hand_l", "hand_r"):
        p = part("A09", 0 if name == "hand_l" else 1)
        return outline(pad(p, 8), 3)
    if name in ("planet_c", "planet_e"):          # damier (gauche) / circuits (droite)
        return outline(pad(part("A13", 1 if name == "planet_c" else 0), 8), 3)
    if name == "king":
        return outline(pad(part("A14", 0), 10), 4)
    if name == "crown":
        return outline(pad(part("A16", 0), 8), 3)
    if name == "tv_eto":
        return outline(pad(asset("A03"), 10), 4)
    if name == "tv_broken":
        return outline(pad(part("A15", 0), 10), 4)
    if name in "ENOS":
        lst, _ = G.comps("A12")
        boxes = [(x0, y0, i) for i, (x0, y0, x1, y1, z, li) in enumerate(lst[:4])]
        top = sorted([q for q in boxes if q[1] < 600], key=lambda q: q[0])
        bot = sorted([q for q in boxes if q[1] >= 600], key=lambda q: q[0])
        idx = {"E": top[0][2], "N": top[1][2], "O": bot[0][2], "S": bot[1][2]}[name]
        return outline(pad(part("A12", idx), 14), 5)
    raise KeyError(name)


@functools.lru_cache(maxsize=None)
def shards_broken():
    """Éclats déjà dessinés dans A15 (composantes 1..n) avec leur position dans l'image."""
    lst, _ = G.comps("A15")
    out = []
    for i in range(1, len(lst)):
        x0, y0, x1, y1, z, _ = lst[i]
        out.append((part("A15", i), (x0 + x1) / 2, (y0 + y1) / 2))
    return out


@functools.lru_cache(maxsize=None)
def glass_shards(n=22, seed=4):
    """Éclats procéduraux découpés dans l'écran INTACT d'ETO (A03) : triangles de Delaunay."""
    from scipy.spatial import Delaunay
    src = asset("A03")
    x0, y0, x1, y1 = 150, 90, 950, 800            # écran (mesuré sur le sourire / la dalle)
    r = np.random.default_rng(seed)
    cx, cy = 560, 470                              # point d'impact
    pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    for _ in range(n - 4):
        a = r.uniform(0, 2 * math.pi)
        d = r.uniform(0.05, 1.0) ** 0.7
        pts.append((cx + math.cos(a) * d * 430, cy + math.sin(a) * d * 380))
    pts = np.clip(np.array(pts), [x0, y0], [x1, y1])
    tri = Delaunay(pts)
    out = []
    for s in tri.simplices:
        P = pts[s]
        bx0, by0 = np.floor(P.min(0)).astype(int)
        bx1, by1 = np.ceil(P.max(0)).astype(int) + 1
        if (bx1 - bx0) < 8 or (by1 - by0) < 8:
            continue
        crop = src[by0:by1, bx0:bx1].copy()
        m = np.zeros(crop.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.round((P - [bx0, by0]) * 4).astype(np.int32)], 255, lineType=cv2.LINE_AA, shift=2)
        crop[..., 3] = np.minimum(crop[..., 3], m)
        # arête de verre : liseré clair sur un côté
        e = cv2.morphologyEx(m, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
        crop[..., :3] = np.maximum(crop[..., :3], (e[..., None] * 0.85).astype(np.uint8))
        c = P.mean(0)
        out.append((crop, float(c[0]), float(c[1]), float(r.uniform(-1, 1)), float(r.uniform(0.4, 1.8))))
    return out


@functools.lru_cache(maxsize=None)
def arch_tvs():
    """L'arche A04 découpée en téléviseurs (cellules de Voronoï autour des yeux rouges)."""
    from scipy import ndimage as nd
    a = asset("A04")
    raw = asset("A04", graded=False).astype(int)
    r, g, bb = raw[..., 0], raw[..., 1], raw[..., 2]
    red = (r > 130) & (r - np.maximum(g, bb) > 60) & (raw[..., 3] > 100)
    lab, n = nd.label(nd.binary_dilation(red, iterations=3))
    cen = nd.center_of_mass(red, lab, range(1, n + 1))
    sz = nd.sum(red, lab, range(1, n + 1))
    eyes = [(c[1], c[0]) for c, z in zip(cen, sz) if z > 30]
    hh, ww = a.shape[:2]
    yy, xx = np.mgrid[0:hh, 0:ww]
    d = np.stack([(xx - ex) ** 2 + (yy - ey) ** 2 for ex, ey in eyes])
    own = d.argmin(0)
    tvs = []
    for i, (ex, ey) in enumerate(eyes):
        m = (own == i) & (a[..., 3] > 0)
        ys, xs = np.where(m)
        if len(xs) < 50:
            continue
        x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        crop = a[y0:y1, x0:x1].copy()
        crop[..., 3] = np.where(m[y0:y1, x0:x1], crop[..., 3], 0)
        eye = np.zeros_like(crop)                 # halo de l'œil (allumage en cascade)
        rr = (r[y0:y1, x0:x1] > 120) & (r[y0:y1, x0:x1] - np.maximum(g[y0:y1, x0:x1], bb[y0:y1, x0:x1]) > 50)
        glow = cv2.GaussianBlur(rr.astype(np.float32), (0, 0), 5) * 2.2
        eye[..., 0], eye[..., 1], eye[..., 2] = 242, 45, 53
        eye[..., 3] = np.clip(glow * 255, 0, 255).astype(np.uint8)
        tvs.append(dict(img=crop, glow=eye, x0=int(x0), y0=int(y0), ex=float(ex), ey=float(ey), cx=(x0 + x1) / 2, cy=(y0 + y1) / 2))
    tvs.sort(key=lambda q: math.atan2(q["ey"] - 900, q["ex"] - 800))
    return tvs


@functools.lru_cache(maxsize=None)
def crowd_rows():
    """La foule A17 en trois rangées (bandes horizontales fondues) pour la parallaxe."""
    a = asset("A17")
    hh = a.shape[0]
    cuts = [0, int(hh * 0.52), int(hh * 0.72), hh]
    rows = []
    for i in range(3):
        y0, y1 = cuts[i], cuts[i + 1]
        f = 40
        crop = a[max(0, y0 - f):min(hh, y1 + f)].copy()
        al = np.ones(crop.shape[0], np.float32)
        top = y0 - max(0, y0 - f)
        if i > 0:
            al[:2 * top] = np.linspace(0, 1, 2 * top)
            al[:2 * top] = al[:2 * top]
        crop[..., 3] = (crop[..., 3] * al[:, None]).astype(np.uint8)
        rows.append((crop, max(0, y0 - f)))
    return rows


@functools.lru_cache(maxsize=None)
def iris_patch():
    """L'iris rouge d'E.N.O.S. (A06) en calque séparé, bord fondu : il bouge / s'ouvre seul."""
    a = asset("A06")
    cx, cy, R = 797, 774, 150
    crop = a[cy - R:cy + R, cx - R:cx + R].copy()
    yy, xx = np.mgrid[-R:R, -R:R]
    m = np.clip((R - np.hypot(xx, yy)) / 40, 0, 1)
    crop[..., 3] = (crop[..., 3] * m).astype(np.uint8)
    return crop


# ================================================================ échiquier (intro, en couleur)
@functools.lru_cache(maxsize=None)
def board_layers(ply):
    sys.path.insert(0, os.path.join(ROOT, "android", "tools", "edit_duo"))
    import render_edit as R1
    src = open(os.path.join(MOB, "js", "cup_stars.js"), encoding="utf8").read()
    i = src.index("{ g: ") + 5
    j = src.index("] }", i) + 1
    g = json.loads(src[i:j])[22]
    bd = chess.Board()
    plies = []
    for p in range(2, len(g["raw"]), 3):
        f, t = R1.ALPHA.index(g["raw"][p]), R1.ALPHA.index(g["raw"][p + 1])
        mv = chess.Move(f, t)
        if bd.piece_type_at(f) == chess.PAWN and chess.square_rank(t) in (0, 7):
            mv = chess.Move(f, t, chess.QUEEN)
        plies.append(mv)
        bd.push(mv)
    B = R1.Board(plies, flip=g["w"] != "w")
    mv = plies[ply]
    pre = B.base(ply).copy()
    post = B.base(ply + 1, "bri").copy()
    for img, n, skip in ((pre, ply, mv.from_square), (post, ply + 1, mv.to_square)):
        for sq, p in B.pos[n].piece_map().items():
            if sq == skip:
                continue
            x, y = B.xy(sq)
            k = ("w" if p.color else "b") + p.symbol().lower()
            o = int(B.S * 0.015)
            img.paste(B.pc[k], (x + o, y + o), B.pc[k])
    pc = B.pos[ply].piece_at(mv.from_square)
    piece = np.array(B.pc[("w" if pc.color else "b") + pc.symbol().lower()])
    B.badge(post, mv.to_square, "!!", R1.BRI_D)
    pre_a, post_a = np.array(pre.convert("RGBA")), np.array(post.convert("RGBA"))
    mono = post_a.copy()
    mono[..., :3] = G.grade(post_a[..., :3], keep_color=False)
    S = B.S
    fx, fy = B.xy(mv.from_square)
    tx, ty = B.xy(mv.to_square)
    return dict(pre=pre_a, post=post_a, mono=mono, piece=piece, S=S, f=(fx + S / 2, fy + S / 2), t=(tx + S / 2, ty + S / 2))


# ================================================================ outils de mise en scène
def hit_cam(t, Ht, dirx=1.0, k=1.0):
    """Courbe d'impact du cahier : (décalage x en px, facteur d'échelle) autour du hit Ht."""
    ks = [(-0.24, (0.0, 1.0), "anticipate"), (-0.09, (-0.035 * W * dirx, 0.94), "anticipate"),
          (-0.025, (-0.012 * W * dirx, 1.04), "snap"), (0.0, (0.0, 1.0 + 0.14 * k), "settle"),
          (0.06, (0.012 * W * dirx, 1.02), "settle"), (0.18, (0.0, 1.0), "settle"), (0.30, (0.0, 1.0), "linear")]
    d = t - Ht
    if d < -0.24 or d > 0.30:
        return 0.0, 1.0
    x, s = keys(d, ks)
    return x, 1 + (s - 1) * k


def whip(ctx, S, t):
    """Raccords de vitesse : sortie et entrée fouettées (même direction, même vitesse au cut)."""
    ox = oy = 0.0
    dur = 0.13
    d = S.get("out")
    if d and t > S["t1"] - dur:
        u = (t - (S["t1"] - dur)) / dur
        e = EASE["in"](u) * 0.42
        ox, oy = {"up": (0, e * H), "down": (0, -e * H), "left": (e * W, 0), "right": (-e * W, 0)}[d]
        ctx.post["shutter"] = 320
    d = S.get("in")
    if d and t < S["t0"] + dur:
        u = (t - S["t0"]) / dur
        e = (1 - EASE["out"](u)) * 0.42
        ix, iy = {"up": (0, -e * H), "down": (0, e * H), "left": (-e * W, 0), "right": (e * W, 0)}[d]
        ox, oy = ox + ix, oy + iy
        ctx.post["shutter"] = 320
    return ox, oy


def cam(ctx, tx=0.0, ty=0.0, z=1.0, rot=0.0):
    ctx.cam = (tx, ty, z, rot)


def light_shaft(ctx, x, w, alpha, key="shaft"):
    """Couloir de lumière (projecteur) : trapèze clair très doux."""
    if alpha <= 0:
        return
    pts = [(x - w * 0.18, 0), (x + w * 0.18, 0), (x + w * 0.5, H), (x - w * 0.5, H)]
    ctx.poly(pts, (232, 230, 223), alpha * 0.10, key=key)
    ctx.poly([(x - w * 0.08, 0), (x + w * 0.08, 0), (x + w * 0.25, H), (x - w * 0.25, H)], (243, 240, 231), alpha * 0.08, key=key + "2")


def shadow(ctx, x, y, w, h, alpha, key="sh"):
    """Ombre portée de contact (ellipse sombre, douce)."""
    if alpha <= 0 or ctx.dry:
        ctx.track.append((key, np.array([[x - w, y - h], [x + w, y + h]], np.float32)))
        return
    m = np.zeros((H, W), np.float32)
    cv2.ellipse(m, (int(x), int(y)), (max(1, int(w)), max(1, int(h))), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
    m = cv2.GaussianBlur(m, (0, 0), max(2, h * 0.5))
    ctx.canvas *= (1 - 0.75 * alpha * m)[..., None]


# ================================================================ scènes
# Chaque scène : fn(ctx, t, S) ; S = plan (t0, t1, H = hit, p = paramètres, in/out = raccords)

def sc_door(ctx, t, S):
    """A. Hook : la porte lumineuse, la silhouette ; « [that was horrible] »."""
    u = ramp(t, S["t0"], S["t1"], "settle")
    cam(ctx, 0, 0, 1.0 + 0.10 * u)
    ctx.cover(asset("A05"), zoom=1.04, cx=0.5, cy=0.52, depth=0.6, key="door")
    ctx.cover(asset("A05"), zoom=1.04, cx=0.5, cy=0.52, depth=1.0, key="door_fg", alpha=0.0)
    if t > S["t0"] + 0.03:
        ctx.text("[that was horrible]", W / 2, H * 0.83, FONT_S, 46, (243, 240, 231), 4, key="sub")


def sc_board(ctx, t, S):
    """Le coup brillant : la tour quitte f1, fouette jusqu'en f3 sur le kick ; la carte passe au noir et blanc."""
    Bd = board_layers(S["p"]["ply"])
    Ht = S["H"]
    SQ = Bd["S"]
    s = W / (3.6 * SQ)
    fx, fy = Bd["t"]
    Y0 = fy * s - 100                              # jamais le bord du plateau dans le cadre
    hx, sc = hit_cam(t, Ht, 1.0, 1.0)
    ox, oy = whip(ctx, S, t)
    z = 1.0 + 0.06 * ramp(t, S["t0"], Ht, "in") + 0.05 * ramp(t, Ht, S["t1"], "settle")
    cam(ctx, -hx - ox, -oy, z * sc)
    # plateau : couleur avant le choc, monochrome après (basculement en 1 temps)
    img = Bd["pre"] if t < Ht else Bd["post"]
    ctx.place(img, W / 2, Y0, s, 0, anchor=(fx / img.shape[1], fy / img.shape[0]), key="board")
    ctx.post["bw"] = 0.0 if t < Ht else ramp(t, Ht + 0.05, Ht + BEAT, "inout")   # couleur jusqu'au choc
    ctx.post["vhs"] = 0.35 if t < Ht else 1.0
    if t >= Ht:
        m = ramp(t, Ht + 0.05, Ht + BEAT, "inout")
        ctx.place(Bd["mono"], W / 2, Y0, s, 0, alpha=m, anchor=(fx / img.shape[1], fy / img.shape[0]), key="board_m")
    # la tour : anticipation (soulevée), fouet, contact au kick, recul
    px, py = Bd["f"]
    qx, qy = Bd["t"]
    u = keys(t - Ht, [(-0.30, 0.0, "anticipate"), (-0.13, 0.04, "whip"), (0.0, 1.0, "settle"), (0.1, 1.0, "linear")])
    lift = keys(t - Ht, [(-0.30, 1.0, "anticipate"), (-0.13, 1.14, "whip"), (-0.02, 1.10, "snap"), (0.0, 0.96, "settle"), (0.12, 1.0, "linear")])
    X = W / 2 + (px + (qx - px) * u - fx) * s
    Y = Y0 + (py + (qy - py) * u - fy) * s - (lift - 1) * SQ * s * 0.8
    ctx.place(Bd["piece"], X, Y, s * lift, 0, depth=1.0, key="rook")
    if t >= Ht + 0.12:
        a = ramp(t, Ht + 0.12, Ht + 0.32, "settle")
        yv = H * 0.80 + 60 * (1 - a)
        ctx.text("BRILLIANT MOVE", W / 2, yv, FONT_T, 118, (232, 230, 223), 7, alpha=a, key="bm")


def sc_corridor(ctx, t, S):
    """B. Le couloir de serveurs : la caméra avance, E.N.O.S. grandit plus vite que le décor (parallaxe)."""
    u = ramp(t, S["t0"], S["t1"], S["p"].get("curve", "in"))
    ox, oy = whip(ctx, S, t)
    hx, sc = hit_cam(t, (S.get("H") or -9), S["p"].get("dir", 1), 0.6)
    cam(ctx, -hx - ox, -oy, sc)
    ctx.cover(asset("A10"), zoom=1.05 + 0.55 * u, cx=0.5, cy=0.47, depth=0.5, key="corr")
    s0, s1 = S["p"].get("s", (0.28, 1.15))
    s = s0 + (s1 - s0) * u ** 1.6
    y = H * (0.62 + 0.08 * u)
    shadow(ctx, W / 2, y + 0.47 * L("enos").shape[0] * s, 0.22 * W * s, 18 * s, 0.6, key="csh")
    ctx.place(L("enos"), W / 2, y, s, 0.6 * math.sin(t * 1.3), depth=1.0, key="enos")


def sc_eye(ctx, t, S):
    """L'œil d'E.N.O.S. en macro : l'iris (calque séparé) se déplace de quelques px et pompe sur l'accent."""
    p = S["p"]
    u = ramp(t, S["t0"], S["t1"], "inout")
    ox, oy = whip(ctx, S, t)
    hx, sc = hit_cam(t, (S.get("H") or -9), 1, 0.5)
    cam(ctx, -hx - ox, -oy, sc * (1 + p.get("push", 0.12) * u))
    z = p.get("zoom", 1.25)
    ctx.cover(asset("A06"), zoom=z, cx=797 / 1600, cy=774 / 1600, depth=0.9, key="eyebg")
    ip = iris_patch()
    base = max(W / 1600, H / 1600) * z
    acc = p.get("acc", [])
    k = 1.0
    for ta in acc:
        k *= keys(t - ta, [(-0.12, 1.0, "anticipate"), (0.0, 0.9, "snap"), (0.08, 1.1, "settle"), (0.3, 1.0, "linear")])
    jx = 6 * math.sin(t * 2.1 + 1) + p.get("look", (0, 0))[0] * ramp(t, S["t0"], S["t1"], "settle")
    jy = 4 * math.sin(t * 1.7) + p.get("look", (0, 0))[1] * ramp(t, S["t0"], S["t1"], "settle")
    ctx.place(ip, W / 2 + jx, H / 2 + jy, base * k, 0, depth=0.9, key="iris")
    if p.get("blades"):
        blades(ctx, t, p["blades"])


def blades(ctx, t, bl):
    """Diaphragme mécanique : 9 lames qui tournent et se ferment / s'ouvrent autour de l'iris."""
    t0, t1, mode = bl
    u = ramp(t, t0, t1, "whip" if mode == "close" else "settle")
    c = u if mode == "close" else 1 - u
    if c <= 0.001:
        return
    cx, cy = W / 2, H / 2
    R = 1500
    n = 9
    for i in range(n):
        a0 = 2 * math.pi * i / n + c * 0.9
        r_in = (1 - c) * 760
        p1 = (cx + math.cos(a0) * R, cy + math.sin(a0) * R)
        p2 = (cx + math.cos(a0 + 2 * math.pi / n * 1.25) * R, cy + math.sin(a0 + 2 * math.pi / n * 1.25) * R)
        p3 = (cx + math.cos(a0 + 0.9) * r_in, cy + math.sin(a0 + 0.9) * r_in)
        p4 = (cx + math.cos(a0 + 0.15) * r_in * 0.6, cy + math.sin(a0 + 0.15) * r_in * 0.6)
        shade = 18 + 10 * (i % 3)
        ctx.poly([p1, p2, p3, p4], (shade, shade, shade + 1), 1.0, key=f"blade{i}")
        ctx.poly([p3, p4, (p4[0] + 3, p4[1] + 3), (p3[0] + 3, p3[1] + 3)], (120, 118, 112), 0.9, key=f"bladee{i}")


def sc_arch(ctx, t, S):
    """L'arche d'écrans : téléviseurs séparés, allumage en cascade, la caméra longe puis traverse un écran (portail vers ETO)."""
    p = S["p"]
    tvs = arch_tvs()
    A = asset("A04")
    ah, aw = A.shape[:2]
    Ht = S.get("H") or S["t1"]
    portal = p.get("portal", True)
    ox, oy = whip(ctx, S, t)
    # cible : l'écran du haut (œil le plus haut)
    tgt = min(range(len(tvs)), key=lambda i: tvs[i]["ey"]) if portal else None
    # caméra : approche lente, longe l'arche, puis poussée accélérée dans l'écran
    base = W / aw * p.get("scale", 1.05)
    if portal:
        z = keys(t - Ht, [(S["t0"] - Ht, 1.0, "inout"), (-0.24, 1.18, "anticipate"), (-0.11, 1.9, "whip"), (-0.07, 3.6, "whip"), (0.0, 11.5, "linear")])
    else:
        z = 1.0 + 0.35 * ramp(t, S["t0"], S["t1"], "inout")
    fx, fy = (tvs[tgt]["ex"], tvs[tgt]["ey"] - 8) if portal else (aw / 2, ah * 0.55)
    pan = p.get("pan", 0.0) * (1 - ramp(t, S["t0"], Ht - 0.24, "inout"))
    ctx.fill((6, 6, 6))
    ctx.cover(asset(p.get("bg", "A10")), zoom=1.1 + 0.3 * (z - 1) * 0.12, cx=0.5, cy=0.5, depth=0.25, key="archbg")
    X0 = W / 2 + pan * W
    Y0 = H * 0.42
    # projection d'un point de l'arche vers l'écran : zoom autour du point focal
    def proj(x, y, zz):
        return X0 + (x - fx) * base * zz, Y0 + (y - fy) * base * zz
    act0 = p.get("act", S["t0"] + 0.1)
    screen_quad = None
    for i, tv in enumerate(tvs):
        # zoom par profondeur : les écrans proches du bord du cadre (« latéraux ») passent plus vite
        lat = abs(tv["ex"] - fx) / aw
        zz = z * (1 + (z - 1) * 0.08 * lat)
        X, Y = proj(tv["x0"], tv["y0"], zz)
        piv = 0.0                                   # les téléviseurs ne bougent jamais d'eux-mêmes
        img = tv["img"]
        if portal and i == tgt and t > Ht - 0.26:
            img = holed(i)
            sx, sy = proj(tv["ex"] - 82, tv["ey"] - 62, zz)
            ex_, ey_ = proj(tv["ex"] + 82, tv["ey"] + 48, zz)
            screen_quad = (sx, sy, ex_, ey_)
            # à travers l'écran : le signal d'ETO (A07) occupe la dalle
            m = np.zeros((H, W), np.float32)
            if not ctx.dry:
                cv2.rectangle(m, (int(sx), int(sy)), (int(ex_), int(ey_)), 1.0, -1)
            sw = max(1.0, ex_ - sx)
            a7 = asset("A07")
            ctx.place(a7, (sx + ex_) / 2, (sy + ey_) / 2, sw / 1600 * 1.25, 0, mask=m if not ctx.dry else None, key="portal")
        ctx.place(img, X, Y, base * zz, piv, anchor=(0, 0), key=f"tv{i}")
        # allumage en cascade (25–45 ms d'un écran à l'autre)
        on = ramp(t, act0 + 0.035 * i, act0 + 0.035 * i + 0.12, "snap")
        fl = 0.55 + 0.45 * math.sin(t * 9 + i * 1.7) ** 2
        if on > 0 and not (portal and i == tgt and t > Ht - 0.26):
            ctx.place(tv["glow"], X, Y, base * zz, piv, alpha=on * fl * 0.85, anchor=(0, 0), key=f"g{i}")
    if screen_quad:
        sx, sy, ex_, ey_ = screen_quad
        ctx.post.setdefault("crt", []).append((sx, sy, ex_, ey_, 0.10))


@functools.lru_cache(maxsize=None)
def holed(i):
    tv = arch_tvs()[i]
    img = tv["img"].copy()
    x0, y0 = int(tv["ex"] - 82 - tv["x0"]), int(tv["ey"] - 62 - tv["y0"])
    x1, y1 = int(tv["ex"] + 82 - tv["x0"]), int(tv["ey"] + 48 - tv["y0"])
    img[max(0, y0):y1, max(0, x0):x1, 3] = 0
    return img


def sc_eto_signal(ctx, t, S):
    """ETO sort du signal : macro du sourire, phosphore qui respire, roulement d'image, pixels qui changent sur l'accent."""
    p = S["p"]
    u = ramp(t, S["t0"], S["t1"], "settle")
    ox, oy = whip(ctx, S, t)
    z0, z1 = p.get("z", (2.6, 1.35))
    z = z0 + (z1 - z0) * u
    cam(ctx, -ox, -oy, 1.0, p.get("tilt", 0) * math.sin(t * 1.4))
    ctx.fill((6, 6, 6))
    ctx.cover(asset("A07"), zoom=z, cx=0.52, cy=0.50, key="a07")
    ctx.post.setdefault("crt", []).append((0, 0, W, H, 0.09))
    ctx.post["phos"] = 0.06 + 0.06 * math.sin(t * 13.0) ** 2
    ctx.post["roll"] = (t * 0.45) % 1.0
    for ta in p.get("blink", []):
        if 0 <= t - ta < 0.06:
            ctx.post["blink"] = 1


def sc_figure(ctx, t, S):
    """Plein pied / buste d'un personnage dans un décor, contre-plongée, ombre de contact, parallaxe."""
    p = S["p"]
    who = p["who"]
    u = ramp(t, S["t0"], S["t1"], p.get("curve", "inout"))
    ox, oy = whip(ctx, S, t)
    hx, sc = hit_cam(t, (S.get("H") or -9), p.get("dir", 1), 0.7)
    cam(ctx, -hx - ox - p.get("drift", 40) * u, -oy, sc * (1 + p.get("push", 0.08) * u))
    ctx.cover(asset(p.get("bg", "A11")), zoom=p.get("bgz", 1.15), cx=0.5, cy=p.get("bgy", 0.55), depth=0.35, key="bg")
    if p.get("shaft"):
        light_shaft(ctx, W / 2, W * 1.1, ramp(t, S["t0"], S["t0"] + 0.6, "settle"))
    img = L(who)
    s = p.get("s", 1.0) * H / img.shape[0]
    y = H * p.get("y", 0.56)
    tilt = 0.0                                      # tête-télé fixe : seule la caméra bouge
    shadow(ctx, W / 2 + p.get("x", 0), y + img.shape[0] * s * 0.47, img.shape[1] * s * 0.32, 22, 0.7, key="fsh")
    ctx.place(img, W / 2 + p.get("x", 0), y, s, tilt, anchor=(0.5, 0.5), key="fig")
    if who == "eto":
        ctx.post["phos"] = 0.05 + 0.05 * math.sin(t * 11) ** 2


def sc_duo(ctx, t, S):
    """Plan duo : E.N.O.S. fixe et dominant, ETO légèrement incliné ; sol en perspective ; lumière qui s'ouvre."""
    p = S["p"]
    u = ramp(t, S["t0"], S["t1"], "inout")
    ox, oy = whip(ctx, S, t)
    hx, sc = hit_cam(t, (S.get("H") or -9), 1, 0.6)
    cam(ctx, -hx - ox + 30 * (u - 0.5), -oy, sc * (1 + p.get("push", 0.06) * u))
    ctx.cover(asset(p.get("bg", "A11")), zoom=1.2, cx=0.5, cy=0.6, depth=0.35, key="bg")
    if p.get("crowd"):
        rows = crowd_rows()
        crop, y0 = rows[2]
        ctx.place(crop, W / 2 + 60 * (u - 0.5), H * 0.98, W / crop.shape[1] * 1.25, 0, anchor=(0.5, 1.0), depth=1.4, key="cfg", alpha=0.95)
    light_shaft(ctx, W / 2, W * 1.2, p.get("light", 1.0) * ramp(t, S["t0"], S["t0"] + 0.5, "settle"))
    reveal = p.get("reveal")
    s = H * p.get("s", 0.78) / L("duo_enos").shape[0]
    y = H * p.get("y", 0.55)
    gap = W * p.get("gap", 0.24)
    a1 = 1.0 if not reveal else ramp(t, reveal[0] - 0.12, reveal[0], "snap")
    a2 = 1.0 if not reveal else ramp(t, reveal[1] - 0.12, reveal[1], "snap")
    for img, x, a, k, tl in ((L("duo_enos"), W / 2 - gap, a1, "de", 0.0), (L("duo_eto"), W / 2 + gap, a2, "dt", 0.0)):
        shadow(ctx, x, y + img.shape[0] * s * 0.48, img.shape[1] * s * 0.35, 20, 0.7 * a, key=k + "s")
        dy = (1 - a) * 80
        ctx.place(img, x, y + dy, s, tl, alpha=a, key=k)


def sc_hands(ctx, t, S):
    """Mains → CRT : approche anticipée, contact au kick, l'écran d'ETO se brise RÉELLEMENT (éclats animés)."""
    p = S["p"]
    Ht = S["H"]
    ox, oy = whip(ctx, S, t)
    vert = p.get("vertical", False)
    sh = shake(t, Ht, 18, 15, 10, seed=3)
    zpush = 1 + 0.03 * ramp(t, Ht - 0.14, Ht, "in")
    cam(ctx, -ox + sh[0], -oy + sh[1], zpush * p.get("z", 1.0), sh[2] + (90 if vert else 0) * 0)
    ctx.cover(asset(p.get("bg", "A10")), zoom=1.15, cx=0.5, cy=0.5, depth=0.3, key="bg")
    cx, cy = W / 2, H * 0.47
    # le téléviseur en profondeur : intact jusqu'au contact, puis cassé (recul 8–20 px)
    tvs = 0.62 * p.get("tvs", 1.0)
    rec = 0.0                                       # la TV reste immobile : seuls les mains et les éclats bougent
    if t < Ht:
        img = L("tv_eto")
        ctx.place(img, cx, cy, tvs, 0, depth=0.7, key="tv")
        ctx.post.setdefault("crt", []).append((cx - 260, cy - 230, cx + 220, cy + 170, 0.08))
    else:
        img = L("tv_broken")
        ctx.place(img, cx + rec * 0.4, cy - rec * 0.2, tvs * 0.98 / (1 + rec * 0.001), 0, depth=0.7, key="tv")
    # les mains : écart de 0,7 W à 0 en accélérant ; contact au hit ; recul après
    gap = keys(t - Ht, [(S["t0"] - Ht, 0.70, "inout"), (-0.31, 0.62, "anticipate"), (-0.14, 0.12, "whip"), (-0.04, 0.025, "snap"), (0.0, 0.0, "settle"), (0.12, 0.05, "settle"), (0.5, 0.09, "linear")])
    hs = W * 0.44 / L("hand_l").shape[1] * p.get("hs", 1.0)
    hl, hr = L("hand_l"), L("hand_r")
    yl = cy + 40
    ctx.place(hl, cx - gap * W / 2, yl, hs, -2 + 2 * ramp(t, Ht - 0.3, Ht, "in"), anchor=(0.97, 0.45), depth=1.2, key="hl")
    ctx.place(hr, cx + gap * W / 2, yl + 6, hs, 2 - 2 * ramp(t, Ht - 0.3, Ht, "in"), anchor=(0.03, 0.42), depth=1.2, key="hr")
    # éclats : partent du point d'impact, vitesse selon la profondeur, traînée exp(-3t), gravité
    if t >= Ht:
        d = t - Ht
        sh_list = glass_shards()
        for i, (img, sx, sy, sp, depth) in enumerate(sh_list):
            vx = (sx - 560) / 430
            vy = (sy - 470) / 380
            n = math.hypot(vx, vy) + 0.15
            v = (150 + 750 * min(1, n)) * (0.6 + 0.5 * depth)
            dist = v * (1 - math.exp(-3 * d)) / 3
            X = cx + (sx - 560) * tvs * 1.0 + vx / n * dist
            Y = cy + (sy - 470 - 600 * 0 + 0) * tvs + vy / n * dist + 0.5 * 800 * d * d
            sc_ = tvs * (1 + 0.9 * depth * d)
            ctx.place(img, X, Y, sc_, sp * 300 * d, depth=0.7 + 0.6 * depth, key=f"sh{i}")
        for i, (img, sx, sy) in enumerate(shards_broken()):
            vx, vy = sx - 800, sy - 540
            n = math.hypot(vx, vy) + 1
            dist = 520 * (1 - math.exp(-3 * d)) / 3
            ctx.place(img, cx + (sx - 800) * tvs + vx / n * dist, cy + (sy - 540) * tvs + vy / n * dist + 400 * d * d, tvs * 1.2, 200 * d * (1 if i % 2 else -1), depth=1.3, key=f"sb{i}")
        # un éclat proche traverse l'objectif (occlusion → plan suivant)
        if p.get("near", True) and d > 0.05:
            big = glass_shards()[3][0]
            k = ramp(t, Ht + 0.05, S["t1"], "in")
            ctx.place(big, cx + 120 - 300 * k, cy - 80 + 200 * k, 0.6 + 9.0 * k ** 2, -40 + 160 * k, alpha=min(1, 0.4 + k), depth=1.75, key="near")
        # contraste local au contact (1–2 images, pas de flash plein cadre)
        if d < 2.5 / 60:
            ctx.post["local_inv"] = (cx, yl, 70)


def sc_planets(ctx, t, S):
    """Planètes → horizon → échiquier : orbite discrète, une planète occulte le cadre et révèle le sol."""
    p = S["p"]
    Ht = S["H"]
    ox, oy = whip(ctx, S, t)
    cam(ctx, -ox, -oy, 1.0)
    u = ramp(t, S["t0"], S["t1"], "inout")
    ctx.fill((6, 6, 6))
    ctx.cover(asset("A17"), zoom=1.3, cx=0.5, cy=0.3, depth=0.15, key="bg", alpha=0.35)
    a = 0.9 * (t - S["t0"])
    pc, pe = L("planet_c"), L("planet_e")
    s0 = W * 0.42 / pc.shape[1]
    # planète « circuits » à l'arrière, orbite opposée
    ctx.place(pe, W / 2 + 230 * math.cos(a + 2.5), H * 0.36 + 70 * math.sin(a + 2.5), s0 * 0.75, 8 * u, depth=0.6, key="pe")
    # planète « damier » devant : elle vient vers la caméra et couvre l'image
    gro = keys(t - Ht, [(S["t0"] - Ht, 1.0, "inout"), (-0.30, 1.2, "anticipate"), (-0.06, 6.5, "whip"), (0.0, 9.0, "linear")])
    ctx.place(pc, W / 2 - 180 * math.cos(a) * (1 / gro), H * 0.55 + 60 * math.sin(a) / gro, s0 * gro, -10 * u, depth=1.0, key="pc")
    if t >= Ht:                                   # sur l'attaque : la planète EST devenue le sol (bascule nette)
        k = ramp(t, Ht, S["t1"], "settle")
        ctx.cover(asset("A11"), zoom=1.45 - 0.20 * k, cx=0.5, cy=0.7, depth=0.4, key="floor")   # finit au cadrage du plan du roi


def sc_king(ctx, t, S):
    """Roi monolithe : contre-plongée, il monte du bas, impact sur le sol au kick, ombre attachée, le sol recule."""
    p = S["p"]
    Ht = S["H"]
    ox, oy = whip(ctx, S, t)
    sh = shake(t, Ht, 20, 14, 9, seed=7)
    tilt = ramp(t, Ht + 0.1, S["t1"], "inout") * p.get("tilt", 0.0)
    cam(ctx, -ox + sh[0], -oy + sh[1] + tilt * H, 1.0 + 0.05 * ramp(t, S["t0"], S["t1"], "inout"), sh[2])
    ctx.cover(asset("A11"), zoom=1.25 + 0.15 * ramp(t, S["t0"], S["t1"], "inout"), cx=0.5, cy=0.7, depth=0.4, key="floor")
    k = L("king")
    s = H * p.get("s", 0.86) / k.shape[0]
    ybot = keys(t - Ht, [(S["t0"] - Ht, H * 1.75, "inout"), (-0.30, H * 1.45, "anticipate"), (0.0, H * 0.93, "snap"), (0.06, H * 0.95, "settle"), (0.25, H * 0.94, "settle")])
    shadow(ctx, W / 2, H * 0.93, W * 0.34, 34, 0.85 * ramp(t, Ht - 0.3, Ht, "in"), key="ksh")
    ctx.place(k, W / 2 + p.get("x", 0), ybot, s, p.get("rot", 0.0), anchor=(0.5, 0.985), depth=1.0, key="king")
    if 0 <= t - Ht < 0.05:
        ctx.post["local_inv"] = (W / 2, H * 0.93, 90)


def sc_crown(ctx, t, S):
    """Couronne câblée : son ombre arrive avant elle, elle descend en orbitant sur la tête d'E.N.O.S."""
    p = S["p"]
    Ht = S["H"]
    ox, oy = whip(ctx, S, t)
    hx, sc = hit_cam(t, Ht, 1, 0.4)
    cam(ctx, -hx - ox, -oy, sc * (1 + 0.04 * ramp(t, S["t0"], S["t1"], "inout")))
    ctx.cover(asset(p.get("bg", "A05")), zoom=1.3, cx=0.5, cy=0.45, depth=0.3, key="bg")
    who = p.get("who", "enos")
    img = L(who)
    s = H * 1.55 / img.shape[0]
    head_y = H * 0.36
    ctx.place(img, W / 2, head_y, s, 0.4 * math.sin(t), anchor=(0.5, 0.13), depth=1.0, key="bust")
    cr = L("crown")
    cs = W * 0.62 / cr.shape[1]
    y = keys(t - Ht, [(S["t0"] - Ht, -H * 0.25, "inout"), (-0.24, head_y - 520, "anticipate"), (0.0, head_y - 205, "snap"), (0.08, head_y - 215, "settle"), (0.3, head_y - 212, "settle")])
    rot = 6 * math.sin((t - S["t0"]) * 2.4) * (1 - ramp(t, Ht, Ht + 0.4, "settle"))
    sha = ramp(t, Ht - 0.45, Ht - 0.05, "in")
    shadow(ctx, W / 2, head_y - 150, W * 0.2, 30, 0.6 * sha, key="crsh")
    ctx.place(cr, W / 2 + 14 * math.sin((t - S["t0"]) * 3.1), y, cs * (1 + 0.02 * math.sin(t * 5)), rot, depth=1.1, key="crown")


def sc_crowd(ctx, t, S):
    """Foule de téléviseurs : trois rangées en parallaxe, travelling, allumage des écrans en vagues, couloir de lumière."""
    p = S["p"]
    u = ramp(t, S["t0"], S["t1"], p.get("curve", "inout"))
    ox, oy = whip(ctx, S, t)
    cam(ctx, -ox + p.get("travel", 90) * (u - 0.5), -oy, 1.0 + p.get("push", 0.10) * u)
    ctx.fill((6, 6, 6))
    rows = crowd_rows()
    full = asset("A17")
    s = max(W / full.shape[1], H / full.shape[0]) * 1.08
    for i, (crop, y0) in enumerate(rows):
        depth = (0.35, 0.8, 1.35)[i]
        ctx.place(crop, W / 2, (y0 - full.shape[0] / 2) * s + H / 2, s * (1 + 0.04 * i), 0, anchor=(0.5, 0.0), depth=depth, key=f"row{i}")
    light_shaft(ctx, W / 2, W * 0.8, p.get("light", 0.0) * ramp(t, S["t0"], S["t1"], "in"))
    ctx.post["wave"] = (t * 1.7) % 1.0


def sc_letters(ctx, t, S):
    """C + D. Le diaphragme se ferme sur l'iris, les lettres E N O S arrivent chacune par son geste, puis
    convergent en un seul mot sur le drop : impact frame + coup de feu, ENOS lisible et vibrant."""
    p = S["p"]
    Ht = S["H"]
    te, tn, to, ts = p["lt"]
    hx, sc = hit_cam(t, Ht, 1.0, 0.9)
    sh = shake(t, Ht, 16, 14, 10, seed=5)
    cam(ctx, -hx + sh[0], sh[1], sc, sh[2])
    # fond : l'œil (macro), puis le tunnel du diaphragme
    dim = 1.0 if t < te - 0.02 else 0.30
    ctx.cover(asset("A06"), zoom=1.25 + 0.6 * ramp(t, S["t0"], te, "in") + 0.4 * ramp(t, te, Ht, "inout"), cx=797 / 1600, cy=774 / 1600, depth=0.4, key="eye", alpha=dim)
    if t < te - 0.02:
        blades(ctx, t, (S["t0"] + 0.05, te - 0.02, "close"))
    if t >= te - 0.02 and t < te + 0.3:
        blades(ctx, t, (te - 0.02, te + 0.3, "open"))          # le diaphragme se rouvre : tunnel vers la lettre
    if getattr(ctx, "only_letters", False):
        ctx.fill((0, 0, 0))
    hs = H * 0.24                                              # hauteur d'une lettre isolée
    final_h = None
    E_, N_, O_, S_ = (L(c) for c in "ENOS")
    word = [E_, N_, O_, S_]
    ov = 0.06
    tw = sum(im.shape[1] / im.shape[0] for im in word) - ov * 3
    fh = min(H * 0.18, W * 0.80 / tw)
    # positions finales du mot
    xs = []
    x = (W - tw * fh) / 2
    for im in word:
        w_ = im.shape[1] / im.shape[0] * fh
        xs.append(x + w_ / 2)
        x += w_ - ov * fh
    yw = H * 0.50
    # positions « éclatées » (avant convergence)
    spread = [(W * 0.30, H * 0.30), (W * 0.70, H * 0.36), (W * 0.36, H * 0.64), (W * 0.68, H * 0.70)]
    conv = keys(t - Ht, [(-0.24, 0.0, "anticipate"), (-0.09, -0.06, "whip"), (0.0, 1.0, "settle"), (0.2, 1.0, "linear")])
    for j, (im, tt) in enumerate(zip(word, (te, tn, to, ts))):
        if t < tt - 0.2:
            continue
        sx, sy = spread[j]
        s_iso = hs / im.shape[0]
        s_fin = fh / im.shape[0]
        d = t - tt
        if j == 0:      # E : de la gauche, -0,32 W, rotation -7° -> 0
            x = sx + keys(d, [(-0.2, -0.32 * W - 400, "whip"), (0.0, 0.0, "settle"), (0.25, 0.0, "linear")])
            y, r, k = sy, keys(d, [(-0.2, -7.0, "whip"), (0.0, 0.0, "settle")]), 1.0
        elif j == 1:    # N : descend de -0,24 H, 0,85 -> 1,05 -> 1,00
            x, y = sx, sy + keys(d, [(-0.2, -0.24 * H - 300, "whip"), (0.0, 0.0, "settle")])
            r, k = 0.0, keys(d, [(-0.2, 0.85, "whip"), (0.0, 1.05, "settle"), (0.18, 1.0, "linear")])
        elif j == 2:    # O : émerge de l'iris (raccord circulaire), 130 % -> 100 %
            x = W / 2 + (sx - W / 2) * ramp(t, tt, tt + 0.25, "settle")
            y = H / 2 + (sy - H / 2) * ramp(t, tt, tt + 0.25, "settle")
            r, k = 0.0, keys(d, [(-0.2, 0.05, "anticipate"), (0.0, 1.3, "snap"), (0.2, 1.0, "settle")])
        else:           # S : balayage diagonal 0,24 W / 0,15 H, tangentiel
            x = sx + keys(d, [(-0.2, 0.24 * W + 300, "whip"), (0.0, 0.0, "settle")])
            y = sy + keys(d, [(-0.2, -0.15 * H - 180, "whip"), (0.0, 0.0, "settle")])
            r, k = keys(d, [(-0.2, 12.0, "whip"), (0.0, 0.0, "settle")]), 1.0
        # convergence vers le mot (collision de masses : léger écartement puis fouet)
        if conv != 0:
            cx_, cy_ = xs[j], yw
            if conv < 0:
                x, y = x + (x - W / 2) * (-conv), y + (y - H / 2) * (-conv)
            else:
                x, y = x + (cx_ - x) * conv, y + (cy_ - y) * conv
            s = s_iso + (s_fin - s_iso) * max(0.0, conv)
        else:
            s = s_iso
        # vibration en chaîne après l'assemblage
        if t >= Ht:
            vib = 5 * math.exp(-10 * (t - Ht - 0.03 * j)) * math.sin(70 * (t - Ht) - j) if t - Ht > 0.03 * j else 0
            y += vib
            s *= 1 + 0.06 * math.exp(-14 * max(0, t - Ht)) * (1 if j % 2 else -1) * 0
        if getattr(ctx, "only_letters", False):
            im = white_of(im)
        ctx.place(im, x, y, s * k, r, depth=1.0, key="L" + "ENOS"[j])
    if t >= Ht - 0.5 / 60:
        ctx.post["impact"] = Ht


_WHITE = {}
def white_of(im):
    """Silhouette blanche pleine d'un calque (masque des impact frames)."""
    k = id(im)
    if k not in _WHITE:
        w = im.copy()
        w[..., :3] = 255
        _WHITE[k] = w
    return _WHITE[k]


def sc_eye_close(ctx, t, S):
    """Seconde cassure (sans lettres) : l'iris se ferme, le diaphragme se rouvre sur le final."""
    sc_eye(ctx, t, S)
    blades(ctx, t, (S["t1"] - 1.4, S["t1"] - 0.35, "close"))


def sc_final(ctx, t, S):
    """H. Final : le duo dans l'espace de l'arche et de la foule ; résolution nette, extinction CRT."""
    p = S["p"]
    u = ramp(t, S["t0"], p["end"], "inout")
    ox, oy = whip(ctx, S, t)
    cam(ctx, -ox, -oy, 1.0 + 0.10 * u)
    ctx.fill((6, 6, 6))
    ctx.cover(asset("A11"), zoom=1.2, cx=0.5, cy=0.62, depth=0.3, key="floor")
    A = asset("A04")
    sa = W * 1.25 / A.shape[1]
    ctx.place(A, W / 2, H * 0.30, sa * (1 + 0.05 * u), 0, depth=0.55, key="arch")
    on = ramp(t, S["t0"] + 0.2, S["t0"] + 1.4, "inout")
    if on > 0:
        for i, tv in enumerate(arch_tvs()):
            a = ramp(t, S["t0"] + 0.2 + 0.04 * i, S["t0"] + 0.35 + 0.04 * i, "snap")
            ctx.place(tv["glow"], W / 2 + (tv["x0"] - A.shape[1] / 2) * sa * (1 + 0.05 * u), H * 0.30 + (tv["y0"] - A.shape[0] / 2) * sa * (1 + 0.05 * u),
                      sa * (1 + 0.05 * u), 0, alpha=0.8 * a, anchor=(0, 0), depth=0.55, key=f"fg{i}")
    light_shaft(ctx, W / 2, W * 1.3, 1.0)
    s = H * 0.62 / L("duo_enos").shape[0]
    for img, x, k, tl in ((L("duo_enos"), W / 2 - W * 0.21, "de", 0.0), (L("duo_eto"), W / 2 + W * 0.21, "dt", 0.0)):
        shadow(ctx, x, H * 0.66 + img.shape[0] * s * 0.48, img.shape[1] * s * 0.35, 20, 0.7, key=k + "s")
        ctx.place(img, x, H * 0.66, s, tl, key=k)
    rows = crowd_rows()
    crop, y0 = rows[2]
    ctx.place(crop, W / 2, H * 1.02, W / crop.shape[1] * 1.3, 0, anchor=(0.5, 1.0), depth=1.5, key="cfg")
    if t >= p["end"]:
        ctx.post["collapse"] = ramp(t, p["end"], p["end"] + 1.0, "in")


SCENES = {k[3:]: v for k, v in globals().items() if k.startswith("sc_")}


# ================================================================ frise (temps de la musique)
START, END_MUSIC = 7.44, 122.6
# E N O S : une lettre par temps de la cassure, posée sur l'attaque MESURÉE (temps 20, 21, 22, 23) ; ENOS = temps 24.
# (V1 les plaçait à contretemps : 20,5 / 21,5 / 22,5 — le propriétaire a relevé qu'elles ne suivaient pas le rythme.)
LET_T = (23.0413, 23.6563, 24.3413, 25.0063)
VOICE_ATTACK = {"E": 0.025, "N": 0.017, "O": 0.020, "S": 0.021, "ENOS": 0.047}   # silence en tête de chaque voix (mesuré)


def timeline():
    """Plans de V2. Chaque raccord a une cause visible (portail, casse, iris, occlusion, fouet)."""
    T = []

    def S(kind, k0, k1, Hk=None, inn=None, out=None, tr="cut", **p):
        t0 = k0 if isinstance(k0, float) and k0 > 5 and kind == "door" else b(k0)
        T.append(dict(kind=kind, t0=t0, t1=b(k1), H=(b(Hk) if Hk is not None else None), p=p, **{"in": inn, "out": out}, tr=tr))

    # --- ouverture : porte, coup brillant, approche, œil, arche, portail, ETO, duo, mains, planètes, roi, couronne
    T.append(dict(kind="door", t0=START, t1=8.40, H=None, p={}, tr="cut", **{"in": None, "out": None}))
    T.append(dict(kind="board", t0=8.40, t1=b(2), H=b(0), p={"ply": 85}, tr="whip", **{"in": None, "out": "up"}))
    S("corridor", 2, 4, inn="up", tr="match_eye", s=(0.30, 1.25))
    S("eye", 4, 6, Hk=4, tr="pull_out", acc=[b(5)], look=(-30, 10))
    S("arch", 6, 9, Hk=9, tr="portal", act=b(6) + 0.25, pan=0.12)
    S("eto_signal", 9, 10.5, tr="settle", blink=[b(10)], z=(2.8, 1.4))
    S("figure", 10.5, 12, Hk=11, tr="whip", out="left", who="eto", bg="A11", shaft=True, s=0.98, y=0.55, tilt=2.5)
    S("duo", 12, 14, Hk=12, inn="left", tr="push", reveal=(b(12) + 0.12, b(13)))
    S("hands", 14, 16, Hk=15, tr="break", bg="A10")
    S("planets", 16, 17.25, Hk=17, tr="occlusion")
    S("king", 17.25, 18.5, Hk=18, tr="crown_drop", tilt=0.0)
    S("crown", 18.5, 20, Hk=19, tr="iris", bg="A05")
    lt = LET_T
    T.append(dict(kind="letters", t0=b(20), t1=b(26), H=b(24), p={"lt": lt}, tr="whip", **{"in": None, "out": "down"}))

    # --- plein (k26-36) : rappels transformés, plans de 2 temps
    S("figure", 26, 28, Hk=26, inn="down", who="enos", bg="A10", s=1.02, y=0.57, dir=-1, drift=-50)
    S("eto_signal", 28, 30, tr="cut", z=(1.9, 1.25), blink=[b(29)], tilt=1.2)
    S("hands", 30, 32, Hk=31, tr="break", bg="A11", hs=1.12, z=1.04)
    S("arch", 32, 34, tr="cut", portal=False, act=b(32) + 0.05, scale=1.25)
    S("king", 34, 36, Hk=35, tr="cut", rot=-3, x=-40, s=0.8)
    # --- respiration sans basses (k36-44) : plans longs
    S("crowd", 36, 40, tr="cut", travel=140, push=0.12, light=0.6)
    S("eye", 40, 44, tr="iris_to_crowd", acc=[b(42)], look=(40, -20), push=0.2, zoom=1.15)
    # --- retour des basses : foule -> révélation du duo
    S("duo", 44, 48, Hk=44, tr="cut", crowd=True, reveal=(b(44), b(44) + 0.25), s=0.7, y=0.50, push=0.1)
    S("figure", 48, 50, Hk=48, tr="whip", out="right", who="eto", bg="A10", s=1.1, y=0.6, tilt=3)
    S("eye", 50, 52, Hk=50, inn="right", acc=[b(51)], look=(20, 30), zoom=1.4)
    S("hands", 52, 54, Hk=53, tr="break", bg="A17", hs=0.95)
    S("planets", 54, 55.75, Hk=55.5, tr="occlusion")
    S("king", 55.75, 58, Hk=56, tr="crown_drop", s=0.9, x=30)
    S("crown", 58, 60, Hk=59, tr="whip", out="up", bg="A10")
    S("corridor", 60, 62, inn="up", tr="match_eye", s=(0.5, 1.4), curve="inout")
    S("eto_signal", 62, 64, z=(1.6, 1.15), blink=[b(63)])
    S("duo", 64, 66, Hk=64, tr="cut", bg="A10", s=0.82, gap=0.22, push=0.12)
    S("arch", 66, 68, Hk=68, tr="portal", act=b(66), pan=-0.1)
    S("eto_signal", 68, 70, tr="settle", z=(2.6, 1.3), blink=[b(69)])
    S("figure", 70, 72, Hk=70, tr="cut", who="enos", bg="A11", shaft=True, s=0.95)
    S("hands", 72, 74, Hk=73, tr="break", bg="A10", hs=1.05)
    S("eye", 74, 76, Hk=74, acc=[b(75)], zoom=1.6, look=(-20, -10))
    # --- transition, montée (k76-84)
    S("arch", 76, 80, tr="cut", portal=False, act=b(76) + 0.4, scale=1.0, bg="A17")
    S("corridor", 80, 83.5, tr="whip", out="down", s=(0.2, 1.5), curve="in")
    # --- drop (k84) : le roi s'abat
    S("king", 83.5, 86, Hk=84, inn="down", tr="crown_drop", s=0.95)
    # --- domination (k86-116) : plans de 2 temps, raccords causaux en boucle variée
    S("crown", 86, 88, Hk=87, tr="cut", bg="A11")
    S("duo", 88, 90, Hk=88, crowd=True, s=0.75, y=0.52)
    S("eye", 90, 92, Hk=90, acc=[b(91)], zoom=1.3, look=(30, 0))
    S("arch", 92, 94, Hk=94, tr="portal", act=b(92), pan=0.08, scale=1.1)
    S("eto_signal", 94, 96, tr="settle", z=(2.2, 1.2), blink=[b(95)])
    S("figure", 96, 98, Hk=96, tr="whip", out="left", who="eto", bg="A17", s=1.0)
    S("hands", 98, 100, Hk=99, inn="left", tr="break", bg="A11", hs=1.1)
    S("planets", 100, 101.75, Hk=101.5, tr="occlusion")
    S("king", 101.75, 104, Hk=102, tr="cut", rot=4, x=50)
    S("figure", 104, 106, Hk=104, tr="whip", out="right", who="enos", bg="A05", s=1.05, dir=-1)
    S("duo", 106, 108, Hk=106, inn="right", bg="A10", s=0.85, gap=0.2)
    S("corridor", 108, 110, tr="match_eye", s=(0.45, 1.3))
    S("eye", 110, 112, Hk=110, acc=[b(111)], zoom=1.5)
    S("hands", 112, 114, Hk=113, tr="break", bg="A10")
    S("crown", 114, 116, Hk=115, tr="cut", bg="A05")
    # --- creux en demi-temps (k116-132) : plans de 4 temps, mouvements lents
    S("crowd", 116, 120, travel=-120, push=0.08, light=0.4)
    S("figure", 120, 124, who="eto", bg="A11", shaft=True, s=0.9, y=0.55, push=0.12, drift=60, tilt=2)
    S("duo", 124, 128, crowd=True, s=0.7, y=0.5, push=0.14, light=0.7)
    S("eye", 128, 132, acc=[b(130)], push=0.25, zoom=1.1, look=(-40, 0))
    # --- rafales (k132-148) : plans de 1 à 2 temps
    S("hands", 132, 134, Hk=133, tr="break", bg="A17", hs=1.0)
    S("king", 134, 135.5, Hk=135, tr="cut", s=0.85)
    S("eto_signal", 135.5, 136.5, z=(1.8, 1.4), blink=[b(136)])
    S("figure", 136.5, 138, Hk=137, who="enos", bg="A10", s=1.15, y=0.6)
    S("arch", 138, 140, Hk=140, tr="portal", act=b(138), pan=-0.12, scale=1.15)
    S("eto_signal", 140, 141, z=(2.4, 1.6))
    S("duo", 141, 142.5, Hk=141, s=0.8, bg="A11")
    S("planets", 142.5, 143.75, Hk=143.5, tr="occlusion")
    S("king", 143.75, 145, Hk=144, rot=-4)
    S("crown", 145, 146.5, Hk=146, bg="A10")
    S("eye", 146.5, 148, Hk=147, acc=[b(147.5)], zoom=1.7)
    # --- seconde cassure (k148-152) : l'iris seul, sans lettres
    S("eye_close", 148, 152, tr="iris", acc=[b(150)], push=0.3, zoom=1.2)
    # --- final (k152-160) et extinction
    T.append(dict(kind="final", t0=b(152), t1=END_MUSIC + 0.01, H=None, p={"end": b(160)}, tr="crt_off", **{"in": None, "out": None}))
    # chaque impact se pose sur l'attaque grave MESURÉE la plus proche (±0,21 s, force ≥ 0,4) ;
    # un impact qui ouvre le plan déplace la coupe avec lui. Sans attaque mesurée : la grille.
    for i, S in enumerate(T):
        if not S["H"] or S["kind"] == "letters":
            S["Hsrc"] = "grille" if S["H"] else None
            continue
        near = [(abs(t - S["H"]), t) for t, st in BM["onsets"]["low"] if abs(t - S["H"]) <= 0.21 and st >= 0.4]
        if not near:
            S["Hsrc"] = "grille"
            continue
        h = min(near)[1]
        if abs(S["t0"] - S["H"]) < 1e-6 and i > 0:
            S["t0"] = T[i - 1]["t1"] = h
        elif abs(S["t1"] - S["H"]) < 1e-6 and i + 1 < len(T):     # portail : la traversée finit sur l'attaque
            S["t1"] = T[i + 1]["t0"] = h
        S["H"], S["Hsrc"] = h, "attaque mesurée"
    return T


TL = None
def shot_at(t):
    for S in TL:
        if S["t0"] <= t < S["t1"]:
            return S
    return TL[-1] if t >= TL[-1]["t0"] else TL[0]


def draw(t, S, dry=False, only_letters=False):
    ctx = Ctx(t, dry)
    ctx.only_letters = only_letters
    if not dry:
        ctx.fill((8, 8, 8))
    SCENES[S["kind"]](ctx, t, S)
    return ctx


# ================================================================ rendu d'une image : flou de mouvement + effets
ARGS = None

def taps_for(t, S, shutter):
    e = shutter / 360.0 / ARGS.fps
    ta = max(S["t0"], t - e / 2)
    tb = min(S["t1"] - 1e-4, t + e / 2)
    m = G.motion(draw(ta, S, True).track, draw(tb, S, True).track)
    if ARGS.no_blur or m < 1.5:
        return 1, ta, tb, m
    return int(min(16, max(4, math.ceil(m / 3.0)))), ta, tb, m


def render(fi):
    t = ARGS.t_from + fi / ARGS.fps
    S = shot_at(t)
    P = draw(t, S, True).post
    n, ta, tb, m = taps_for(t, S, P.get("shutter", 180))
    if n == 1:
        img = draw(t, S).canvas
    else:
        acc = None
        for i in range(n):
            ts = ta + (i + 0.5) / n * (tb - ta)
            c = G.to_lin(draw(ts, S).canvas)
            acc = c if acc is None else acc + c
        img = G.from_lin(acc / n)
    img = effects(img, t, S, P)
    P.setdefault("speed", min(1.0, m / 90.0))
    if ARGS.pure_bw:
        P["red"] = 0.0
    out = G.post(img, t, int(round(t * 60)), P)
    return out.tobytes(), n, m


def effects(img, t, S, P):
    fps = ARGS.fps
    if "impact" in P:                                   # 3 impact frames : blanc / noir / rouge, aplats
        Ht = P["impact"]
        k = math.floor((t - Ht) * fps + 0.5)          # première image d'impact = l'image la plus proche du coup
        if 0 <= k < 3:
            m = draw(t, S, only_letters=True).canvas.mean(2, keepdims=True)
            m = np.clip(m * 1.4, 0, 1)
            bg, fg = [((0.953, 0.941, 0.906), (0.03, 0.03, 0.03)), ((0.02, 0.02, 0.02), (0.953, 0.941, 0.906)),
                      ((0.851, 0.078, 0.141), (0.02, 0.02, 0.02))][k]
            img = np.array(bg, np.float32) * (1 - m) + np.array(fg, np.float32) * m
            P["vhs"], P["grain"], P["contrast"] = 0.0, 0.4, 1.0
            return img.astype(np.float32)
    if "local_inv" in P:                                # contraste local au contact (pas de flash plein cadre)
        x, y, r = P["local_inv"]                        # « brûlure » photocopie : noir / blanc durs, jamais de gris
        d = np.hypot(G._XX - x, G._YY - y)
        mm = np.clip((r * 2.4 - d) / 10, 0, 1)[..., None]
        yv = img.mean(2, keepdims=True)
        hard = np.where(yv > 0.42, G.PAPER_WHITE, G.PAPER_BLACK).astype(np.float32)
        img = img * (1 - mm) + hard * mm
    if P.get("phos"):                                   # phosphore d'ETO : halo chaud sur les hautes lumières
        sm = cv2.resize(img, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
        sm = cv2.GaussianBlur(sm, (0, 0), 6)
        hi = np.clip(sm.mean(2, keepdims=True) - 0.55, 0, 1) * 2
        glow = cv2.resize((hi * G.ETO_Y).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
        img = img + glow * P["phos"] * 2.2
    if "roll" in P:                                     # barre de roulement du signal
        y0 = P["roll"] * (H + 200) - 100
        band = np.clip(1 - np.abs(G._YY[:, :1] - y0) / 90, 0, 1)
        img = img * (1 - 0.10 * band[..., None] if band.ndim == 2 else 1 - 0.10 * band)
    if P.get("blink"):                                  # les pixels changent sur l'accent
        sm = cv2.resize(img, (W // 14, H // 14), interpolation=cv2.INTER_AREA)
        mo = cv2.resize(sm, (W, H), interpolation=cv2.INTER_NEAREST)
        img = img * 0.45 + mo * 0.55
    if "collapse" in P:                                 # extinction CRT : écrasement vertical, trait, point, noir
        c = P["collapse"]
        if c > 0:
            sy = max(0.003, (1 - c) ** 3)
            sx = 1.0 if c < 0.72 else max(0.004, 1 - (c - 0.72) / 0.28)
            hh, ww = max(1, int(H * sy)), max(1, int(W * sx))
            small = cv2.resize(img, (ww, hh), interpolation=cv2.INTER_AREA)
            small = small + (1 - sy) * 0.8
            out = np.zeros_like(img) + 0.02
            y0, x0 = (H - hh) // 2, (W - ww) // 2
            out[y0:y0 + hh, x0:x0 + ww] = np.clip(small, 0, 1)
            img = out if c < 0.999 else np.zeros_like(img) + 0.02
    return np.clip(img, 0, 1).astype(np.float32)


def _init(a):
    global ARGS, TL
    ARGS = a
    load_beatmap(a.beatmap)
    TL = timeline()


# ================================================================ son
def audio(a, out_wav, t_from, t_to):
    V = os.path.join(G.ART, "voice")
    let = next(S for S in TL if S["kind"] == "letters")
    ev = [(t - VOICE_ATTACK[c], os.path.join(V, f"{c}_monstre.wav"), 2.6) for t, c in zip(let["p"]["lt"], "ENOS")]
    ev.append((let["H"] - VOICE_ATTACK["ENOS"], os.path.join(V, "ENOS_monstre.wav"), 2.8))
    if a.gunshot and os.path.exists(a.gunshot):
        ev.append((let["H"] - a.gun_at, a.gunshot, 1.1))
    dur = t_to - t_from
    duck = f"between(t,{let['p']['lt'][0] - t_from - 0.02:.3f},{let['H'] - t_from:.3f})"
    fade_out = f",afade=t=out:st={dur - 2.5:.3f}:d=2.5" if t_to >= END_MUSIC - 0.1 else ""
    inputs = ["-ss", f"{t_from}", "-t", f"{dur + 0.05}", "-i", a.music]
    fc = [f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.04{fade_out},volume='if({duck},0.42,1)':eval=frame[m]"]
    mix, i = ["[m]"], 1
    for t, f, vol in ev:
        if t + 4 < t_from or t > t_to:
            continue
        inputs += ["-i", f]
        if t >= t_from:
            fc.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={int(round((t - t_from) * 1000))}|{int(round((t - t_from) * 1000))}[v{i}]")
        else:
            fc.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},atrim=start={t_from - t:.3f},asetpts=PTS-STARTPTS[v{i}]")
        mix.append(f"[v{i}]")
        i += 1
    fc.append("".join(mix) + f"amix=inputs={len(mix)}:normalize=0,alimiter=limit=0.95,atrim=0:{dur}[out]")
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(fc), "-map", "[out]", "-ar", "48000", out_wav], check=True)
    return ev


# ================================================================ exports JSON
TR_DESC = {
    "portal": "portail CRT : la caméra traverse l'écran du haut de l'arche, le signal d'ETO remplit la dalle",
    "break": "collision des mains : l'écran d'ETO se brise sur le kick (éclats Delaunay + éclats dessinés), un éclat traverse l'objectif",
    "occlusion": "la planète damier vient vers la caméra, couvre le cadre et devient le sol",
    "crown_drop": "le roi s'abat sur le sol (ombre d'abord), raccord sur la tête qui reçoit la couronne",
    "iris": "diaphragme mécanique : les lames se ferment sur l'iris rouge",
    "match_eye": "la caméra avance sur E.N.O.S. jusqu'à l'œil : raccord de forme sur la macro",
    "whip": "fouetté 0,42 W en 130 ms : sortie et entrée dans la même direction, flou d'obturation 320°",
    "pull_out": "l'œil recule et devient un écran de l'arche",
    "iris_to_crowd": "l'iris s'efface, la foule de téléviseurs prend le relais sur le retour des basses",
    "settle": "le signal se stabilise et révèle ETO",
    "push": "poussée continue",
    "crt_off": "extinction du tube : écrasement vertical, trait, point, noir",
    "cut": "coupe franche sur le temps",
}


def exports(d, ev):
    os.makedirs(d, exist_ok=True)
    tl = [dict(i=i, kind=S["kind"], t0=round(S["t0"], 4), t1=round(S["t1"], 4), hit=(round(S["H"], 4) if S["H"] else None), hit_source=S.get("Hsrc"),
               video_t0=round(S["t0"] - START, 4), transition_out=S["tr"], whip_in=S["in"], whip_out=S["out"],
               params={k: (list(v) if isinstance(v, tuple) else v) for k, v in S["p"].items()}) for i, S in enumerate(TL)]
    json.dump(dict(fps=ARGS.fps, size=[W, H], music_start=START, render_from=ARGS.t_from, render_to=ARGS.t_to, shots=tl,
                   voice=[dict(t=round(t, 4), file=os.path.basename(f), gain=g) for t, f, g in ev]),
              open(os.path.join(d, "timeline.json"), "w"), ensure_ascii=False, indent=1)
    edges = []
    for A, B in zip(TL, TL[1:]):
        edges.append(dict(src=A["kind"], dst=B["kind"], at=round(B["t0"], 4), type=A["tr"], cause=TR_DESC.get(A["tr"], ""),
                          whip=bool(A["out"] or B["in"]), no_ghosting="échantillons du flou bornés au plan"))
    json.dump(dict(nodes=sorted({S["kind"] for S in TL}), edges=edges), open(os.path.join(d, "transitionGraph.json"), "w"), ensure_ascii=False, indent=1)


# ================================================================ main
def main():
    p = argparse.ArgumentParser()
    p.add_argument("--music", required=True)
    p.add_argument("--beatmap", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--fps", type=int, default=60)
    p.add_argument("--from", dest="t_from", type=float, default=START)
    p.add_argument("--to", dest="t_to", type=float, default=END_MUSIC)
    p.add_argument("--gunshot", default="")
    p.add_argument("--gun-at", type=float, default=0.434)
    p.add_argument("--no-blur", action="store_true")
    p.add_argument("--pure-bw", action="store_true", help="noir et blanc intégral (sans le rouge d'E.N.O.S.)")
    p.add_argument("--preview", default="", help="temps de la musique séparés par des virgules : images JPEG seulement")
    p.add_argument("--json", default="", help="dossier des exports timeline / transitionGraph")
    p.add_argument("--crf", type=int, default=19)
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 2)
    a = p.parse_args()
    _init(a)
    if a.preview:
        for ts in a.preview.split(","):
            a.t_from = float(ts)
            buf, n, m = render(0)
            im = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
            cv2.imwrite(f"{a.out}_{ts}.jpg", cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
            print(ts, shot_at(float(ts))["kind"], "taps", n, "mouvement", round(m, 1))
        return
    t0 = time.time()
    wav = a.out + ".wav"
    ev = audio(a, wav, a.t_from, a.t_to)
    if a.json:
        exports(a.json, ev)
    N = int(round((a.t_to - a.t_from) * a.fps))
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(a.fps), "-i", "-",
                           "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", str(a.crf), "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    stats = []
    with Pool(a.jobs, initializer=_init, initargs=(a,)) as pool:
        for i, (buf, n, m) in enumerate(pool.imap(render, range(N), chunksize=2)):
            ff.stdin.write(buf)
            stats.append((n, m))
            if i % 120 == 0:
                print(f"{i}/{N} {time.time() - t0:.0f}s", flush=True)
    ff.stdin.close()
    ff.wait()
    os.remove(wav)
    taps = [n for n, _ in stats]
    rep = dict(frames=N, fps=a.fps, seconds=round(time.time() - t0, 1), blur=not a.no_blur,
               frames_blurred=sum(1 for n in taps if n > 1), taps_mean=round(sum(taps) / len(taps), 2), taps_max=max(taps))
    json.dump(rep, open(a.out + ".render.json", "w"), indent=1)
    print("ok", a.out, rep)


if __name__ == "__main__":
    main()
