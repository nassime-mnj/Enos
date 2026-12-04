"""Bots maison des Défis (js/house_bots.js + règles dans js/m_defis.js) : V.O.I.D. (pièces invisibles), M.I.R.A. (miroir),
T.I.K. (10 s par coup), A.X.E.L. (+100 Elo par coup), K.A.R.M.A. (joue aussi bien que toi). Tuiles, répliques, vraies parties."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp") + "/"
API = "document.querySelector('#tool-defis .suite-body')._api"
IDS = ["void", "mira", "tik", "axel", "karma"]
KINDS = ["greet", "chat", "good", "super", "check", "check_received", "bot_brilliant", "bot_blunder", "h_brilliant", "h_blunder", "mate_win", "mate_lose", "draw", "reply"]
errs = []


def start(pg, bid):
    pg.evaluate(API + ".launch('%s', {color: 'w'})" % bid)
    pg.wait_for_selector("#df-board .cb-sq"); pg.wait_for_timeout(400)
    pg.wait_for_selector(".df-vs", state="detached", timeout=10000)


def play(pg, u):
    pg.click('#df-board [data-sq="%s"]' % u[:2]); pg.click('#df-board [data-sq="%s"]' % u[2:4])


def wait_reply(pg, n):
    for _ in range(120):
        if pg.evaluate("%s.g.moves.length >= %d || !!%s.g.over" % (API, n, API)): return True
        if pg.locator(".sheet button >> text=CONTINUER").count(): pg.click(".sheet button >> text=CONTINUER")
        pg.wait_for_timeout(250)
    return False


def my_turn(pg):
    pg.wait_for_function("(() => { const g = %s.g; return g.over || (g.ch.turn() === 'w' && !g.busy); })()" % API, timeout=60000)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    # ---- répliques : chaque bot a toutes les familles de base, ses spéciales, et il est inscrit dans le chat des bots
    miss = ev("""([ids, kinds]) => { const L = window.ENOS_BOT_LINES, B = ENOS.botChat.bots, out = [];
      ids.forEach((id) => { if (!B[id]) out.push(id + ' absent du chat'); kinds.forEach((k) => { if (!(L[id] && L[id][k] && L[id][k].length)) out.push(id + '.' + k); }); });
      [['mira', 'mira_copy'], ['mira', 'mira_break'], ['tik', 'tik_hurry'], ['tik', 'tik_timeout'], ['axel', 'axel_up'], ['karma', 'karma_blunder'], ['karma', 'karma_best']]
        .forEach(([id, k]) => { if (!(L[id][k] && L[id][k].length)) out.push(id + '.' + k); });
      if (L.axel.axel_up.length !== 4) out.push('axel_up != 4');
      return out; }""", [IDS, KINDS])
    check(not miss, "répliques complètes des 5 bots maison : %s" % miss[:5])
    open_tool(pg, "defis")
    tiles = [pg.locator('.df-mode[data-m="%s"]' % i).count() for i in IDS]
    check(tiles == [1] * 5, "5 tuiles dans les Défis : %s" % tiles)
    fam = ev("""(() => { const t = [...document.querySelectorAll('#df-home .df-mode')].map((x) => x.dataset.m); const e = t.indexOf('enos'); return t.slice(e + 1, e + 6); })()""")
    check(fam == IDS, "rangés juste après E.N.O.S. : %s" % fam)
    imgs = ev("""(ids) => Promise.all(ids.map((i) => new Promise((r) => { const im = new Image(); im.onload = () => r(im.naturalWidth); im.onerror = () => r(0); im.src = 'img/bots/' + i + '.png'; })))""", IDS)
    check(all(w >= 256 for w in imgs), "icônes présentes : %s" % imgs)
    pg.screenshot(path=SH + "house_0_tuiles.png")

    # ---- V.O.I.D. : ses pièces sont invisibles (sauf son roi, ce que tu peux prendre, sa dernière pièce bougée)
    start(pg, "void")
    vis = ev("document.querySelectorAll('#df-board img.pce').length")
    blk = ev("[...document.querySelectorAll('#df-board img.pce')].filter((n) => n.dataset.p === n.dataset.p.toLowerCase()).map((n) => n.dataset.p)")
    check(vis == 17 and blk == ["k"], "V.O.I.D. : au départ, seul son roi est visible (%d pièces affichées, noires : %s)" % (vis, blk))
    play(pg, "e2e4")
    check(wait_reply(pg, 2), "V.O.I.D. répond")
    pg.wait_for_timeout(500)
    blk = ev("[...document.querySelectorAll('#df-board img.pce')].filter((n) => n.dataset.p === n.dataset.p.toLowerCase()).length")
    sanb = ev("[...document.querySelectorAll('#df-board ~ * .df-mv, .df-moves span')].map((x) => x.textContent).join(' ')")
    check(1 <= blk <= 3, "après son coup : roi + pièce qu'il vient de bouger (+ prise éventuelle) seulement : %d" % blk)
    check(ev("%s.g.pl.b.elo" % API) == 2000, "V.O.I.D. 2000 Elo")
    pg.screenshot(path=SH + "house_1_void.png")

    # ---- M.I.R.A. : e2e4 -> e7e5 (le reflet est un bon coup)
    start(pg, "mira")
    play(pg, "e2e4")
    check(wait_reply(pg, 2), "M.I.R.A. répond")
    u = ev("%s.g.moves[1].uci" % API)
    check(u == "e7e5", "M.I.R.A. joue le reflet de e2e4 : %s" % u)
    my_turn(pg); play(pg, "g1f3"); wait_reply(pg, 4)
    u = ev("%s.g.moves[3].uci" % API)
    check(u == "g8f6", "puis le reflet de Cf3 : %s" % u)
    pg.screenshot(path=SH + "house_2_mira.png")

    # ---- T.I.K. : sans coup en 10 s, il joue à ta place (un coup légal au hasard)
    start(pg, "tik")
    my_turn(pg)
    pg.wait_for_timeout(1500)
    st = ev("document.querySelector('#tool-defis .df-status, #df-status') ? document.querySelector('#tool-defis .df-status, #df-status').textContent : document.body.innerText.match(/⏱ \\d+ s/) ? document.body.innerText.match(/⏱ \\d+ s/)[0] : ''")
    check("⏱" in st, "chrono affiché : %s" % st[:40])
    pg.screenshot(path=SH + "house_3_tik.png")
    pg.wait_for_function("%s.g.moves.length >= 1" % API, timeout=15000)
    check(ev("%s.g.moves[0].color" % API) == "w", "le temps écoulé : un coup a été joué pour toi (%s)" % ev("%s.g.moves[0].san" % API))
    check(wait_reply(pg, 2), "puis T.I.K. répond")

    # ---- A.X.E.L. : 400 Elo, +100 par coup
    start(pg, "axel")
    check(ev("%s.g.pl.b.elo" % API) == 400, "A.X.E.L. commence à 400 Elo")
    for i, u in enumerate(["e2e4", "d2d4", "g1f3"]):
        my_turn(pg)
        if ev(API + ".g.over"): break
        u = ev("([w]) => { const ms = %s.g.ch.moves({verbose: true}); const m = ms.find((x) => x.from + x.to === w) || ms[0]; return m.from + m.to; }" % API, [u])
        play(pg, u); wait_reply(pg, 2 * i + 2)
    e = ev("%s.g.pl.b.elo" % API)
    check(e == 700, "après 3 coups : 700 Elo (%s)" % e)
    pg.screenshot(path=SH + "house_4_axel.png")

    # ---- K.A.R.M.A. : bon coup -> il joue juste ; grosse gaffe -> il en fait une de même taille
    start(pg, "karma")
    play(pg, "e2e4")
    check(wait_reply(pg, 2), "K.A.R.M.A. répond à un bon coup")
    l1 = ev("%s.g.moves[1].loss || 0" % API)
    check(l1 <= 60, "réponse juste à un bon coup (perte %s cp)" % l1)
    my_turn(pg)
    play(pg, "d1h5"); wait_reply(pg, 4)
    my_turn(pg)
    gave = ev("(() => { const g = %s.g; return g.moves.length; })()" % API)
    check(gave >= 4, "K.A.R.M.A. continue la partie")
    pg.screenshot(path=SH + "house_5_karma.png")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
