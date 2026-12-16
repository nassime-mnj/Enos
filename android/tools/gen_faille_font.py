"""Police « Faille » (capitales gravées, pleins et déliés, empattements en coin) : dessin ORIGINAL décrit ici en tracés, pour les annonces du pack de la Faille.
Aucune police tierce : les titres restent du vrai texte (net à toute taille, animé lettre par lettre), jamais une image.
  python android/tools/gen_faille_font.py      -> android/assets/mobile/fonts/faille.woff"""
import math
import os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mobile", "fonts", "faille.woff")
H, T, t, S = 700, 112, 44, 34                       # hauteur des capitales, plein, délié, débord des empattements


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def cw(p):
    return p if area(p) < 0 else p[::-1]            # TrueType : plein = sens horaire (les contours qui se chevauchent s'additionnent)


def arc(x0, y0, cx, cy, x1, y1, n=5):
    return [((1 - k) ** 2 * x0 + 2 * (1 - k) * k * cx + k * k * x1, (1 - k) ** 2 * y0 + 2 * (1 - k) * k * cy + k * k * y1) for k in (i / n for i in range(n + 1))]


def stem(x, w=T, y0=0, y1=H, bot=1, top=1, s=S):
    """fût vertical, empattements concaves en coin"""
    L, R = [], []
    if bot:
        L += [(x - s, y0)] + arc(x - s, y0 + 14, x - 2, y0 + 26, x, y0 + 84); R += [(x + w + s, y0)] + arc(x + w + s, y0 + 14, x + w + 2, y0 + 26, x + w, y0 + 84)
    else:
        L += [(x, y0)]; R += [(x + w, y0)]
    if top:
        L += arc(x, y1 - 84, x - 2, y1 - 26, x - s, y1 - 14) + [(x - s, y1)]; R += arc(x + w, y1 - 84, x + w + 2, y1 - 26, x + w + s, y1 - 14) + [(x + w + s, y1)]
    else:
        L += [(x, y1)]; R += [(x + w, y1)]
    return L + R[::-1]


def diag(x0, y0, x1, y1, w):
    """trait oblique ; w = largeur horizontale"""
    return [(x0, y0), (x1, y1), (x1 + w, y1), (x0 + w, y0)]


def foot(x, w, y, up):
    """empattement seul, au bout d'une oblique"""
    d = 1 if up else -1
    return [(x - S, y)] + arc(x - S, y + 13 * d, x + w * .3, y + 18 * d, x + w * .5, y + 60 * d) + arc(x + w * .5, y + 60 * d, x + w * .7, y + 18 * d, x + w + S, y + 13 * d) + [(x + w + S, y)]


def arm(x0, x1, y, dy, beak):
    """barre horizontale terminée par un bec (dy = +1 vers le haut, -1 vers le bas, 0 = bec double)"""
    h = t
    if dy > 0:
        return [(x0, y), (x1 + 10, y), (x1 + 26, y + beak)] + arc(x1 + 14, y + beak, x1 - 14, y + h + 4, x1 - 90, y + h) + [(x0, y + h)]
    if dy < 0:
        return [(x0, y), (x0, y - h)] + arc(x1 - 90, y - h, x1 - 14, y - h - 4, x1 + 14, y - beak) + [(x1 + 26, y - beak), (x1 + 10, y)]
    m = y + h / 2
    return [(x0, y), (x0, y + h)] + arc(x1 - 60, y + h, x1 - 14, y + h, x1 - 4, m + beak) + [(x1 + 12, m + beak), (x1 + 12, m - beak)] + arc(x1 - 4, m - beak, x1 - 14, y, x1 - 60, y)


def ell(cx, cy, rx, ry, a0=0, a1=360, n=44, tilt=0):
    out = []
    for i in range(n + (0 if a1 - a0 == 360 else 1)):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * math.cos(tilt) - y * math.sin(tilt), cy + x * math.sin(tilt) + y * math.cos(tilt)))
    return out


def ring(cx, cy, rx, ry):
    return [cw(ell(cx, cy, rx, ry)), cw(ell(cx, cy, rx - T - 4, ry - t + 6, tilt=math.radians(-7)))[::-1]]


def bowl(x, y0, y1, r):
    """panse à droite d'un fût : contour extérieur et contrepoinçon"""
    cy, ry = (y0 + y1) / 2, (y1 - y0) / 2
    out = [(x, y0)] + ell(x + r * .42, cy, r * .58, ry, -90, 90, 26) + [(x, y1)]
    inn = [(x + 1, y0 + t)] + ell(x + r * .42, cy, r * .58 - T + 6, ry - t, -90, 90, 26) + [(x + 1, y1 - t)]
    return [cw(out), cw(inn)[::-1]]


