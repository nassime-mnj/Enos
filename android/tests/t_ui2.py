"""Nouveau design (prototype « sérigraphie », réglage ui.v2) : accueil, page Modules et page de catégorie.
Vérifie : rien ne change sans le réglage ; avec le réglage, l'accueil v2, les affiches de catégorie, les illustrations
chargées (adresses absolues : une url() relative dans --art se résoudrait par rapport à css/), une page de catégorie
et le lancement d'un module depuis une tuile ; aucune erreur JavaScript."""
from mobile_common import *

errs = []
with sync_playwright() as pw:
    # ---- sans le réglage : ancien design intact
    b, ctx = launch(pw)
    pg = open_app(ctx, errs); ev = pg.evaluate
    pg.wait_for_timeout(800)
    check(not ev("document.documentElement.classList.contains('ui2')"), "réglage coupé : pas de classe ui2")
    check(ev("document.getElementById('h-v2').hidden"), "réglage coupé : accueil v2 caché")
    check(ev("getComputedStyle(document.querySelector('[data-v=home] .hero')).display !== 'none'"), "réglage coupé : ancien accueil visible")
    check(ev("getComputedStyle(document.getElementById('h-v2-ag')).display === 'none'"), "réglage coupé : invitation agenda cachée")
    pg.click('#tabbar [data-tab="tools"]'); pg.wait_for_timeout(800)
    check(ev("document.querySelectorAll('.hub-cat').length") >= 9 and ev("document.querySelectorAll('.u2-cat').length") == 0, "réglage coupé : anciennes catégories")
    b.close()

    # ---- avec le réglage
    b, ctx = launch(pw)
    ctx.add_init_script("localStorage.setItem('enos.s.ui.v2','true'); localStorage.setItem('enos.s.hub.recent', JSON.stringify(['neocite']))")
    pg = open_app(ctx, errs); ev = pg.evaluate
    pg.wait_for_timeout(1000)
    check(ev("document.documentElement.classList.contains('ui2')"), "réglage : classe ui2")
    check(not ev("document.getElementById('h-v2').hidden"), "accueil v2 visible")
    check(ev("getComputedStyle(document.querySelector('[data-v=home] .hero')).display") == "none", "ancien accueil masqué")
    check(ev("document.querySelector('.u2-hi b').textContent.length > 1"), "prénom affiché")
    check(ev("document.querySelector('.u2-resume b').textContent") == "Néo-Cité", "reprendre : dernier module")
    check(ev("getComputedStyle(document.getElementById('h-v2-ag')).display") != "none", "agenda vide : une seule invitation")
    check(ev("getComputedStyle(document.querySelector('.u2-hi b')).fontFamily").startswith('"Anton"') or "Anton" in ev("getComputedStyle(document.querySelector('.u2-hi b')).fontFamily"), "titres en Anton")
    # illustrations : toutes chargées depuis img/art
    arts = ev("""Promise.all(Object.values(ENOS.ui2.ART).concat([new URL('img/art/oeil.webp',document.baseURI).href, new URL('img/art/enos.webp',document.baseURI).href]).map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = u; })))""")
    check(all(w >= 1000 for w in arts), "illustrations chargées (%s)" % arts)
    check(ev("Object.values(ENOS.ui2.ART).every(u => /^https?:/.test(u))"), "adresses d'illustrations absolues")
    # Modules
    pg.click('#tabbar [data-tab="tools"]'); pg.wait_for_timeout(900)
    check(ev("document.querySelectorAll('.u2-poster').length") == 3, "trois affiches (Échecs, Jeux, Clip Edit)")
    check(ev("document.querySelectorAll('.u2-row').length") == 6, "six autres catégories en liste")
    check(ev("getComputedStyle(document.querySelector('.u2-poster[data-c=jeux]')).backgroundImage").count("img/art/jeux.webp") == 1, "affiche Jeux illustrée")
    check(ev("document.querySelectorAll('.u2-chip').length") == 1, "récents")
    # recherche toujours active
    pg.fill("#hub-q", "poker"); pg.wait_for_timeout(500)
    check(ev("!!document.querySelector('#hub-res [data-id=poker]')"), "recherche : Poker trouvé")
    pg.fill("#hub-q", ""); pg.wait_for_timeout(400)
    # page de catégorie
    ev("document.querySelector('.u2-cat[data-c=\"jeux\"]').click()"); pg.wait_for_timeout(1200)
    check(ev("!!document.querySelector('#hub-page .u2-banner h2')") and ev("document.querySelector('#hub-page .u2-banner h2').textContent") == "Jeux", "page Jeux : bannière")
    check(ev("document.querySelectorAll('#hub-page .u2-tile').length") >= 8, "page Jeux : tuiles")
    ev("document.querySelector('#hub-back').click()"); pg.wait_for_timeout(900)
    check(ev("document.querySelectorAll('.u2-poster').length") == 3, "retour aux modules")
    # la page Échecs garde sa scène
    ev("document.querySelector('.u2-cat[data-c=\"echecs\"]').click()"); pg.wait_for_timeout(1200)
    check(ev("!document.querySelector('#hub-page .u2-banner')"), "page Échecs : scène d'origine")
    ev("document.querySelector('#hub-back').click()"); pg.wait_for_timeout(900)
    # lancement d'un module depuis une tuile
    ev("document.querySelector('.u2-cat[data-c=\"jeux\"]').click()"); pg.wait_for_timeout(1200)
    ev("document.querySelector('#hub-page .u2-tile[data-id=\"dames\"]').click()")
    pg.wait_for_selector("#tool-dames:not([hidden])", timeout=8000)
    check(True, "tuile Dames : module ouvert")
    check(not errs, "aucune erreur JavaScript %s" % errs[:3])
    b.close()

print("\n%d échec(s)" % len(BAD) if BAD else "\nTOUT OK")
raise SystemExit(1 if BAD else 0)
