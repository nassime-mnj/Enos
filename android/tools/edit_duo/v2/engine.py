"""Moteur de compositing de l'edit V2 (E.N.O.S. × ETO).

Calques 2.5D (profondeur = parallaxe de la caméra), courbes de Bézier cubiques, images-clés,
flou de mouvement par ACCUMULATION TEMPORELLE de sous-images (la scène entière est recalculée à
chaque échantillon, en lumière linéaire), nombre d'échantillons adapté au déplacement réel
mesuré pendant l'obturation, étalonnage photocopie (courbe en S, rouge d'E.N.O.S. et phosphore
d'ETO gardés), traitements locaux CRT, VHS fort qui réagit à la vitesse, grain déterministe.

Coordonnées en pixels de la sortie (1080 × 1920). Rien d'aléatoire qui ne soit tiré d'une graine
fixe (temps ou nom de calque) : deux rendus donnent les mêmes images.
"""
import math, os, functools
import numpy as np
import cv2
from PIL import Image

W, H = 1080, 1920
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
ART = os.path.join(ROOT, "android", "art", "edit_duo")

# ---------------------------------------------------------------- courbes
def bezier(x1, y1, x2, y2):
    """Courbe CSS cubic-bezier : on inverse x(u) par Newton puis bissection."""
    def bx(u):
        return 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3
    def by(u):
        return 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3
    def dbx(u):
        return 3 * x1 * (1 - u) ** 2 + 6 * (x2 - x1) * u * (1 - u) + 3 * (1 - x2) * u * u
    def f(x):
        if x <= 0:
            return 0.0
        if x >= 1:
            return 1.0
        u = x
        for _ in range(8):
            d = dbx(u)
            if abs(d) < 1e-6:
                break
            u -= (bx(u) - x) / d
            u = min(1, max(0, u))
        lo, hi = 0.0, 1.0
        if abs(bx(u) - x) > 1e-4:
            for _ in range(30):
                u = (lo + hi) / 2
                if bx(u) < x:
                    lo = u
                else:
                    hi = u
        return by(u)
    return f

EASE = {
    "settle": bezier(0.16, 1.00, 0.30, 1.00),
    "anticipate": bezier(0.45, 0.00, 0.80, 0.25),
    "whip": bezier(0.75, 0.00, 0.22, 1.00),
    "snap": bezier(0.12, 0.88, 0.18, 1.00),
    "inout": bezier(0.42, 0.0, 0.58, 1.0),
    "in": bezier(0.55, 0.0, 1.0, 0.45),
    "out": bezier(0.0, 0.55, 0.45, 1.0),
    "linear": lambda x: min(1.0, max(0.0, x)),
}


def keys(t, ks):
    """Images-clés : ks = [(t, valeur, courbe_vers_la_suivante), ...] ; valeur nombre ou tuple."""
    if t <= ks[0][0]:
        return ks[0][1]
    for (ta, va, c), (tb, vb, _) in zip(ks, ks[1:]):
        if t < tb:
            u = EASE[c]((t - ta) / (tb - ta))
            if isinstance(va, tuple):
                return tuple(a + (b - a) * u for a, b in zip(va, vb))
            return va + (vb - va) * u
    return ks[-1][1]


def ramp(t, t0, t1, curve="inout"):
    return EASE[curve]((t - t0) / max(1e-6, t1 - t0))


def shake(t, t0, amp=14.0, k=16.0, f=10.0, seed=0, dur=0.25):
    """Secousse amortie A·e^(-kt)·sin(2πft+φ), y déphasé ; rotation faible. Rien hors [t0, t0+dur]."""
    d = t - t0
    if d < 0 or d > dur:
        return 0.0, 0.0, 0.0
    e = amp * math.exp(-k * d)
    ph = (seed * 1.618) % (2 * math.pi)
    return (e * math.sin(2 * math.pi * f * d + ph), 0.7 * e * math.sin(2 * math.pi * f * 1.13 * d + ph + 1.9),
            0.05 * e * math.sin(2 * math.pi * f * 0.8 * d + ph + 0.7))


