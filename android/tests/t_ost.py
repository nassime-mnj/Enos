"""OST des parties (js/chess_ost.js, audio/ost/lethe_N.mp3) : l'album « Lethe » découpé en 8 morceaux, chacun en sections d'intensité (1 calme, 2 tension,
3 climax) ; la musique suit la partie (calme en ouverture, bascule en climax quand ça chauffe, redescend), réglage « chess.ost », les thèmes passent avant,
arène « OST » des combats, baissée quand un bot parle, coupée en quittant."""
from mobile_common import *

A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    ev = pg.evaluate
    T = ev("ENOS.chessOst.TRACKS")
    check(len(T) == 8, "8 morceaux")
    bad = []
    for i, t in enumerate(T):
        s = t["s"]
        if s[0][0] != 0 or abs(s[-1][1] - t["d"]) > 0.2 or any(s[k][1] != s[k + 1][0] for k in range(len(s) - 1)) or any(x[2] not in (1, 2, 3) for x in s): bad.append(i + 1)
    check(not bad, "sections continues, de 0 à la fin, niveaux 1-3 : %s" % bad)
    check(sum(1 for t in T if any(x[2] == 1 for x in t["s"])) >= 6 and sum(1 for t in T if any(x[2] == 3 for x in t["s"])) == 8, "des passages calmes et des climax dans les morceaux")
    durs = ev("""async (T) => Promise.all(T.map((t) => new Promise((res) => { const a = new Audio(t.f); a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(-1); })))""", T)
    check(all(abs(d - t["d"]) < 1.5 for d, t in zip(durs, T)), "les 8 mp3 se décodent, durées attendues : %s" % [round(d) for d in durs])
    # ---- partie contre un bot : OST calme au départ
    ev("ENOS.settings.set('chess.ost', true); ENOS.settings.set('chess.host', 'enos')")
    ev(A + ".launch('coach', {color: 'w', elo: 800})"); pg.wait_for_timeout(800); ev(A + ".g.paused = true")
    st = ev("ENOS.chessOst.state()")
    check(st["on"] and st["want"] == 1 and st["goal"][2] == 1, "début de partie : OST lancée, section calme (%s)" % st)
    # ---- ça chauffe : échec, prise, brillant, gros écart d'évaluation -> climax
    ev("""() => { const g = %s.g; g.moves = Array.from({ length: 22 }, (_, i) => ({ san: 'a3', ew: 20 })); g.evalW = 20;
        ENOS.chessOst.feed(g, { san: 'Bxf7+', ew: 40, key: 'good' }); ENOS.chessOst.feed(g, { san: 'Nxe5', ew: 380, key: 'brilliant' }); }""" % A)
    pg.wait_for_timeout(700)
    st = ev("ENOS.chessOst.state()")
    check(st["want"] == 3 and st["goal"][2] == 3, "échec + prise + brillant : bascule vers un climax (%s)" % st)
    # ---- ça se calme : des coups tranquilles -> la tension retombe (ouverture : calme)
    ev("""() => { const g = %s.g; g.moves = Array.from({ length: 6 }, () => ({ san: 'a3', ew: 20 })); g.evalW = 20; for (let i = 0; i < 8; i++) ENOS.chessOst.feed(g, { san: 'h3', ew: 380, key: 'good' }); }""" % A)
    check(ev("ENOS.chessOst.state().want") == 1, "coups tranquilles : la musique redescend")
    ev("""() => { const g = %s.g; g.moves = Array.from({ length: 30 }, () => ({ san: 'a3', ew: 20 })); ENOS.chessOst.feed(g, { san: 'h4', ew: 380, key: 'good' }); }""" % A)
    check(ev("ENOS.chessOst.state().want") == 2, "milieu de partie calme : tension (niveau 2)")
    # ---- un bot parle : la musique baisse
    t0 = ev("ENOS.chessOst.state().target"); ev("ENOS.musicDuck(true)"); t1 = ev("ENOS.chessOst.state().target"); ev("ENOS.musicDuck(false)")
    check(t1 < t0 * 0.5, "un bot parle : OST baissée (%.2f -> %.2f)" % (t0, t1))
    # ---- fin de partie, puis retour à l'accueil : coupée
    ev("document.querySelector('#df-back').click()"); pg.wait_for_timeout(300)
    check(not ev("ENOS.chessOst.state().on"), "retour à l'accueil : OST coupée")
    # ---- réglage coupé : rien
    ev("ENOS.settings.set('chess.ost', false)"); ev(A + ".launch('coach', {color: 'w', elo: 800})"); pg.wait_for_timeout(500)
    check(not ev("ENOS.chessOst.state().on"), "réglage « Coupée » : pas d'OST")
    ev("document.querySelector('#df-back').click()"); ev("ENOS.settings.set('chess.ost', true)")
    # ---- le thème d'E.N.O.S. passe avant
    ev(A + ".launch('enos', {color: 'w', pow: 10})"); pg.wait_for_timeout(900)
    check(not ev("ENOS.chessOst.state().on") and ev("!!ENOS._fish && /enos\\/ost/.test(ENOS._fish.src)"), "contre E.N.O.S. : son thème, pas l'OST")
    ev("document.querySelector('#df-back').click()")
    # ---- combats : arène « OST » ; « sans arène » = silence
    ev(A + ".launch('combat', {color: 'w', cw: 'nasko', cb: 'lelex', arena: 'ost'})"); pg.wait_for_timeout(600)
    check(ev("ENOS.chessOst.state().on"), "combat, arène OST : la musique suit le combat")
    ev(A + ".launch('combat', {color: 'w', cw: 'nasko', cb: 'lelex', arena: 'none'})"); pg.wait_for_timeout(600)
    check(not ev("ENOS.chessOst.state().on"), "combat sans arène : pas de musique")
    ev("document.querySelector('#df-back').click()")
    # ---- feuille de lancement : le choix est proposé et enregistré
    check(ev("ENOS.settings.get('chess.ost', true)") is True, "réglage conservé")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
