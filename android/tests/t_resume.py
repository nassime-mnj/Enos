"""Reprise au retour (1.177, js/nav_state.js + « defi.live » dans m_defis.js) et économie d'énergie.
- l'application rouverte (Android l'avait fermée en arrière-plan) revient sur le module ouvert, et une partie des Défis en cours reprend
  (mêmes coups, même horloge) ; une partie quittée ou finie ne revient pas ; l'onglet seul est aussi gardé ; trop vieux (> 3 h) = accueil
- au repos sur l'accueil, plus aucune image demandée en continu (requestAnimationFrame) ; css/econ.css chargée (pas de flou sous l'en-tête)."""
from mobile_common import *

errs = []
A = "document.querySelector('#tool-defis .suite-body')._api"
R = URL + "index.html?restore=1"


def boot(pg):
    pg.goto(R)
    pg.wait_for_selector("#tabbar", state="attached")
    pg.wait_for_timeout(900)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    # compteur d'images demandées (installé avant le chargement de la page)
    pg.add_init_script("""(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0; window.requestAnimationFrame = (f) => { window.__raf++; return r(f); }; })()""")
    boot(pg)
    ev = pg.evaluate

    # ---- au repos sur l'accueil : rien ne tourne
    ev("ENOS.ui.go('home')")
    pg.wait_for_timeout(1500)
    n0 = ev("window.__raf")
    pg.wait_for_timeout(2000)
    n1 = ev("window.__raf")
    check(n1 - n0 < 20, "accueil au repos : %d images demandées en 2 s (avant 1.177 : ~120 à 240)" % (n1 - n0))
    blur = ev("getComputedStyle(document.querySelector('#tabbar')).backdropFilter")
    check(blur in ("none", ""), "barre d'onglets sans flou d'arrière-plan (%s)" % blur)
    check(ev("[...document.styleSheets].some(s => /econ\\.css/.test(s.href || ''))"), "css/econ.css chargée")

    # ---- onglet seul
    ev("ENOS.ui.go('chat')")
    pg.wait_for_timeout(200)
    boot(pg)
    check(ev("ENOS.ui.tab()") == "chat", "onglet gardé (chat) : %s" % ev("ENOS.ui.tab()"))

    # ---- partie des Défis en cours
    ev("ENOS.ui.go('tools'); ENOS.modules.open('defis')")
    pg.wait_for_function("!!(" + A + " && " + A + ".launch)")
    ev(A + ".launch('coach', {color: 'w', elo: 800, tc: 'blitz'})")
    pg.wait_for_timeout(700)
    pg.click('#df-board [data-sq="e2"]', force=True)
    pg.wait_for_timeout(150)
    pg.click('#df-board [data-sq="e4"]', force=True)
    pg.wait_for_function(A + ".g.moves.length >= 2", timeout=20000)
    ev(A + ".g.paused = true")
    before = ev("({ n: %s.g.moves.length, san: %s.g.moves.map(m => m.san).join(' '), clk: %s.g.clk && %s.g.clk.w })" % (A, A, A, A))
    ev("document.dispatchEvent(new Event('visibilitychange'))")
    live = ev("ENOS.settings.get('defi.live', null)")
    check(bool(live) and len(live["moves"]) == before["n"], "partie enregistrée (%s coups)" % (live and len(live["moves"])))
    boot(pg)
    pg.wait_for_function("!!(document.querySelector('#tool-defis .suite-body') && " + A + " && " + A + ".g)", timeout=8000)
    pg.wait_for_timeout(500)
    after = ev("({ open: !document.querySelector('#tool-defis').hidden, game: !document.querySelector('#df-game').hidden, n: %s.g.moves.length, san: %s.g.moves.map(m => m.san).join(' '), clk: %s.g.clk && %s.g.clk.w })" % (A, A, A, A))
    check(after["open"] and after["game"], "Défis rouvert sur la partie")
    check(after["san"].startswith(before["san"]), "mêmes coups : %s / %s" % (before["san"], after["san"]))
    check(after["clk"] is not None and abs(after["clk"] - before["clk"]) < 3000, "horloge reprise (%s → %s ms)" % (before["clk"], after["clk"]))
    check(ev("ENOS.ui.tab()") == "tools", "onglet Modules")

    # ---- partie quittée : ne revient pas
    ev(A + ".g.paused = true")
    ev("document.querySelector('#df-back').click()")
    boot(pg)
    pg.wait_for_timeout(600)
    g = ev("(" + A + " && " + A + ".g) ? true : false")
    check(not g or ev("document.querySelector('#df-game').hidden"), "aucune partie quittée ne revient")

    # ---- trop vieux : accueil
    ev("const old = () => ENOS.settings.set('nav.state', { tab: 'tools', mod: 'defis', t: Date.now() - 4 * 3600e3 }); window.addEventListener('pagehide', old); document.addEventListener('visibilitychange', () => setTimeout(old, 0)); old()")
    pg.add_init_script("localStorage.setItem('enos.s.nav.state', JSON.stringify({ tab: 'tools', mod: 'defis', t: Date.now() - 4 * 3600e3 }))")
    pg.goto(R)
    pg.wait_for_selector("#tabbar", state="attached")
    pg.wait_for_timeout(800)
    check(ev("ENOS.ui.tab()") == "home", "écran de plus de 3 h : accueil (%s)" % ev("ENOS.ui.tab()"))

    # ---- sans ?restore=1 (navigateur / tests) : jamais de reprise automatique
    ev("ENOS.ui.go('chat')")
    pg.goto(URL)
    pg.wait_for_selector("#tabbar", state="attached")
    pg.wait_for_timeout(600)
    check(ev("ENOS.ui.tab()") == "home", "hors application Android : pas de reprise")

    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()

print("\nTOUT OK" if not BAD else "\n%d ÉCHEC(S)" % len(BAD))