# ---------------------------------------------------------------- étalonnage photocopie
PAPER_BLACK = np.array([8, 8, 8], np.float32) / 255
PAPER_WHITE = np.array([243, 240, 231], np.float32) / 255
RED = np.array([217, 20, 36], np.float32) / 255
RED_HI = np.array([242, 45, 53], np.float32) / 255
PHOS = np.array([244, 235, 185], np.float32) / 255
ETO_Y = np.array([247, 212, 58], np.float32) / 255        # le jaune d'ETO (sourire, signal)
_S = np.interp(np.linspace(0, 1, 256), [0, 0.10, 0.30, 0.55, 0.80, 1.0], [0, 0.035, 0.20, 0.56, 0.91, 0.99]).astype(np.float32)


def grade(rgb_u8, keep_color=True, eto=None):
    """sRGB uint8 -> sRGB uint8 monochrome papier, rouge E.N.O.S. et phosphore ETO conservés."""
    a = rgb_u8.astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    yc = _S[np.clip((y * 255).astype(np.int32), 0, 255)]
    out = PAPER_BLACK + (PAPER_WHITE - PAPER_BLACK) * yc[..., None]
    if keep_color:
        m = np.clip((r - np.maximum(g, b) - 0.16) / 0.22, 0, 1)[..., None]           # rouge de l'œil
        red = RED + (RED_HI - RED) * np.clip((y[..., None] - 0.25) * 2, 0, 1)
        red = red * np.clip(0.55 + 1.2 * y[..., None], 0, 1.15)
        out = out * (1 - m) + red * m
        if eto is not None:                                                            # l'écran d'ETO : JAUNE
            warm = np.clip((np.minimum(r, g) - b - 0.04) / 0.05, 0, 1) * np.clip((y - 0.45) / 0.15, 0, 1)
            warm = (warm * eto)[..., None] * (1 - m)
            out = out * (1 - warm) + ETO_Y * np.clip(0.15 + 0.95 * yc[..., None] ** 1.6, 0, 1) * warm
    return (np.clip(out, 0, 1) * 255).astype(np.uint8)


@functools.lru_cache(maxsize=None)
def asset(key, graded=True):
    """Image RGBA uint8 (alpha droit) d'un asset A01..A18, étalonnée une fois."""
    fn = [f for f in os.listdir(os.path.join(ART, "assets")) if f.startswith(key)][0]
    im = Image.open(os.path.join(ART, "assets", fn)).convert("RGBA")
    a = np.array(im)
    if graded:
        eto = None
        if key in ("A01", "A03", "A07", "A08"):                 # seuls les écrans d'ETO passent au jaune
            eto = np.ones(a.shape[:2], np.float32)
            if key == "A07":
                eto *= 0.7                                      # macro de l'écran : jaune moins plat, texture gardée
            if key == "A08":
                eto[:, :800] = 0                                # A08 : ETO est à droite, E.N.O.S. à gauche
        a[..., :3] = grade(a[..., :3], eto=eto)
    return a


def comps(key, minpx=300):
    """Composantes séparables (alpha) : liste de (x0, y0, x1, y1, taille) triée par taille."""
    from scipy import ndimage as nd
    a = asset(key)[..., 3] > 40
    lab, n = nd.label(nd.binary_dilation(a, iterations=2))
    sl = nd.find_objects(lab)
    sz = nd.sum(a, lab, range(1, n + 1))
    out = [(s[1].start, s[0].start, s[1].stop, s[0].stop, int(z), i + 1) for i, (s, z) in enumerate(zip(sl, sz)) if z > minpx]
    return sorted(out, key=lambda q: -q[4]), lab


@functools.lru_cache(maxsize=None)
def part(key, idx):
    """Composante n° idx (par taille) d'un asset, recadrée, alpha limité à elle seule."""
    lst, lab = comps(key)
    x0, y0, x1, y1, _, li = lst[idx]
    a = asset(key)[y0:y1, x0:x1].copy()
    a[..., 3] = np.where(lab[y0:y1, x0:x1] == li, a[..., 3], 0)
    return a


def outline(img, px=6, col=(232, 230, 223)):
    """Liseré « découpe » modulé : plus fin en haut (lumière), plus épais en bas."""
    al = img[..., 3]
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    d = cv2.dilate(al, k)
    d = cv2.GaussianBlur(d, (0, 0), 0.8)
    out = np.zeros_like(img)
    out[..., :3] = col
    out[..., 3] = d
    a = img[..., 3:4].astype(np.float32) / 255
    out[..., :3] = (img[..., :3] * a + out[..., :3] * (1 - a)).astype(np.uint8)
    out[..., 3] = np.maximum(d, al)
    return out


