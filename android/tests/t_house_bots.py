"""Anciens bots maison des Défis (js/house_bots.js + règles dans js/m_defis.js) : V.O.I.D. (pièces invisibles) et T.I.K. (10 s par coup),
mis de côté au laboratoire (réglage bots.lab, coupé par défaut) depuis la refonte du roster. A.X.E.L., M.I.R.A., K.A.R.M.A. ont été supprimés."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp") + "/"
API = "document.querySelector('#tool-defis .suite-body')._api"
IDS = ["void", "tik"]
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
      if (B.mira || B.axel || B.karma || L.mira || L.axel || L.karma) out.push('anciens bots encore présents');
      return out; }""", [IDS, KINDS])
    check(not miss, "répliques complètes de V.O.I.D. et T.I.K., anciens bots supprimés : %s" % miss[:5])
    open_tool(pg, "defis")
    tiles = [pg.locator('.df-mode[data-m="%s"]' % i).count() for i in IDS]
    check(tiles == [0, 0], "laboratoire coupé : pas de tuile V.O.I.D. / T.I.K. : %s" % tiles)
    ev("ENOS.settings.set('bots.lab', true); ENOS.defisHome()")
    tiles = [pg.locator('.df-mode[data-m="%s"]' % i).count() for i in IDS]
    check(tiles == [1, 1], "laboratoire allumé : 2 tuiles : %s" % tiles)
    imgs = ev("""(ids) => Promise.all(ids.map((i) => new Promise((r) => { const im = new Image(); im.onload = () => r(im.naturalWidth); im.onerror = () => r(0); im.src = 'img/bots/' + i + '.png'; })))""", IDS)
    check(all(w >= 256 for w in imgs), "icônes présentes : %s" % imgs)
    pg.screenshot(path=SH + "house_0_tuiles.png")
    roster = [pg.locator('.df-mode[data-m="%s"]' % i).count() for i in ("grin", "titan", "echo")]
    check(roster == [1, 1, 1], "tuiles G.R.I.N., T.I.T.A.N., E.C.H.O. (publiques) : %s" % roster)
    pg.locator('.df-mode[data-m="combat"]').first.click()
    pg.wait_for_selector("#su-cw")
    opts = ev("[...document.querySelectorAll('#su-cw option')].map((o) => o.value)")
    check(all(x in opts for x in ("grin", "titan", "echo", "void", "tik")), "Combat de bots : le roster et les bots du laboratoire sont proposés")
    ev("ENOS.ui.closeSheet(true)")
    pg.wait_for_timeout(300)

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

    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
