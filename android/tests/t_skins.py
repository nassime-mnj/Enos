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
    nsk = ev("ENOS.skins.LIST.length") - 1
    check(nsk >= 8 and len(sizes) == 12 * nsk and all(w == 256 for w in sizes), "%d pièces de skins chargées en 256 px (%d)" % (12 * nsk, len([w for w in sizes if w == 256])))

    # Réglages : choix du skin, appliqué tout de suite
    ev("ENOS.settings.set('eco', {b: 0, own: ENOS.skins.LIST.map(s => s.id), log: []}); ENOS.ui.go('tools'); ENOS.modules.open('chesstheme')"); pg.wait_for_timeout(900)      # 1.178 : écran « Thème » (plateau et pièces séparés)
    check(ev("document.querySelectorAll('#tool-chesstheme .th-k').length") == len(ev("ENOS.skins.list()")), "Thème : un bouton par skin")
    check(ev("[...document.querySelectorAll('#tool-chesstheme .th-v img')].every(i => i.complete && i.naturalWidth > 0)"), "Thème : aperçu chargés")
    ev("document.querySelector('#tool-chesstheme [data-k=carmin]').click(); document.querySelector('#tool-chesstheme [data-t=pieces]').click(); document.querySelector('#tool-chesstheme [data-k=carmin]').click()"); pg.wait_for_timeout(300)
    check(ev("ENOS.settings.get('chess.skin')") == "carmin", "réglage enregistré")
    check(ev("document.querySelector('#tool-chesstheme [data-k=carmin]').classList.contains('on')"), "bouton actif")
    srcs = ev("[...document.querySelectorAll('#tb img.pce')].map(i => i.getAttribute('src'))")
    check(all(s.startswith("img/skins/carmin/") for s in srcs), "pièces déjà posées changées sur place")
    # Carmin (1.173) : plateau dessiné, cases transparentes, couleurs moyennes gardées pour les coordonnées et les miniatures
    check(ev("getComputedStyle(document.querySelector('#tb .sq.l')).backgroundColor") == "rgba(0, 0, 0, 0)", "Carmin : cases transparentes sur le plateau dessiné")
    check(ev("getComputedStyle(document.documentElement).getPropertyValue('--sq-d').trim()").upper() == "#A02E40", "Carmin : couleur moyenne des cases foncées #A02E40")
    check("img/skins/carmin/plateau.webp" in ev("getComputedStyle(document.getElementById('tb')).backgroundImage") and "embleme" not in ev("getComputedStyle(document.getElementById('tb')).backgroundImage"), "Carmin : texture sans emblème (pas encore livré)")
    check(ev("getComputedStyle(document.querySelector('#tb .sq.l i') || document.body).textShadow") != "none" or not ev("!!document.querySelector('#tb .sq.l i')"), "coordonnées détourées sur un plateau dessiné")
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
    # plateau dessiné (Signature, 1.172) : texture + emblème en fond, cases transparentes, surbrillances par-dessus
    check(ev("!document.documentElement.dataset.tex"), "skin sans plateau dessiné : pas de texture")
    ev("ENOS.settings.set('chess.skin','signature')"); pg.wait_for_timeout(200)
    ev(f"""(() => {{ const d = document.createElement('div'); d.id = 'tb2'; d.className = 'cboard'; d.style.width = '360px';
          document.body.prepend(d); ENOS.board.render(d, {MAP}, {{last:['e2','e4']}}); }})()""")
    pg.wait_for_timeout(500)
    bg = ev("getComputedStyle(document.getElementById('tb2')).backgroundImage")
    check("img/skins/signature/plateau.webp" in bg and "img/skins/signature/embleme.webp" in bg, "Signature : texture et emblème en fond du plateau")
    check(ev("getComputedStyle(document.querySelector('#tb2 .sq.l')).backgroundColor") == "rgba(0, 0, 0, 0)", "cases transparentes sur la texture")
    tex = ev("""Promise.all(['plateau','embleme'].map(f => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth);
        i.onerror = () => r(0); i.src = 'img/skins/signature/' + f + '.webp'; })))""")
    check(tex == [1536, 768], "texture 1536 px, emblème 768 px (%s)" % tex)
    tex = ev("""Promise.all(['carmin','glorius'].map(id => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth);
        i.onerror = () => r(0); i.src = 'img/skins/' + id + '/plateau.webp'; })))""")
    check(tex == [1536, 1536], "plateaux dessinés Carmin et GLORIUS en 1536 px (%s)" % tex)
    # 1.174 : planches concepts, plateaux provisoires à leur taille native (jamais agrandis), tous les skins dessinés ont leur plateau
    tex = ev("""Promise.all(ENOS.skins.LIST.filter(s => s.t).map(s => new Promise(r => { const i = new Image(); i.onload = () => r([s.id, i.naturalWidth, i.naturalHeight]);
        i.onerror = () => r([s.id, 0, 0]); i.src = 'img/skins/' + s.id + '/plateau.webp'; })))""")
    check(all(w >= 640 and w == h and w % 8 == 0 for _, w, h in tex), "plateaux dessinés carrés, grille entière, 640 px au moins (%s)" % tex)
    check({"obsidienne", "arctique", "jade", "amethyste"} <= {i for i, _, _ in tex}, "les 4 skins concepts ont un plateau")
    ev("ENOS.settings.set('chess.skin','jade')"); pg.wait_for_timeout(150)
    check("img/skins/jade/plateau.webp" in ev("getComputedStyle(document.getElementById('tb2')).backgroundImage") and ev("document.documentElement.dataset.tex") == "jade"
          and ev("document.querySelector('#tb2 img.pce[data-p=q]').getAttribute('src')") == "img/skins/jade/bq.webp", "Jade Imperial : plateau et pièces")
    ev("ENOS.settings.set('chess.skin','signature')"); pg.wait_for_timeout(150)
    # texture juste dans les deux sens : a1 (bas gauche) foncée, plateau retourné = h8 en bas à gauche, foncée aussi
    pg.screenshot(path="/tmp/sk_sig.png", clip=ev("(() => { const r = document.getElementById('tb2').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()"))
    ev("ENOS.settings.set('chess.emblem', false)"); pg.wait_for_timeout(150)
    bg = ev("getComputedStyle(document.getElementById('tb2')).backgroundImage")
    check("plateau.webp" in bg and "embleme.webp" not in bg, "réglage : emblème retiré, texture gardée")
    ev("ENOS.settings.set('chess.emblem', true)")
    ev("ENOS.settings.set('chess.skin','glacier')"); pg.wait_for_timeout(150)
    check(ev("getComputedStyle(document.getElementById('tb2')).backgroundImage").count('url(') == 0 and not ev("document.documentElement.dataset.tex"), "autre skin : texture retirée")
    check(not errs, "aucune erreur JavaScript %s" % errs[:3])
    b.close()

print("\n%d échec(s)" % len(BAD) if BAD else "\nTOUT OK")
raise SystemExit(1 if BAD else 0)