def pad(img, p):
    return cv2.copyMakeBorder(img, p, p, p, p, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))


# ---------------------------------------------------------------- contexte de dessin
class Ctx:
    def __init__(self, t, dry=False):
        self.t = t
        self.dry = dry
        self.track = []                # coins projetés de chaque calque (mesure du mouvement)
        self.cam = (0.0, 0.0, 1.0, 0.0)  # tx, ty, zoom, rotation (degrés) — autour du centre
        self.crt = []                  # zones où appliquer le traitement CRT local
        self.post = {}                 # réglages de la post-production pour cette image
        self.canvas = None if dry else np.zeros((H, W, 3), np.float32)

    def fill(self, col):
        if not self.dry:
            self.canvas[:] = np.array(col, np.float32) / 255

    def _matrix(self, iw, ih, x, y, s, rot, ax, ay, depth):
        tx, ty, z, cr = self.cam
        zd = 1 + (z - 1) * depth
        # position écran : caméra (parallaxe par profondeur) puis rotation caméra autour du centre
        X = W / 2 + (x - W / 2 - tx * depth) * zd
        Y = H / 2 + (y - H / 2 - ty * depth) * zd
        S = s * zd
        R = math.radians(rot + cr * min(1.0, depth))
        if cr:
            c, si = math.cos(math.radians(cr)), math.sin(math.radians(cr))
            dx, dy = X - W / 2, Y - H / 2
            X, Y = W / 2 + dx * c - dy * si, H / 2 + dx * si + dy * c
        c, si = math.cos(R) * S, math.sin(R) * S
        ox, oy = ax * iw, ay * ih
        return np.array([[c, -si, X - (c * ox - si * oy)], [si, c, Y - (si * ox + c * oy)]], np.float32)

    def place(self, img, x, y, s=1.0, rot=0.0, alpha=1.0, anchor=(0.5, 0.5), depth=1.0, key="", mask=None):
        """Pose une image RGBA (alpha droit) : (x, y) = position de l'ancre, s = échelle, rot en degrés."""
        if img is None or alpha <= 0.002:
            return
        ih, iw = img.shape[:2]
        M = self._matrix(iw, ih, x, y, s, rot, anchor[0], anchor[1], depth)
        pts = np.array([[0, 0, 1], [iw, 0, 1], [iw, ih, 1], [0, ih, 1], [iw / 2, ih / 2, 1]], np.float32) @ M.T
        self.track.append((key or len(self.track), pts))
        if self.dry:
            return
        x0, y0 = np.floor(pts[:4].min(0)).astype(int)
        x1, y1 = np.ceil(pts[:4].max(0)).astype(int)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        if x1 <= x0 or y1 <= y0:
            return
        M2 = M.copy()
        M2[0, 2] -= x0
        M2[1, 2] -= y0
        sc = math.hypot(M[0, 0], M[1, 0])
        src = img
        if sc < 0.5:                                   # réduction forte : préfiltrer (pas de crénelage)
            f = max(1, int(1 / sc))
            src = cv2.resize(img, (max(1, iw // f), max(1, ih // f)), interpolation=cv2.INTER_AREA)
            M2[:, :2] *= f
        wr = cv2.warpAffine(src, M2, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        a = wr[..., 3:4].astype(np.float32) * (alpha / 255)
        if mask is not None:
            a = a * mask[y0:y1, x0:x1, None]
        roi = self.canvas[y0:y1, x0:x1]
        roi *= 1 - a
        roi += wr[..., :3].astype(np.float32) * (a / 255)

    def cover(self, img, zoom=1.0, cx=0.5, cy=0.5, rot=0.0, alpha=1.0, depth=1.0, key="", dx=0.0, dy=0.0):
        """Image plein cadre (remplit 1080×1920), zoom autour du point (cx, cy) de l'image."""
        ih, iw = img.shape[:2]
        s = max(W / iw, H / ih) * zoom
        # le point visé est borné pour que l'image couvre toujours tout le cadre (jamais de bord vide)
        hx, hy = W / 2 / (iw * s), H / 2 / (ih * s)
        cx = min(max(cx, hx), 1 - hx) if hx < 0.5 else 0.5
        cy = min(max(cy, hy), 1 - hy) if hy < 0.5 else 0.5
        self.place(img, W / 2 + dx, H / 2 + dy, s, rot, alpha, anchor=(cx, cy), depth=depth, key=key)

    def poly(self, pts, col, alpha=1.0, key=""):
        pts = np.asarray(pts, np.float32)
        self.track.append((key or len(self.track), np.vstack([pts, pts.mean(0, keepdims=True)])))
        if self.dry:
            return
        m = np.zeros((H, W), np.uint8)
        cv2.fillPoly(m, [np.round(pts * 4).astype(np.int32)], 255, lineType=cv2.LINE_AA, shift=2)
        a = m.astype(np.float32)[..., None] * (alpha / 255)
        self.canvas *= 1 - a
        self.canvas += np.array(col, np.float32)[None, None] / 255 * a

    def text(self, s, x, y, font, size, col=(255, 255, 255), stroke=0, stroke_col=(0, 0, 0), alpha=1.0, s_=1.0, rot=0.0, key=""):
        img = text_img(s, font, int(size), col, stroke, stroke_col)
        self.place(img, x, y, s_, rot, alpha, key=key)


@functools.lru_cache(maxsize=256)
def text_img(s, font, size, col, stroke, stroke_col):
    from PIL import ImageFont, ImageDraw
    f = ImageFont.truetype(font, size)
    l, t, r, b = f.getbbox(s, stroke_width=stroke)
    im = Image.new("RGBA", (r - l + 8, b - t + 8), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((4 - l, 4 - t), s, font=f, fill=col + (255,), stroke_width=stroke, stroke_fill=stroke_col + (255,))
    return np.array(im)


# ---------------------------------------------------------------- post-production (une fois par image)
_BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) + 0.5) / 16
_BAY = np.tile(_BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W]
_YY, _XX = np.mgrid[0:H, 0:W].astype(np.float32)
_VIG = np.clip(1.06 - 0.10 * (((_XX - W / 2) / (W / 2)) ** 2 + ((_YY - H / 2) / (H / 2)) ** 2), 0.8, 1)[..., None]


def post(img, t, fi, P):
    """img sRGB float32 [0,1] -> uint8. P : réglages de l'image (crt, vhs, grain...)."""
    rng = np.random.default_rng(1000003 + fi)
    a = img
    # CRT local : lignes de balayage seulement dans les écrans déclarés
    for (x0, y0, x1, y1, k) in ([] if P.get("clean") else P.get("crt", [])):
        x0, y0, x1, y1 = max(0, int(x0)), max(0, int(y0)), min(W, int(x1)), min(H, int(y1))
        if x1 > x0 and y1 > y0:
            per = int(P.get("scan_per", 4))
            ph = int(t * 30) % per
            rows = (np.arange(y0, y1) + ph) % per
            a[y0:y1, x0:x1] *= (1 - k * (rows == 0) - 0.4 * k * (rows == 1))[:, None, None]
    # ---- noir et blanc dur (demande du propriétaire) : contraste renforcé, seul le rouge d'E.N.O.S. survit
    # ---- noir et blanc dur (demande du propriétaire) : seuls le ROUGE d'E.N.O.S. et le JAUNE d'ETO ressortent
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = np.clip((r - np.maximum(g, b) - 0.14) / 0.18, 0, 1)[..., None] * P.get("red", 1.0)
    mg = np.minimum(r, g)
    yel = (np.clip((mg - b - 0.09) / 0.09, 0, 1) * np.clip((mg - 0.30) / 0.2, 0, 1))[..., None] * P.get("yellow", 1.0)
    yel = yel * (1 - red)
    yl = 0.299 * r + 0.587 * g + 0.114 * b
    yl = np.clip((yl - 0.5) * P.get("contrast", 1.22) + 0.5, 0, 1)
    mono = PAPER_BLACK + (PAPER_WHITE - PAPER_BLACK) * yl[..., None]
    bw = P.get("bw", 1.0)
    graded = mono * (1 - red - yel) + a * red + ETO_Y * np.clip(yl[..., None] * 1.12, 0, 1) * yel
    a = a * (1 - bw) + graded * bw
    if P.get("clean"):                                  # version « sans effet ajouté » : étalonnage seul
        return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    v = P.get("vhs", 1.0)
    if v > 0:
        a_pre = a
        sp = float(P.get("speed", 0.0))                 # 0 = immobile, 1 = fouet : le VHS déchire avec la vitesse
        r2 = np.random.default_rng(5000 + fi)
        # bavure horizontale de la bande (luma qui traîne) + écho décalé
        k = int(7 + 26 * sp)
        a = a * 0.35 + cv2.blur(a, (k, 1)) * 0.65
        sh = int(9 + 22 * sp)
        echo = np.empty_like(a)
        echo[:, sh:] = a[:, :-sh]
        echo[:, :sh] = a[:, :1]
        a = np.maximum(a, echo * (0.22 + 0.28 * sp)) if sp > 0.05 else a * 0.80 + echo * 0.20
        # décalage par ligne : ondulation + bruit + bandes arrachées
        rows = _YY[:, 0]
        jit = (2.6 * np.sin(rows * 0.021 + t * 7.0) + 1.8 * np.sin(rows * 0.0071 - t * 3.1)) * (1 + 3 * sp)
        jit += r2.standard_normal(H).astype(np.float32) * (0.9 + 3.5 * sp)
        for _ in range(int(r2.integers(2, 4) + 5 * sp)):
            if r2.random() < 0.6 + 0.4 * sp:
                y0 = int(r2.integers(0, H - 20))
                hgt = int(r2.integers(8, 50 + int(160 * sp)))
                jit[y0:y0 + hgt] += r2.uniform(10, 24 + 60 * sp) * (1 if r2.random() < 0.5 else -1)
        # bande de tracking qui descend lentement (toujours un peu là)
        ty = int(((t * 0.21) % 1.0) * (H + 200)) - 100
        th = 40 + int(60 * sp)
        lo, hi = max(0, ty), min(H, ty + th)
        if hi > lo:
            jit[lo:hi] += r2.uniform(10, 24 + 30 * sp)
        # commutation des têtes : le bas de l'image se tord
        jit[H - 22:] += np.linspace(4, 22, 22) * (1 + sp)
        mx = (_XX + jit[:, None]).astype(np.float32)
        a = cv2.remap(a, mx, _YY, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        if hi > lo:                                     # neige dans la bande de tracking
            n = r2.random((hi - lo, W // 3)).astype(np.float32)
            n = cv2.resize(n, (W, hi - lo), interpolation=cv2.INTER_NEAREST)[..., None]
            a[lo:hi] = a[lo:hi] * 0.75 + (n > 0.82) * (0.25 + 0.35 * sp)
        # rayures blanches de la bande (tirets horizontaux)
        for _ in range(int(24 + 70 * sp)):
            y0 = int(r2.integers(0, H))
            x0 = int(r2.integers(0, W))
            ln = int(r2.integers(12, 60 + 220 * sp))
            a[y0:y0 + 1 + int(r2.random() < 0.3), x0:x0 + ln] = 0.72 + 0.25 * r2.random()
        if v < 1.0:
            a = a_pre * (1 - v) + a * v
    y = a.mean(2, keepdims=True)
    mid = 1 - np.abs(2 * y - 1) ** 2
    # grain argentique : fin + amas, modulé par la luminance, graine = n° d'image
    g = rng.standard_normal((H, W, 1)).astype(np.float32) * 0.018
    g2 = cv2.resize(rng.standard_normal((H // 3, W // 3)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)[..., None] * 0.010
    k = P.get("grain", 1.0)
    a = a + (g + g2) * (0.35 + 0.65 * mid) * k
    # trame photocopie (dither ordonné) très légère dans les tons moyens
    a = a + (_BAY[..., None] - 0.5) * 0.028 * mid * P.get("dither", 1.0)
    # bruit de lignes VHS
    a = a + rng.standard_normal((H, 1, 1)).astype(np.float32) * 0.006
    a = a * _VIG
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


_LIN = None
def to_lin(a):
    return np.power(np.clip(a, 0, 1), 2.2)

def from_lin(a):
    return np.power(np.clip(a, 0, 1), 1 / 2.2)


def motion(track_a, track_b):
    """Déplacement max (px) des coins des mêmes calques entre deux instants."""
    da = {k: p for k, p in track_a}
    m = 0.0
    for k, p in track_b:
        q = da.get(k)
        if q is not None and q.shape == p.shape:
            m = max(m, float(np.abs(p - q).max()))
    return m
