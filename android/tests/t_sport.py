"""Sport (1.180, js/m_sport.js + css/sport.css) : portage de la fenêtre Sport du PC.
- composition : 13 exercices illustrés (images chargées), ajout dans l'ordre (pastilles de position), dock (résumé + COMMENCER)
- feuille « Ma séance » : 3 / 5 séries, repos ±15 s, répétitions ±1, ordre ▲▼, retrait, séance enregistrée puis rechargée
- séance plein écran : prêt -> effort -> série validée -> repos -> reprise (flash) ; Retour = pastille, la séance continue
- reprise après fermeture de l'application (« sport.live ») ; fin de séance (bilan, historique) ; aucune boucle d'image pendant le repos.
Captures (deviceScaleFactor 2) dans SHOTS (par défaut le dossier temporaire)."""
import os, tempfile
from mobile_common import *

errs = []
SHOTS = os.environ.get("SHOTS", tempfile.gettempdir())
R = URL + "index.html?restore=1"


def boot(pg):
    pg.goto(R)
    pg.wait_for_selector("#tabbar", state="attached")
    pg.wait_for_timeout(900)


def shot(pg, n):
    pg.screenshot(path=os.path.join(SHOTS, "sport_%s.png" % n))


with sync_playwright() as pw:
    b, ctx = launch(pw, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.add_init_script("""(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0; window.requestAnimationFrame = (f) => { window.__raf++; return r(f); }; })()""")
    boot(pg)
    ev = pg.evaluate
    ev("ENOS.settings.set('sport', null); ENOS.settings.set('sport.live', null)")
    boot(pg)

    # ---- composition
    ev("ENOS.ui.go('tools'); ENOS.modules.open('sport')")
    pg.wait_for_selector("#tool-sport .fit-card[data-add]")
    pg.wait_for_timeout(1400)
    check(ev("document.querySelectorAll('#tool-sport .fit-card[data-add]').length") == 13, "13 exercices")
    bad = ev("[...document.querySelectorAll('#tool-sport .fit-card img')].filter(i => !i.complete || !i.naturalWidth).length")
    check(bad == 0, "illustrations chargées (%d manquantes)" % bad)
    check(ev("!!document.querySelector('.fit-ban').naturalWidth"), "bannière chargée")
    check(ev("document.querySelector('#fit-go').disabled"), "COMMENCER grisé sans exercice")
    check(any(i[0] == "sport" for s in ev("ENOS.hub.CATS.find(c => c.id === 'organisation').sections.map(s => s.items)") for i in s), "Sport rangé dans Organisation")
    shot(pg, "1_composer")
    for x in ["squats", "biceps_curl", "tirage_vertical", "squats"]:
        pg.click("#tool-sport .fit-card[data-add='%s']" % x)
        pg.wait_for_timeout(120)
    pg.wait_for_timeout(700)
    check(ev("document.querySelector(\".fit-card[data-add='squats'] .fit-pos\").textContent") == "14", "squats en 1re et 4e position")
    check("4 exos" in ev("document.querySelector('#fit-est').textContent"), "dock : 4 exos (%s)" % ev("document.querySelector('#fit-est').textContent"))
    check(not ev("document.querySelector('#fit-go').disabled"), "COMMENCER actif")
    check(ev("document.querySelectorAll('.fit-fly').length") == 0, "illustrations volantes nettoyées")
    shot(pg, "2_dock")

    # ---- feuille « Ma séance »
    pg.click("#fit-dk")
    pg.wait_for_timeout(500)
    check(ev("document.querySelector('#fit-sheet').classList.contains('on')"), "feuille ouverte")
    pg.click("#fit-sheet [data-sets='5']")
    pg.click("#fit-sheet [data-rest='15']")
    check(ev("ENOS.settings.get('sport').sets") == 5 and ev("ENOS.settings.get('sport').rest") == 105, "5 séries, repos 1:45")
    pg.click("#fit-sheet .fit-plan li:nth-child(1) [data-r='1']")
    check(ev("ENOS.settings.get('sport').plan[0].reps") == 16, "répétitions +1")
    pg.click("#fit-sheet .fit-plan li:nth-child(1) [data-mv='1']")
    pg.wait_for_timeout(350)
    check(ev("ENOS.settings.get('sport').plan.map(p => p.id).join()") == "biceps_curl,squats,tirage_vertical,squats", "ordre ▼ : %s" % ev("ENOS.settings.get('sport').plan.map(p => p.id).join()"))
    pg.click("#fit-sheet .fit-plan li:nth-child(4) [data-rm]")
    pg.wait_for_timeout(400)
    check(ev("ENOS.settings.get('sport').plan.length") == 3, "retrait d'un exercice")
    pg.click("#fit-sheet [data-save]")
    pg.fill("#fit-sheet .fit-name input", "Haut du corps")
    pg.press("#fit-sheet .fit-name input", "Enter")
    pg.wait_for_timeout(200)
    check(ev("ENOS.settings.get('sport').presets[0].name") == "Haut du corps", "séance enregistrée")
    shot(pg, "3_ma_seance")
    pg.click("#fit-sheet [data-clear]")
    check(ev("ENOS.settings.get('sport').plan.length") == 0, "vider")
    pg.click("#fit-sheet [data-ld='0']")
    check(ev("ENOS.settings.get('sport').plan.length") == 3 and ev("ENOS.settings.get('sport').sets") == 5, "séance rechargée")
    ev("ENOS.ui.back()")
    pg.wait_for_timeout(450)
    check(ev("document.querySelector('#fit-sheet').hidden"), "Retour ferme la feuille")

    # ---- séance
    ev("(() => { const s = ENOS.settings.get('sport'); s.sets = 3; s.rest = 90; ENOS.settings.set('sport', s); })()")
    boot(pg)   # repart du réglage (3 séries)
    ev("ENOS.ui.go('tools'); ENOS.modules.open('sport')")
    pg.wait_for_selector("#fit-go:not([disabled])")
    pg.click("#fit-go")
    pg.wait_for_timeout(600)
    check(ev("!document.querySelector('#fit-run').hidden && document.documentElement.classList.contains('fitrun')"), "séance plein écran")
    check(ev("getComputedStyle(document.querySelector('#tabbar')).visibility") == "hidden", "barre d'onglets masquée")
    check(ev("document.querySelector('#fit-run').dataset.ph") == "ready", "phase prêt")
    check(ev("!!ENOS.settings.get('sport.live')"), "séance enregistrée (sport.live)")
    shot(pg, "4_pret")
    pg.click("#fit-act"); pg.wait_for_timeout(1300)
    check(ev("ENOS.sport.state().phase") == "work", "COMMENCER -> effort")
    check(ev("document.querySelector('#fit-time').textContent") in ("0:01", "0:00", "0:02"), "chrono de série : %s" % ev("document.querySelector('#fit-time').textContent"))
    shot(pg, "5_effort")
    pg.click("#fit-act"); pg.wait_for_timeout(250)
    check(ev("document.querySelector('.fit-clock').classList.contains('valid')"), "tampon SÉRIE VALIDÉE")
    pg.wait_for_timeout(700)
    check(ev("ENOS.sport.state().phase") == "rest", "FINI -> repos")
    check(ev("document.querySelector('#fit-pips i.fill')") is not None, "première série remplie")
    t = ev("document.querySelector('#fit-time').textContent")
    check(t in ("1:30", "1:29"), "repos 1:30 (%s)" % t)
    pg.click("#fit-aux [data-add='15']"); pg.wait_for_timeout(300)
    check(ev("document.querySelector('#fit-time').textContent").startswith("1:4"), "repos +15 s")
    n0 = ev("window.__raf"); pg.wait_for_timeout(2000); n1 = ev("window.__raf")
    check(n1 - n0 < 20, "repos : %d images demandées en 2 s (aucune boucle)" % (n1 - n0))
    shot(pg, "6_repos")
    # Retour : pastille, la séance continue
    ev("ENOS.ui.back()"); pg.wait_for_timeout(300)
    check(ev("document.querySelector('#fit-run').hidden"), "Retour -> séance réduite")
    check(ev("document.querySelector('#fit-go span').textContent") == "REPRENDRE", "dock : REPRENDRE")
    check(ev("!document.querySelector('#fit-mini:not([hidden])')"), "pas de pastille sur la page Sport (le dock suffit)")
    ev("ENOS.ui.go('home')"); pg.wait_for_timeout(400)
    check(ev("!!document.querySelector('#fit-mini:not([hidden])')"), "ailleurs : pastille")
    check("REPOS" in ev("document.querySelector('#fit-mini').textContent"), "pastille : repos")
    shot(pg, "7_pastille")
    ev("ENOS.sport._endRest()"); pg.wait_for_timeout(300)
    check(ev("ENOS.sport.state().phase") == "ready" and ev("ENOS.sport.state().s") == 1, "fin du repos -> série 2 prête")
    check("REPARTI" in ev("document.querySelector('#fit-mini').textContent"), "pastille : c'est reparti")
    pg.click("#fit-mini"); pg.wait_for_timeout(400)
    check(ev("!document.querySelector('#fit-run').hidden"), "pastille -> séance")

    # ---- reprise après fermeture de l'application
    boot(pg)
    pg.wait_for_timeout(500)
    check(ev("!!ENOS.sport.state()") and ev("ENOS.sport.state().s") == 1, "séance retrouvée au relancement")
    check(ev("!!(document.querySelector('#fit-mini:not([hidden])') || document.querySelector('#fit-run:not([hidden])'))"), "séance visible au relancement")

    # ---- jusqu'au bout
    ev("ENOS.sport.show(true)")
    for _ in range(40):
        st = ev("ENOS.sport.state() && ENOS.sport.state().phase")
        if not st:
            break
        if st == "rest":
            ev("ENOS.sport._endRest()")
        else:
            ev("ENOS.sport.state().lock = 0; ENOS.sport.action()")
        pg.wait_for_timeout(60)
    pg.wait_for_timeout(1800)
    check(ev("!!document.querySelector('.fit-done')"), "bilan de fin de séance")
    check(ev("document.querySelectorAll('.fit-stats div').length") == 4, "4 chiffres au bilan")
    check(ev("ENOS.settings.get('sport').hist.length") == 1 and ev("ENOS.settings.get('sport').hist[0].sets") == 9, "historique : 9 séries")
    check(ev("ENOS.settings.get('sport.live')") is None, "séance terminée effacée")
    shot(pg, "8_fin")
    pg.click("[data-quit]"); pg.wait_for_timeout(400)
    check(ev("document.querySelector('#fit-run').hidden && !document.documentElement.classList.contains('fitrun')"), "retour à la composition")
    ev("ENOS.ui.go('tools'); ENOS.modules.open('sport')"); pg.wait_for_timeout(900)
    check(ev("document.querySelectorAll('#fit-kpi div').length") == 3, "chiffres de la semaine dans l'en-tête")
    shot(pg, "9_kpi")
    b.close()

check(not errs, "aucune erreur JS %s" % errs[:3])
print("\nTOUT OK" if not BAD else "\n%d ÉCHEC(S)" % len(BAD))
