"""Version PC — skins de l'échiquier et packs Rocket League / League of Legends (static/learn/pc_skins.js, static/chess_skin.js) : sélecteur, pièces et cases
appliquées à chaud, packs dans l'Arène (thème, sons, fond de page), données des packs pour Chess Edit, plateau de la fenêtre principale synchronisé.
Le test lance lui-même un serveur statique à la racine du dépôt (aucun serveur E.N.O.S. requis)."""
import functools
import http.server
import os
import tempfile
import threading
from mobile_common import launch, check, BAD
from playwright.sync_api import sync_playwright

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
SH = (os.environ.get("SHOTS") or tempfile.gettempdir()) + "/"
A = "document.querySelector('#app-arena')._api"


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"                                                  # connexions gardées ouvertes : sous Windows, une par fichier finit en ERR_CONNECTION_RESET

    def log_message(self, *a):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:                                                  # navigateur fermé ou page quittée
            pass


http.server.ThreadingHTTPServer.request_queue_size = 256              # la page demande plus de cent images d'un coup
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/static/" % srv.server_port
errs, lost = [], []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-angle=d3d11"]) if os.name == "nt" else launch(pw)[0]      # sous Windows : vraie carte graphique (le rendu logiciel fige la page)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    top = ctx.new_page(); top.set_default_timeout(60000)
    top.on("pageerror", lambda e: errs.append(str(e)[:200]))
    top.on("response", lambda r: lost.append(r.url) if r.status == 404 else None)

    top.on("requestfailed", lambda r: print("échec réseau", r.failure, r.url[-60:]) if "ABORTED" not in str(r.failure) else None)

    # ---- comme dans l'interface : la fenêtre principale (plateau minimal, vraies feuilles et vrai script) et la page Échecs dans une iframe
    top.route("**/static/_main.html", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body="""<!doctype html><link rel=stylesheet href=/static/defi.css><link rel=stylesheet href=/static/chess_ui.css>
      <body style="margin:0"><div id=cs class=cs-x style="--bsq:80px"><div class=cs-left><div id=cs-board></div></div></div><script>const B="rnbqkbnrpppppppp"+".".repeat(32)+"PPPPPPPPRNBQKBNR";
      document.getElementById("cs-board").innerHTML=[...B].map((p,i)=>`<div class="cs-sq${((i>>3)+i)%2?"":" l"}">${p=="."?"":`<span class="cs-p" data-k="${p==p.toUpperCase()?"w":"b"}${p.toLowerCase()}"></span>`}</div>`).join("")</script>
      <script src=/static/chess_skin.js></script>
      <iframe name=learn src=/static/learn/index.html style="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999"></iframe>"""))
    top.goto(BASE + "_main.html")
    pg = top.frame(name="learn"); pg.wait_for_selector("#top-skin .hi"); ev = pg.evaluate

    def look():
        """(pièce, case claire, fond) du plateau de la fenêtre principale"""
        top.wait_for_timeout(500)
        return top.evaluate("""[getComputedStyle(document.querySelector('.cs-p[data-k=wk]')).backgroundImage, getComputedStyle(document.querySelector('.cs-sq.l')).backgroundColor,
            getComputedStyle(document.getElementById('cs-board')).backgroundImage]""")

    k, c, _bg = look()
    check("img/chess/wk.png" in k and c == "rgb(229, 223, 214)", "fenêtre principale : jeu d'origine")

    # ---- sélecteur
    check(ev("ENOS.skins.cur().id") == "classic", "par défaut : jeu d'origine")
    ev("ENOS.settings.set('eco', {b: 5000, own: ENOS.skins.LIST.filter(s => s.id !== 'jade').map(s => s.id), log: []})")
    pg.click("#top-skin"); pg.wait_for_selector("#app-chesstheme .th-k")
    n = ev("ENOS.skins.LIST.length")
    check(n == ev("document.querySelectorAll('#app-chesstheme .th-k').length") and n >= 11, "écran Thème : les %d plateaux, packs compris" % n)
    pg.click('#app-chesstheme [data-k="rocket"]')
    top.screenshot(path=SH + "pc_skins_choix.png")
    k, c, _bg = look()
    check("img/chess/wk.png" in k and c == "rgba(0, 0, 0, 0)" and "rocket/plateau" in _bg, "fenêtre principale : plateau Rocket League, pièces d'origine")
    pg.click('#app-chesstheme [data-t="pieces"]'); pg.click('#app-chesstheme [data-k="lol"]')
    k, c, _bg = look()
    check("skins/lol/wk.webp" in k and "rocket/plateau" in _bg, "fenêtre principale : pièces League of Legends sur plateau Rocket League")
    check(ev("ENOS.rl.active() && !ENOS.lol.active()"), "les sons et le thème suivent le PLATEAU")
    pg.click('#app-chesstheme [data-k="jade"]'); pg.wait_for_selector(".itm")
    pg.click(".itm-buy"); pg.click(".itm-buy"); pg.wait_for_timeout(300)
    check(ev("ENOS.eco.owned('jade') && ENOS.eco.bal()") == 3600, "thème verrouillé : fiche de la boutique, achat en deux pressions")
    pg.wait_for_timeout(1500); top.screenshot(path=SH + "pc_item.png"); pg.click(".itm-x")
    ev("ENOS.skins.set('signature')"); check("embleme.webp" in look()[2], "fenêtre principale : emblème")
    ev("ENOS.skins.set('glacier')"); check(look()[1] == "rgb(205, 227, 231)", "fenêtre principale : skin sans plateau dessiné = couleurs des cases")
    ev("ENOS.suite.open('shop')"); pg.wait_for_selector("#app-shop .sh-c"); pg.wait_for_timeout(900); top.screenshot(path=SH + "pc_shop.png")
    ev("ENOS.suite.open('ranked')"); pg.wait_for_selector("#rk-go"); pg.wait_for_timeout(500); top.screenshot(path=SH + "pc_ranked.png")
    ev("ENOS.suite.open('hub')"); pg.wait_for_timeout(900); ev("document.querySelector('[data-id=ranked]').scrollIntoView({block: 'center'})"); pg.wait_for_timeout(900); top.screenshot(path=SH + "pc_hub_new.png")
    # partie finie dans la fenêtre principale : créditée une fois par la page Échecs
    before = ev("ENOS.eco.bal()")
    top.evaluate("localStorage.setItem('enos.eco.pending', JSON.stringify([{res: 'win', moves: 24, mate: true, brill: 1}]))"); pg.wait_for_timeout(400)
    check(ev("ENOS.eco.bal()") == before + 170 and ev("localStorage.getItem('enos.eco.pending')") is None, "partie de la fenêtre principale : +170")
    sizes = ev("""Promise.all(ENOS.skins.LIST.filter(s => s.id !== 'classic').flatMap(s => 'kqrbnpKQRBNP'.split('').map(p => ENOS.skins.path(p, s.id)).concat(s.t ? ['img/skins/' + s.id + '/plateau.webp'] : []))
        .map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = u; })))""")
    check(all(sizes), "toutes les images des skins servies sur PC (%d)" % len(sizes))

    # ---- packs dans l'Arène
    ev("ENOS.suite.open('arena')"); pg.wait_for_function("!!document.querySelector(\"#app-arena\")._api || /indisponible/.test(document.querySelector(\"#app-arena\").textContent)"); pg.wait_for_timeout(800)
    for skin, theme, obj in (("rocket", "rltheme", "rl"), ("lol", "loltheme", "lol")):
        ev("ENOS.settings.set('chess.skin', '%s')" % skin)
        ev(A + ".launch('coach', {color: 'w', elo: 800})"); pg.wait_for_timeout(1500)
        top.screenshot(path=SH + "pc_pack_%s_entree.png" % skin); pg.wait_for_timeout(5000)
        check(ev("document.documentElement.classList.contains('%s')" % theme), "%s : thème du pack en partie" % skin)
        check(ev("ENOS.%s.played().length" % obj) > 0, "%s : sons %s" % (skin, ev("ENOS.%s.played()" % obj)))
        check("skins/%s/plateau.webp" % skin in ev("getComputedStyle(document.querySelector('#df-board .cboard, #df-board.cboard')).backgroundImage"), "%s : terrain affiché (PC)" % skin)
        check(ev("document.querySelector('#df-board').getBoundingClientRect().width") > 420, "%s : plateau dans la colonne centrale" % skin)
        check(0.4 < ev("(() => { const e = document.querySelector('#df-eval'); return e.offsetWidth / e.parentNode.offsetWidth; })()") < 0.6, "%s : barre d'évaluation à moitié au départ" % skin)
        check("stade.webp" not in ev("getComputedStyle(document.querySelector('#app')).backgroundImage"), "%s : décor dessiné une seule fois" % skin)
        top.screenshot(path=SH + "pc_pack_%s.png" % skin)
        pg.click("#df-back"); pg.wait_for_timeout(400)
        check(not ev("document.documentElement.classList.contains('%s')" % theme), "%s : thème retiré en sortie" % skin)
        check(ev("ENOS.packEdit.ensure()") and ev("ENOS.packEdit.img('plateau')").startswith("data:"), "%s : données pour Chess Edit" % skin)
    files = ["audio/lol/faille.ogg", "audio/games/flick/amb_1.ogg", "audio/rl/but.mp3", "img/rl/stade.webp", "img/lol/cristal.webp"]
    check(all(top.request.get(BASE + "learn/" + f).ok for f in files), "sons et images des packs présents")
    ev("ENOS.settings.set('chess.skin', 'classic')")
    check("img/chess/wk.png" in look()[0], "fenêtre principale : retour au jeu d'origine")
    ev("ENOS.settings.set('chess.skin', 'carmin')"); top.evaluate("document.querySelector('iframe').remove()"); top.wait_for_timeout(600); top.screenshot(path=SH + "pc_skins_principal.png")
    bad = [u for u in lost if "favicon" not in u and "/api/" not in u]              # /api/ : pas de serveur E.N.O.S. ici
    check(not bad, "aucun fichier manquant %s" % bad[:5]); check(not errs, "aucune erreur JS %s" % errs[:4])
    b.close()
srv.shutdown()
raise SystemExit(1 if BAD else 0)
