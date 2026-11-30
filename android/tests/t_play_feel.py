"""Scène de jeu des Défis (téléphone) : plateau bord à bord, immobile quand le bot parle, tout visible sans défiler, en-tête et onglets masqués pendant
la partie puis rendus ; déplacement : la pièce se soulève, laisse une traînée, se pose ; case d'arrivée marquée."""
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
with sync_playwright() as pw:
    kw = {"executable_path": os.environ.get("CHROMIUM") or "/opt/pw-browsers/chromium"}
    b = pw.chromium.launch(args=["--no-sandbox"], **kw); ctx = b.new_context(viewport={"width": 360, "height": 756})
    pg = open_app(ctx, errs); open_tool(pg, "defis")
    A = "document.querySelector('#tool-defis .suite-body')._api"
    R = lambda s: pg.evaluate("(s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }", s)
    check(not pg.evaluate("document.documentElement.classList.contains('ingame')") and R("#tabbar")[3] > 0, "hors partie : barre d'onglets visible")
    pg.evaluate(A + ".launch('enos', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(1200)
    bd = R("#df-board"); bt = R("#df-btns")
    check(pg.evaluate("document.documentElement.classList.contains('ingame')"), "en partie : scène de jeu active")
    check(bd[0] == 0 and bd[2] == 360, "plateau bord à bord : %s px sur 360" % bd[2])
    check(R("#top")[3] == 0 and R("#tabbar")[3] == 0, "en-tête et barre d'onglets masqués pendant la partie")
    check(bt[1] + bt[3] <= 756 and R("#df-back")[1] >= 0, "tout tient à l'écran sans défiler (boutons jusqu'à %s / 756)" % (bt[1] + bt[3]))
    check(len(set(pg.evaluate("[...document.querySelectorAll('#df-btns .btn')].map((x) => Math.round(x.getBoundingClientRect().top))"))) == 1, "actions sur une seule ligne")
    # le bot parle longuement : rien ne bouge
    tops = [R("#df-board")[1]]
    pg.evaluate("(() => { const b = document.querySelector('#df-botchat .bot-bubble'), t = document.querySelector('#df-botchat .bot-t'); b.hidden = false; t.textContent = 'Tu hésites entre e4 et d4. Ce sera e4. Ne t’arrête pas : chaque seconde que tu passes à réfléchir, je la passe à calculer la suite, et la suite ne te plaira pas du tout.'; b.dataset.len = 'l'; })()")
    pg.wait_for_timeout(200); tops.append(R("#df-board")[1]); bn = R("#df-botchat")
    check(bn[3] == 76 and pg.evaluate("document.querySelector('#df-botchat .bot-bubble').getBoundingClientRect().height") <= 76, "bulle longue : le bandeau du bot garde sa hauteur (%s px)" % bn[3])
    pg.screenshot(path=SH + "feel_long.png")
    # un coup : soulèvement, traînée, pose, case d'arrivée marquée
    bb = pg.locator("#df-board").bounding_box(); c = bb["width"] / 8
    pg.mouse.click(bb["x"] + 4.5 * c, bb["y"] + 6.5 * c); pg.wait_for_timeout(120)
    check(pg.evaluate("document.querySelectorAll('#df-board .sq.tgt').length") == 2 and pg.evaluate("!!document.querySelector('#df-board .pce.lift')"), "sélection : pièce soulevée, 2 cases cibles")
    pg.evaluate("window.__fly = 0; new MutationObserver(() => { if (document.querySelector('#df-board .pce.fly')) window.__fly++; }).observe(document.querySelector('#df-board'), { subtree: true, attributes: true, attributeFilter: ['class'] })")
    pg.mouse.click(bb["x"] + 4.5 * c, bb["y"] + 4.5 * c); pg.wait_for_timeout(60)
    check(pg.evaluate("document.querySelectorAll('#df-board .cb-tr .fx-trail').length") >= 1, "traînée du coup, sous les pièces")
    pg.wait_for_timeout(260)
    check(pg.evaluate("window.__fly") >= 1 and pg.evaluate("!!document.querySelector('#df-board .pce.landed')"), "la pièce se soulève pendant le trajet puis se pose")
    check(pg.evaluate("!!document.querySelector('#df-board .sq.last-to[data-sq=\"e4\"]') && !!document.querySelector('#df-board .sq.last[data-sq=\"e2\"]:not(.last-to)')"), "case d'arrivée marquée, case de départ plus légère")
    check(pg.evaluate("document.querySelectorAll('#df-board .fx-sp-gold').length") == 0, "arrivée sobre : pas de pluie d'étincelles sur un coup ordinaire")
    for i in range(16): pg.wait_for_timeout(500); tops.append(R("#df-board")[1])
    check(len(set(tops)) == 1, "le plateau ne bouge pas pendant que le bot parle et joue (%s)" % sorted(set(tops)))
    check(pg.evaluate("document.querySelector('#df-judge').getBoundingClientRect().height") == 34, "zone de jugement réservée : hauteur fixe")
    pg.screenshot(path=SH + "feel_game.png")
    # quitter : tout revient
    pg.evaluate("window.ENOS.ui.go('home')"); pg.wait_for_timeout(200)
    check(not pg.evaluate("document.documentElement.classList.contains('ingame')") and R("#tabbar")[3] > 0, "changement d'onglet : en-tête et onglets reviennent")
    pg.evaluate("window.ENOS.ui.go('tools')"); pg.wait_for_timeout(200)
    check(pg.evaluate("document.documentElement.classList.contains('ingame')"), "retour sur la partie : scène de jeu")
    pg.click("#df-back"); pg.wait_for_timeout(300)
    if pg.locator("#sheet:not([hidden]) .opt").count(): pg.locator("#sheet .opt").first.click(); pg.wait_for_timeout(300)
    check(not pg.evaluate("document.documentElement.classList.contains('ingame')") and R("#top")[3] > 0 and R("#tabbar")[3] > 0, "« ◂ DÉFIS » : on quitte la scène, en-tête et onglets visibles")
    # ETO : sa pensée tient sur une ligne, le plateau reste pleine largeur
    pg.evaluate(A + ".launch('brillant', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(1500)
    bt = R("#df-btns"); em = R(".eto-mind")
    check(R("#df-board")[2] == 360 and em and em[3] == 48 and bt[1] + bt[3] <= 756, "contre ETO : plateau 360 px, pensée sur une ligne (%s px), boutons visibles" % (em[3] if em else "?"))
    pg.screenshot(path=SH + "feel_eto.png")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