def stroke(pts, ws, n=64):
    """tracé d'épaisseur variable le long d'une courbe (Catmull-Rom) : S, 2, 3…"""
    P = [pts[0]] + pts + [pts[-1]]; W = [ws[0]] + ws + [ws[-1]]; L, R, seg = [], [], len(pts) - 1
    cr = lambda a, b, c, d, k: .5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3)
    pos = []
    for i in range(n + 1):
        u = i / n * seg; s = min(int(u), seg - 1); k = u - s
        pos.append((cr(*[P[s + j][0] for j in range(4)], k), cr(*[P[s + j][1] for j in range(4)], k), W[s + 1] + (W[s + 2] - W[s + 1]) * (k * k * (3 - 2 * k))))
    for i, (x, y, w) in enumerate(pos):
        a, b = pos[max(0, i - 1)], pos[min(n, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; d = math.hypot(dx, dy) or 1
        L.append((x - dy / d * w / 2, y + dx / d * w / 2)); R.append((x + dy / d * w / 2, y - dx / d * w / 2))
    return L + R[::-1]


def cshape(cx, w, a=42):
    """C : anneau ouvert à droite, becs verticaux"""
    rx, ry = w / 2, H / 2 + 12
    o = ell(cx, H / 2, rx, ry, a, 360 - a, 50)
    i = ell(cx + 14, H / 2, rx - T - 2, ry - t, a + 8, 360 - a - 8, 50)
    x1 = o[0][0]
    return [o + [(x1 + 22, o[-1][1] + 40), (x1 + 4, o[-1][1] + 42)] + i[::-1] + [(x1 + 4, o[0][1] - 42), (x1 + 22, o[0][1] - 40)]]


B = 60                                              # approche
G = {}


def g(ch, adv, *cs):
    G[ch] = (adv, [c if isinstance(c, tuple) else (c, False) for c in cs])


def raw(cs):
    return [(c, True) for c in cs]                  # sens déjà réglé (contrepoinçons)


X = B
g("I", 2 * B + T, stem(X))
g("L", 500, stem(X), arm(X, 440, 0, 1, 170))
g("E", 520, stem(X), arm(X, 440, 0, 1, 160), arm(X, 440, H, -1, 150), arm(X, 370, 338, 0, 62))
g("F", 490, stem(X), arm(X, 430, H, -1, 160), arm(X, 370, 330, 0, 66))
g("T", 580, stem(290 - T / 2, top=0), arm(290, 530, H, -1, 160), [(580 - x, y) for x, y in arm(290, 530, H, -1, 160)])
g("H", 680, stem(X), stem(680 - B - T), [(X, 335), (X, 335 + t), (620, 335 + t), (620, 335)])
g("N", 700, stem(X + 4, t + 6), stem(700 - B - t - 6, t + 6, bot=0), diag(700 - B - T - 34, -12, X - 10, H, T + 44))
g("M", 840, stem(X + 4, t + 6), stem(840 - B - T), diag(388, -8, X + 4, H, T + 22), diag(392, -8, 840 - B - T + 8, H, t + 14))
g("V", 680, diag(292, -14, 44, H, T + 22), diag(318, -14, 572, H, t + 12), foot(44, T + 22, H, False), foot(572, t + 12, H, False))
g("A", 700, diag(590 - T + 6, 0, 290, H + 14, T + 22), diag(62, 0, 320, H + 14, t + 14), [(170, 210), (170, 210 + t), (520, 210 + t), (520, 210)], foot(62, t + 14, 0, True), foot(590 - T + 6, T + 22, 0, True))
g("Y", 660, stem(330 - T / 2, y1=330, top=0), diag(330 - T / 2, 290, 44, H, T + 26), diag(330 + T / 2 - t - 12, 290, 560, H, t + 12), foot(44, T + 26, H, False), foot(560, t + 12, H, False))
g("X", 680, diag(470, 0, 60, H, T + 30), diag(78, 0, 550, H, t + 12), foot(60, T + 30, H, False), foot(550, t + 12, H, False), foot(470, T + 30, 0, True), foot(78, t + 12, 0, True))
g("W", 960, diag(250, -14, 40, H, T + 14), diag(274, -14, 480, H, t + 10), diag(650, -14, 420, H, T + 14), diag(674, -14, 860, H, t + 10), foot(40, T + 14, H, False), foot(860, t + 10, H, False))
g("Z", 580, arm(90, 490, 0, 1, 150), [(580 - x, H - y) for x, y in arm(90, 490, 0, 1, 150)], diag(60, 0, 368, H, T + 34))
g("K", 660, stem(X), diag(X + T - 10, 300, 500, H, t + 14), diag(500, 0, 236, 412, T + 34), foot(500, t + 14, H, False), foot(500, T + 34, 0, True))
g("O", 760, *raw(ring(380, H / 2, 325, H / 2 + 14)))
g("Q", 760, *raw(ring(380, H / 2, 325, H / 2 + 14)), [(380, 130), (470, 130), (720, -120), (600, -120)])
g("C", 660, *cshape(370, 630))
g("G", 720, *cshape(370, 630), stem(520, T - 6, 20, 330, bot=0))
g("D", 720, stem(X), *raw(bowl(X + T / 2, 0, H, 560)))
g("P", 570, stem(X), *raw(bowl(X + T / 2, 300, H, 420)))
g("B", 600, stem(X), *raw(bowl(X + T / 2, 345, H, 390)), *raw(bowl(X + T / 2, 0, 345 + t, 450)))
g("R", 640, stem(X), *raw(bowl(X + T / 2, 318, H, 420)), diag(484, 0, 262, 345, T + 22), foot(484, T + 22, 0, True))
g("U", 700, stem(X, y0=230, bot=0), stem(700 - B - t - 8, t + 8, y0=230, bot=0), stroke([(X + T / 2, 240), (X + T / 2 + 14, 110), (300, 14), (480, 40), (700 - B - t / 2 - 4, 130), (700 - B - t / 2 - 4, 240)], [T, T, 70, 50, t + 8, t + 8]))
g("J", 400, stem(400 - B - T, y0=150, bot=0), stroke([(400 - B - T / 2, 170), (270, 40), (170, -60), (60, -70)], [T, T - 12, 60, 24]))
g("S", 560, stroke([(462, 560), (400, 668), (270, 694), (130, 640), (110, 500), (270, 378), (420, 270), (456, 150), (350, 22), (200, 4), (84, 120)], [34, 46, 46, 84, T, T + 8, T, 92, 50, 44, 34]),
  [(440, 520), (478, 520), (478, 700), (456, 700)], [(70, 0), (92, 0), (110, 178), (70, 178)])
G[" "] = (270, [])
g("'", 220, [(80, H), (80 + 80, H), (124, 500), (104, 500)])
g("!", 290, [(84, H), (206, H), (164, 214), (126, 214)], ell(145, 66, 68, 68, n=20))
g("?", 500, stroke([(70, 560), (150, 680), (290, 680), (390, 560), (330, 420), (232, 330), (228, 214)], [36, 44, 60, T, 96, 60, 40]), ell(232, 66, 68, 68, n=20))
g("-", 380, [(60, 270), (60, 270 + 64), (320, 270 + 64), (320, 270)])
g("0", 660, *raw(ring(330, H / 2, 275, H / 2 + 14)))
g("1", 400, stem(170, top=0), [(170, H), (190, H), (190, 590), (70, 560), (70, 590)])
g("2", 560, stroke([(90, 530), (170, 680), (330, 690), (420, 560), (330, 380), (90, 30)], [36, 50, 60, T, 90, 60]), arm(70, 470, 0, 1, 150))
g("3", 540, stroke([(90, 590), (200, 694), (350, 660), (390, 540), (300, 400), (190, 372)], [36, 48, 80, T - 8, 60, 40]), stroke([(190, 372), (340, 350), (430, 210), (340, 40), (200, 4), (70, 100)], [40, 60, T, 70, 46, 36]))
g("4", 600, stem(350, top=0), diag(40, 190, 350, H, T), [(40, 170), (40, 170 + t + 8), (560, 170 + t + 8), (560, 170)])
g("5", 540, [(130, H), (440, H), (462, H - 78), (130, H - 78)], [(130, H), (130 + t, H), (130 + t, 380), (130, 380)], stroke([(140, 380), (300, 440), (430, 300), (400, 100), (230, 4), (74, 90)], [44, 60, T, 92, 46, 36]))
for a, b, acc in (("É", "E", [(230, 745), (290, 745), (420, 880), (320, 880)]), ("È", "E", [(330, 745), (270, 745), (140, 880), (240, 880)]), ("À", "A", [(390, 760), (330, 760), (200, 890), (300, 890)]), ("Î", "I", [(20, 750), (66, 750), (116, 820), (166, 750), (212, 750), (140, 885), (92, 885)])):
    G[a] = (G[b][0], G[b][1] + [(acc, False)])


def main():
    names, cmap, glyphs, met = [".notdef"], {}, {}, {".notdef": (500, 0)}
    glyphs[".notdef"] = TTGlyphPen(None).glyph()
    for ch, (adv, cs) in G.items():
        n = "uni%04X" % ord(ch); names.append(n); cmap[ord(ch)] = n
        if ch.lower() != ch:
            cmap[ord(ch.lower())] = n
        pen = TTGlyphPen(None)
        for pts, fixed in cs:
            p = [(round(x), round(y)) for x, y in (pts if fixed else cw(pts))]
            pen.moveTo(p[0]); [pen.lineTo(q) for q in p[1:]]; pen.closePath()
        glyphs[n] = pen.glyph(); met[n] = (adv, 0)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    gl = fb.font["glyf"]; fb.setupHorizontalMetrics({n: (a, getattr(gl[n], "xMin", 0) or 0) for n, (a, _) in met.items()})
    fb.setupHorizontalHeader(ascent=900, descent=-150); fb.setupNameTable({"familyName": "Faille", "styleName": "Regular", "copyright": "DualPulse"})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-150, usWinAscent=920, usWinDescent=160); fb.setupPost()
    fb.font.flavor = "woff"; fb.save(OUT); print(OUT, os.path.getsize(OUT), "octets")


if __name__ == "__main__":
    main()
