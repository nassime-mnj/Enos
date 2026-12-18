"""Boss E.N.O.S. (1.183, refait en 1.184 : l'œil de sa visite + canons projetés ; js/enos_boss.js) : le joueur fait PAT → l'interface s'éteint, le roi devient l'âme, E.N.O.S. devient boss.
Fichiers, réglage « defi.boss », victoire (récompense une fois par jour), défaite, « PASSER », textes sans référence religieuse,
et le vrai déclenchement dans une partie des Défis (pat de Sam Loyd en 10 coups, joué par le joueur)."""
import re
import time
from mobile_common import *

errs = []
B = "ENOS.enosBoss"
RUN = "(o) => { window.__r = null; ENOS.enosBoss.run(o).then((r) => { window.__r = r; }); return 1; }"
LOYD = "e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6".split()   # 10. Qe6 = pat


def wait_result(pg, ms=30000):
    pg.wait_for_function("window.__r", timeout=ms)
    return pg.evaluate("window.__r")


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate

    # ---- module, image de l'œil (la même que sa visite quand on gaffe), SFX facultatifs
    check(ev("typeof %s.run" % B) == "function", "module chargé")
    check(ev("!!(ENOS.animIcons && ENOS.animIcons.draw)"), "icône animée d'E.N.O.S. disponible")

    # ---- réglage
    check(ev("%s.on()" % B) is True, "actif par défaut")
    ev("ENOS.settings.set('defi.boss', false)")
    check(ev("%s.on()" % B) is False, "réglage coupé → pas de boss")
    ev("ENOS.settings.set('defi.boss', true)")

    # ---- textes : courts, sans référence religieuse
    lines = ev("[].concat(...Object.values(%s.LINES))" % B)
    bad = [l for l in lines if re.search(r"\b(dieu|dieux|divin|enfer|paradis|ange|démon|diable|prière|miracle|âme|sacré|bénédiction|god|hell|heaven)\b", l, re.I)]
    check(not bad, "aucune référence religieuse (%s)" % bad)
    check(max(len(l) for l in lines) <= 60, "répliques courtes (max %d caractères)" % max(len(l) for l in lines))

    # ---- victoire : la dernière vague, temps accéléré, invulnérable → survit ; récompense une seule fois par jour
    ev("ENOS.settings.set('boss.day', '')")
    bal0 = ev("ENOS.eco.bal()")
    ev(RUN, {"color": "w", "_god": True, "_mute": True, "_wave": 7, "_speed": 4})
    pg.wait_for_timeout(600)
    check(ev("!!document.querySelector('.eboss canvas')"), "calque plein écran affiché")
    px = ev("""(() => { const c = document.querySelector('.eboss canvas'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, r = 0;
        for (let i = 0; i < d.length; i += 4 * 97) { n++; if (d[i] > 120 && d[i + 1] < 60) r++; } return [n, r]; })()""")
    check(px[1] > 20, "le boss est dessiné (pixels rouges : %d / %d)" % (px[1], px[0]))
    r = wait_result(pg)
    check(r["survived"] is True and r["skipped"] is False, "victoire : %s" % r)
    check(r["reward"] == 150 and ev("ENOS.eco.bal()") == bal0 + 150, "récompense 150 Enyx")
    pg.wait_for_timeout(600)
    check(not ev("!!document.querySelector('.eboss')"), "calque retiré à la fin")
    ev(RUN, {"color": "w", "_god": True, "_mute": True, "_wave": 7, "_speed": 4})
    r = wait_result(pg)
    check(r["survived"] and r["reward"] == 0, "deuxième victoire du jour : pas de récompense (%s)" % r)

    # ---- canons : ils se projettent pendant la vague des rangées / colonnes, chacun porte son rayon
    ev(RUN, {"color": "w", "_god": True, "_mute": True, "_wave": 1, "_speed": 1})
    pg.wait_for_function("ENOS.enosBoss._state && ENOS.enosBoss._state.cannons.length > 0", timeout=8000)
    n = ev("[ENOS.enosBoss._state.cannons.length, ENOS.enosBoss._state.beams.filter((b) => b.c).length]")
    check(n[0] > 0 and n[1] >= n[0], "canons projetés avec leurs rayons (%s)" % n)
    # calés sur la musique : chaque canon tire sur un temps de la grille (190 BPM)
    off = ev("""(() => { const g = ENOS.enosBoss.GRID, b = 60 / g.BPM; return ENOS.enosBoss._state.cannons.map((c) => { const k = (c.fireM - g.M0) / b; return Math.abs(k - Math.round(k)); }); })()""")
    check(off and max(off) < 0.12, "tirs sur les temps de la musique (écarts en temps : %s)" % [round(v, 3) for v in off])
    check(ev("[...document.images].length >= 0") is not None and pg.request.get(URL + "img/boss/canon_ouvert.webp").ok, "dessins des canons présents")
    pg.wait_for_timeout(900)
    px = ev("""(() => { const c = document.querySelector('.eboss canvas'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let r = 0;
        for (let i = 0; i < d.length; i += 4 * 53) if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) r++; return r; })()""")
    check(px > 5, "rayons / éclats dessinés (pixels très clairs : %d)" % px)
    ev("ENOS.enosBoss._end(true)")
    wait_result(pg)

    # ---- défaite : vie à 1, le premier coup achève le roi
    ev(RUN, {"color": "b", "_mute": True, "_wave": 0, "_speed": 2})
    pg.wait_for_timeout(300)
    ev("%s._state.hp = 1" % B)
    r = wait_result(pg, 40000)
    check(r["survived"] is False and r["hp"] == 0 and not r["skipped"], "défaite : %s" % r)
    st = ev("ENOS.settings.get('boss.stats', null)")
    check(st and st["tries"] >= 3 and st["wins"] >= 2, "statistiques : %s" % st)

    # ---- PASSER
    ev(RUN, {"color": "w", "_mute": True})
    pg.wait_for_selector(".eboss-skip.on", timeout=5000)
    pg.click(".eboss-skip")
    r = wait_result(pg)
    check(r["skipped"] is True and r["survived"] is False, "PASSER : %s" % r)

    # ---- dans une vraie partie : le joueur fait pat → le boss apparaît, la partie reste nulle
    open_tool(pg, "defis")
    moves = [{"uci": u, "san": u, "color": "wb"[i % 2], "q": {"key": "good", "label": "Bon", "loss": 0}, "ew": 0} for i, u in enumerate(LOYD)]
    ev("""(mv) => document.querySelector('#tool-defis .suite-body')._api.launch('enos', { color: 'w', resume: { moves: mv, t: Date.now(), chat: [] } })""", moves)
    pg.wait_for_timeout(1500)
    pg.locator('#df-board [data-sq="c8"]').click()
    pg.locator('#df-board [data-sq="e6"]').click()
    try:
        pg.wait_for_selector(".eboss", timeout=15000)
        ok = True
    except Exception:
        ok = False
    check(ok, "pat du joueur → boss E.N.O.S.")
    if ok:
        pg.wait_for_selector(".eboss-skip.on", timeout=5000)
        pg.click(".eboss-skip")
        pg.wait_for_timeout(1500)
        txt = ev("document.querySelector('#df-game') ? document.querySelector('#df-game').innerText : ''")
        check(bool(re.search(r"[Pp]at", txt)), "la partie se termine en pat (nulle)")

    check(not errs, "aucune erreur JS (%s)" % errs[:3])
    b.close()

print("\nÉCHECS :", BAD if BAD else "aucun")
