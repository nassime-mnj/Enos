"""Pack Rocket League (1.175, PRIVÉ : js/rl.js, css/rl.css, skin « rocket ») : absent de la version grand public (skin, pack) ;
dans une offre privée : skin pixel art (pièces + terrain) ; 1.177 = le pack SUIT LE SKIN (thème « stade » + sons, interrupteurs « pack.theme » / « pack.sound »)
EN PLUS de la musique choisie (plus de thème « rl »), foule du stade sur son propre canal, touches de balle sur les prises (dame : démolition), boost au roque,
compte à rebours 3-2-1-GO seulement quand le joueur a les Blancs (plateau bloqué jusqu'au GO), « GOAL! » puis victoire au mat,
« What a save! » quand un roi sort d'un échec, « This is Rocket League » sur un brillant ; aucune erreur JavaScript."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp/claude-0") + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def state(pg):
    return pg.evaluate("""() => { const a = ENOS._fish, g = """ + A + """.g;
        return { rl: document.documentElement.classList.contains('rltheme'), skin: ENOS.skins.cur().id, kick: !!document.querySelector('.rl-kick'),
                 busy: !!(g && g.busy), mus: a ? a.src.split('/').pop() : '', played: ENOS.rl.played(),
                 pce: (document.querySelector('#df-board img.pce') || {}).src || '' }; }""")


def tap(pg, sq):
    pg.click('#df-board [data-sq="%s"]' % sq, force=True)
    pg.wait_for_timeout(120)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    pg.wait_for_timeout(500)

    # ---- fichiers : sons retouchés, images du stade, skin
    dur = ev("""async () => { const out = {}; for (const n of ['countdown', 'but', 'victoire', 'brillant', 'sauvetage', 'touche_1', 'touche_6', 'demolition', 'tir', 'boost']) { const a = new Audio('audio/rl/' + n + '.mp3');
        await new Promise((r) => { a.onloadedmetadata = r; a.onerror = r; setTimeout(r, 4000); }); out[n] = Math.round(a.duration * 10) / 10; } return out; }""")
    check(5 < dur["countdown"] < 6.2 and 5 < dur["but"] < 6.5 and 11 < dur["victoire"] < 13 and 8.5 < dur["brillant"] < 10.5 and 2 < dur["sauvetage"] < 3 and all(0.2 < dur[k] < 3.5 for k in ("touche_1", "touche_6", "demolition", "tir", "boost")), "sons décodés : %s" % dur)
    for f in ["img/rl/stade.webp", "img/rl/logo.webp", "img/skins/rocket/plateau.webp"]:
        r = pg.request.get(URL + f)
        check(r.ok and len(r.body()) > 5000, "fichier %s" % f)

    # ---- version grand public (offre simulée, comme dans l'appli de test) : rien du pack
    ev("ENOS.plans.simulate('eto_free')")
    check(not ev("ENOS.plans.isPrivate()"), "offre publique simulée (%s)" % ev("ENOS.plans.current()"))
    check(not ev("ENOS.rl.allowed()"), "public : pack indisponible")
    check("rocket" not in ev("ENOS.skins.list().map(s => s.id)"), "public : skin Rocket League absent de la liste")
    ev("ENOS.settings.set('chess.skin', 'rocket')")
    check(ev("ENOS.skins.cur().id") == "classic", "public : un réglage « rocket » retombe sur le jeu d'origine")
    ev("ENOS.settings.set('chess.skin', 'classic')")
    open_tool(pg, "defis")
    ev(A + ".setup('coach')")
    pg.wait_for_selector("#su-th", timeout=5000)
    check("rl" not in pg.eval_on_selector_all("#su-th option", "o => o.map(x => x.value)"), "public : pas de thème Rocket League")
    pg.click(".sheet button >> text=ANNULER")
    ev("ENOS.settings.set('chess.skin', 'rocket')")
    ev(A + ".launch('coach', {color: 'w', elo: 800})")
    pg.wait_for_timeout(700)
    s = state(pg)
    check(not s["rl"] and not s["kick"] and s["skin"] == "classic", "public : un skin « rocket » enregistré ne fait rien : %s" % {k: s[k] for k in ("rl", "kick", "skin")})
    ev(A + ".g.paused = true")

    # ---- offre privée (appli du propriétaire et des amis)
    ev("ENOS.plans.simulate('enos_std')")
    check(ev("ENOS.plans.isPrivate()") and ev("ENOS.rl.allowed()"), "privé : pack disponible (%s)" % ev("ENOS.plans.current()"))
    check("rocket" in ev("ENOS.skins.list().map(s => s.id)"), "privé : skin Rocket League dans la liste")
    ev("ENOS.settings.set('eco', {b: 0, own: ENOS.skins.LIST.map(s => s.id), log: []}); ENOS.ui.go('tools'); ENOS.modules.open('chesstheme')"); pg.wait_for_timeout(600)
    check(ev("!!document.querySelector('#tool-chesstheme [data-k=rocket]')"), "privé : plateau Rocket League dans l'écran Thème")
    ev("document.querySelector('#tool-chesstheme [data-k=rocket]').click()"); pg.wait_for_timeout(300)
    check(ev("ENOS.skins.cur().id") == "rocket" and "img/skins/rocket/plateau.webp" in ev("getComputedStyle(document.documentElement).getPropertyValue('--sq-tex')"), "privé : skin choisi, terrain de foot en fond")
    check(ev("(document.querySelector('#tool-chesstheme [data-t=sound]').click(), !document.querySelector('[data-sw=\"pack.sound\"]').disabled)"), "Sons : interrupteurs du pack actifs avec ce plateau")
    ev("document.querySelector('#tool-chesstheme [data-t=board]').click(); document.querySelector('#tool-chesstheme [data-k=classic]').click(); document.querySelector('#tool-chesstheme [data-t=sound]').click()"); pg.wait_for_timeout(200)
    check(ev("document.querySelector('[data-sw=\"pack.sound\"]').disabled"), "… et éteints avec un autre skin")
    ev("ENOS.settings.set('chess.skin', 'rocket')")
    pg.reload(); pg.wait_for_selector("#tabbar"); pg.wait_for_timeout(500)
    check(ev("ENOS.plans.current()") == "enos_std" and ev("ENOS.skins.list().some(s => s.id === 'rocket')"), "après redémarrage : offre Amis, skin toujours proposé")
    open_tool(pg, "defis")
    ev(A + ".setup('coach')")
    pg.wait_for_selector("#su-th", timeout=5000)
    check("rl" not in pg.eval_on_selector_all("#su-th option", "o => o.map(x => x.value)"), "privé : Rocket League n'est plus une musique")
    pg.select_option("#su-th", "ost")
    check("Rocket League" in pg.inner_text("#su-thh"), "la feuille rappelle que le pack s'ajoute à la musique")
    pg.click(".sheet button >> text=ANNULER")

    # ---- partie avec les Blancs : compte à rebours, plateau bloqué jusqu'au GO, skin du pack, foule + la musique choisie
    ev("ENOS.settings.set('defi.theme', 'glorius')")
    ev(A + ".launch('coach', {color: 'w', elo: 800})")
    pg.wait_for_timeout(500)
    s = state(pg)
    check(s["rl"] and s["kick"] and s["busy"] and "countdown" in s["played"], "Blancs : thème, compte à rebours, plateau bloqué : %s" % {k: s[k] for k in ("rl", "kick", "busy")})
    check(s["skin"] == "rocket" and "/img/skins/rocket/" in s["pce"], "skin Rocket League (celui des Réglages)")
    check(not ev("document.documentElement.classList.contains('glotheme')"), "musique GLORIUS : son habillage laisse la place au stade")
    pg.wait_for_timeout(1200)
    pg.screenshot(path=SH + "rl_countdown.png")
    tap(pg, "e2"); tap(pg, "e4")
    check(ev(A + ".g.moves.length") == 0, "avant le GO : aucun coup possible")
    pg.wait_for_function(A + ".g && !" + A + ".g.busy", timeout=6000)
    check("GO" in ev("(document.querySelector('.rl-kick .rl-n') || {}).textContent || ''"), "« GO! » affiché au déblocage")
    pg.wait_for_timeout(1200)
    s = state(pg)
    check(s["mus"] == "ost.mp3" and "foule" in s["played"], "la musique choisie (GLORIUS) + la foule sur son propre canal : %s" % s["mus"])
    pg.screenshot(path=SH + "rl_partie.png")
    tap(pg, "e2"); tap(pg, "e4")
    pg.wait_for_function(A + ".g.moves.length >= 1", timeout=8000)
    check(ev(A + ".g.moves[0].san") == "e4", "après le GO : on joue")
    check(ev("Date.now() - (ENOS.chessSound.lastGrass || 0)") < 15000, "déplacement sur le terrain : bruit de gazon")
    ev(A + ".g.paused = true")
    ev("ENOS.settings.set('defi.theme', 'off')")

    # ---- partie avec les Noirs : pas de compte à rebours
    ev("ENOS.rl.stop()")
    ev(A + ".launch('coach', {color: 'b', elo: 800})")
    pg.wait_for_timeout(600)
    s = state(pg)
    check(s["rl"] and not s["kick"] and s["played"].count("countdown") == 1, "Noirs : pas de compte à rebours (aucun avantage au chrono)")
    ev(A + ".g.paused = true")

    # ---- le roi sort d'un échec : « What a save! »
    res = lambda mv: "{moves: [%s].map((u) => ({uci: u, color: 'w', q: {key: 'good', loss: 0}})), t: Date.now(), chat: []}" % ",".join("'%s'" % m for m in mv)
    ev(A + ".launch('coach', {color: 'w', elo: 800, resume: %s})" % res(["e2e4", "e7e5", "f2f3", "d8h4"]))
    pg.wait_for_timeout(800)
    check(not state(pg)["kick"], "partie reprise : pas de compte à rebours")
    tap(pg, "g2"); tap(pg, "g3")
    pg.wait_for_timeout(500)
    check("sauvetage" in state(pg)["played"], "sortie d'échec : « What a save! »")
    check("save" in ev("(document.querySelector('.rl-qc') || {}).textContent || ''").lower(), "bulle de discussion rapide affichée")
    pg.screenshot(path=SH + "rl_save.png")
    ev(A + ".g.paused = true")

    # ---- mat : GOAL! puis victoire
    ev(A + ".launch('coach', {color: 'w', elo: 800, resume: %s})" % res(["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"]))
    pg.wait_for_timeout(800)
    tap(pg, "h5"); tap(pg, "f7")
    pg.wait_for_selector(".rl-goal", timeout=4000)
    pg.wait_for_timeout(900)
    check(ev("document.querySelector('.rl-goal').classList.contains('blue')"), "but des Blancs : équipe bleue")
    pg.screenshot(path=SH + "rl_goal.png")
    pg.wait_for_selector(".rl-win", timeout=7000)
    pg.wait_for_timeout(500)
    p = state(pg)["played"]
    check(p.index("but") < p.index("victoire"), "« GOAL! » puis la musique de victoire : %s" % p)
    pg.screenshot(path=SH + "rl_victoire.png")

    check(not ev("!!document.querySelector('.rl-win.lose')"), "but du camp du bas : VICTOIRE")
    ev("ENOS.rl.goal('b', false)")
    pg.wait_for_selector(".rl-win.lose", timeout=7000)
    check("DÉFAITE" in ev("document.querySelector('.rl-win.lose').textContent"), "but du camp du haut : DÉFAITE (sans musique de victoire)")

    # ---- prises et roque : touches de balle, démolition, boost
    ev("ENOS.rl.stop(); ENOS.chessSound.play('capture', {san: 'exd5', captured: 'p'}); ENOS.chessSound.play('capture', {san: 'Nxd8', captured: 'q'}); ENOS.chessSound.play('move', {san: 'O-O'})")
    pl = state(pg)["played"][-3:]
    check(pl[0].startswith("touche_") and pl[1] == "demolition" and pl[2] == "boost", "prise = touche de balle, dame prise = démolition, roque = boost : %s" % pl)

    # ---- brillant
    ev("ENOS.rl.brilliant()")
    pg.wait_for_timeout(500)
    check(ev("!!document.querySelector('.rl-boost')") and state(pg)["played"][-1] == "brillant", "brillant : « This is Rocket League » + traînées de turbo")
    pg.screenshot(path=SH + "rl_brillant.png")

    # ---- sortie de partie : tout s'arrête, skin rendu
    ev("ENOS.rlModeOff()")
    s = state(pg)
    check(not s["rl"] and not ev("document.querySelectorAll('.rl-fx').length"), "fin de partie : thème et effets retirés")
    ev("ENOS.settings.set('pack.sound', false); ENOS.chessSound.lastGrass = 0; ENOS.chessSound.play('move')")
    check(not ev("ENOS.chessSound.lastGrass"), "sons du pack coupés : pas de gazon")
    ev("ENOS.settings.set('pack.sound', true); ENOS.settings.set('chess.skin', 'classic'); ENOS.chessSound.lastGrass = 0; ENOS.chessSound.play('move')")
    check(not ev("ENOS.chessSound.lastGrass"), "plateau classique : pas de gazon")
    ev("ENOS.settings.set('chess.skin', 'rocket'); ENOS.chessSound.play('capture')")
    check(ev("ENOS.chessSound.lastGrass") > 0, "skin Rocket League choisi dans les Réglages : gazon aussi hors du thème")
    ev("ENOS.settings.set('chess.skin', 'classic')")
    ev("ENOS.plans.simulate('')")
    check(not errs, "aucune erreur JavaScript : %s" % errs[:3])
    b.close()

print("\nTOUT OK" if not BAD else "\n%d échec(s)" % len(BAD))
