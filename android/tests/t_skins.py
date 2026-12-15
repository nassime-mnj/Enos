"""Skins de l'échiquier (js/skins.js, réglage chess.skin) : jeu d'origine par défaut, pièces et cases du skin choisi,
changement à chaud depuis les Réglages (pièces déjà posées comprises), images présentes, pièces spéciales des Variantes
gardées, aucune erreur JavaScript."""
from mobile_common import *

MAP = "{e1:'K',d1:'Q',a1:'R',c1:'B',b1:'N',e2:'P',e8:'k',d8:'q',h8:'r',f8:'b',g8:'n',d7:'p'}"
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs); ev = pg.evaluate
    pg.wait_for_timeout(600)
    check(ev("ENOS.skins.cur().id") == "classic", "par défaut : jeu d'origine")
    ev(f"""(() => {{ const d = document.createElement('div'); d.id = 'tb'; d.className = 'cboard'; d.style.width = '320px';
          document.body.appendChild(d); ENOS.board.render(d, {MAP}, {{}}); }})()""")
    pg.wait_for_timeout(300)
    srcs = ev("[...document.querySelectorAll('#tb img.pce')].map(i => i.getAttribute('src'))")
    check(len(srcs) == 12 and all(s.startswith("img/chess/") for s in srcs), "origine : 12 pièces img/chess")
    light0 = ev("getComputedStyle(document.querySelector('#tb .sq.l')).backgroundColor")

    # tous les skins : 12 images chacun, toutes chargées en 256 px
    sizes = ev("""Promise.all(ENOS.skins.LIST.filter(s => s.id !== 'classic').flatMap(s => 'kqrbnpKQRBNP'.split('').map(p => new Promise(r => {
        const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = ENOS.skins.path(p, s.id); }))))""")
    check(len(sizes) == 48 and all(w == 256 for w in sizes), "48 pièces de skins chargées en 256 px (%d)" % len([w for w in sizes if w == 256]))

    # Réglages : choix du skin, appliqué tout de suite
    ev("ENOS.settingsUi.open()"); pg.wait_for_timeout(700)
    check(ev("document.querySelectorAll('#st-skin [data-skin]').length") == len(ev("ENOS.skins.LIST")), "Réglages : un bouton par skin")
    check(ev("[...document.querySelectorAll('#st-skin img')].every(i => i.complete && i.naturalWidth > 0)"), "Réglages : aperçus chargés")
    ev("document.querySelector('#st-skin [data-skin=carmin]').click()"); pg.wait_for_timeout(300)
    check(ev("ENOS.settings.get('chess.skin')") == "carmin", "réglage enregistré")
    check(ev("document.querySelector('#st-skin [data-skin=carmin]').classList.contains('on')"), "bouton actif")
    srcs = ev("[...document.querySelectorAll('#tb img.pce')].map(i => i.getAttribute('src'))")
    check(all(s.startswith("img/skins/carmin/") for s in srcs), "pièces déjà posées changées sur place")
    check(ev("getComputedStyle(document.querySelector('#tb .sq.l')).backgroundColor") == "rgb(233, 223, 206)", "case claire Carmin #E9DFCE")
    check(ev("getComputedStyle(document.querySelector('#tb .sq.d')).backgroundColor") == "rgb(121, 44, 60)", "case foncée Carmin #792C3C")
    # nouveau rendu : le skin suit
    ev(f"ENOS.board.render(document.getElementById('tb'), {MAP}, {{flip:true}})"); pg.wait_for_timeout(200)
    check(ev("document.querySelector('#tb img.pce[data-p=K]').getAttribute('src')") == "img/skins/carmin/wk.webp", "nouveau rendu : skin Carmin")
    # pièces spéciales et retour au jeu d'origine
    check(ev("ENOS.skins.of('w','m')") == "img/chess/wm.png", "pièce spéciale (Méga Chevalier) : jeu d'origine")
    ev("ENOS.settings.set('chess.skin','classic')"); pg.wait_for_timeout(200)
    check(ev("document.querySelector('#tb img.pce[data-p=K]').getAttribute('src')") == "img/chess/wk.png", "retour au jeu d'origine")
    check(ev("getComputedStyle(document.querySelector('#tb .sq.l')).backgroundColor") == light0, "retour : cases d'origine")
    # rechargement : le skin choisi est gardé
    ev("ENOS.settings.set('chess.skin','glacier')"); pg.reload(); pg.wait_for_selector("#tabbar"); pg.wait_for_timeout(500)
    check(ev("ENOS.skins.cur().id") == "glacier" and ev("getComputedStyle(document.documentElement).getPropertyValue('--sq-d').trim()").lower() == "#285773", "skin gardé après rechargement")
    check(not errs, "aucune erreur JavaScript %s" % errs[:3])
    b.close()

print("\n%d échec(s)" % len(BAD) if BAD else "\nTOUT OK")
raise SystemExit(1 if BAD else 0)
