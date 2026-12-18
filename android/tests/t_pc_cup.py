"""Version PC — tournois (1.181 / 1.182) dans static/learn : accueil, derniers combats, combat revu (lecture, pause, coup par coup), bouton CHESS EDIT, parties spectaculaires.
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


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass


http.server.ThreadingHTTPServer.request_queue_size = 256
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errs, lost = [], []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-angle=d3d11"]) if os.name == "nt" else launch(pw)[0]
    pg = b.new_context(viewport={"width": 1440, "height": 900}).new_page(); pg.set_default_timeout(30000); ev = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.on("response", lambda r: lost.append(r.url) if r.status == 404 else None)
    pg.goto("http://127.0.0.1:%d/static/learn/index.html" % srv.server_port, wait_until="domcontentloaded", timeout=120000)
    pg.wait_for_function("window.ENOS && ENOS.cupUi && ENOS.suite", timeout=120000)
    check(ev("ENOS.cupStars.g.length") > 10, "parties spectaculaires chargées : %s" % ev("ENOS.cupStars.g.length"))
    check(ev("ENOS.cup.circuit(ENOS.cup.now()).slice(0, 4).map((x) => x[0]).join()") == "glorius,enos,brillant,stockfish", "hiérarchie : GLORIUS, E.N.O.S., ETO, Stockfish")
    pg.click('[data-t="cups"]'); pg.wait_for_selector("#app-cups .cu-pc"); pg.wait_for_timeout(1500)
    check(ev("document.querySelectorAll('#app-cups .cu-pc').length") >= 6, "derniers combats affichés")
    try:   # les cartes entrent en glissant : on attend l'écran posé (8 s au plus) plutôt que de mesurer pendant l'entrée
        pg.wait_for_function("(() => { const a = document.querySelector('#app-cups'); return a.scrollWidth <= a.clientWidth + 1; })()", timeout=8000); ok = True
    except Exception:
        ok = False
    check(ok, "accueil : rien ne déborde %s" % ev("[document.querySelector('#app-cups').scrollWidth, document.querySelector('#app-cups').clientWidth]"))
    pg.screenshot(path=SH + "pc_cup_accueil.png")
    pg.locator("#app-cups .cu-pl").scroll_into_view_if_needed(); pg.wait_for_timeout(500); pg.screenshot(path=SH + "pc_cup_combats.png")
    ev("(document.querySelector('#app-cups .cu-pc.br') || document.querySelector('#app-cups .cu-pc')).click()"); pg.wait_for_selector(".cu-sp .cw-rp:not([hidden])"); pg.wait_for_timeout(3500)
    check("Revoir" in pg.inner_text(".cw-l"), "combat terminé : revu depuis le début")
    r = ev("(() => { const q = (s) => document.querySelector('.cu-sp ' + s).getBoundingClientRect(), o = q('.cw-bd'), a = q('.cw-act'); return [o.width, o.bottom, a.bottom, innerHeight, a.right, innerWidth]; })()")
    check(r[0] > 420 and r[1] <= r[3] and r[2] <= r[3] and r[4] <= r[5], "plateau et commandes tiennent dans l'écran %s" % r)
    pg.screenshot(path=SH + "pc_cup_revoir.png")
    pg.click('.cw-rp [data-k="9"]'); pg.wait_for_selector(".cu-sp.end"); pg.wait_for_timeout(700); pg.screenshot(path=SH + "pc_cup_fin.png")
    check(pg.is_visible(".cw-ce"), "bouton CHESS EDIT visible")
    pg.click(".cw-ce")   # Chess Edit est chargé à la demande sur PC (relais de pc_boot.js) : quelques secondes sur une machine chargée
    try:
        pg.wait_for_selector("#tool-chessedit", state="visible", timeout=30000); ok = True
    except Exception:
        ok = False
    check(ok, "CHESS EDIT s'ouvre sur PC")
    pg.wait_for_timeout(800)
    check(not pg.query_selector(".cu-sp"), "spectateur refermé")
    check(ev("ENOS.settings.get('chessedit.imports', []).filter((x) => x.cup).length") == 1, "combat enregistré pour Chess Edit")
    pg.screenshot(path=SH + "pc_cup_edit.png")
    bad = [u for u in lost if "favicon" not in u and "/api/" not in u]
    check(not bad, "aucun fichier manquant %s" % bad[:5]); check(not errs, "aucune erreur JS %s" % errs[:4])
    b.close()
srv.shutdown()
raise SystemExit(1 if BAD else 0)
