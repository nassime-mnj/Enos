"""Version PC — boss E.N.O.S. (1.183 → 1.186, porté dans static/learn) : module et dessins présents, interrupteur dans l'Arène,
déplacement au clavier (flèches, ZQSD / WASD par position physique) et à la souris sans clic, puis le vrai pat du joueur dans une partie de l'Arène.
Le test lance lui-même un serveur statique à la racine du dépôt (aucun serveur E.N.O.S. requis)."""
import functools
import http.server
import os
import re
import tempfile
import threading
from mobile_common import launch, check, BAD
from playwright.sync_api import sync_playwright

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
SH = (os.environ.get("SHOTS") or tempfile.gettempdir()) + "/"
RUN = "(o) => { window.__r = null; ENOS.enosBoss.run(o).then((r) => { window.__r = r; }); return 1; }"
LOYD = "e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6".split()   # 10. Qe6 = pat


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
BASE = "http://127.0.0.1:%d/static/learn/" % srv.server_port
errs, lost = [], []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-angle=d3d11"]) if os.name == "nt" else launch(pw)[0]
    pg = b.new_context(viewport={"width": 1440, "height": 900}).new_page(); pg.set_default_timeout(30000); ev = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.on("response", lambda r: lost.append(r.url) if r.status == 404 else None)
    pg.goto(BASE + "index.html", wait_until="domcontentloaded", timeout=120000)
    pg.wait_for_function("window.ENOS && ENOS.suite && ENOS.enosBoss", timeout=120000)
    check(ev("typeof ENOS.enosBoss.run") == "function", "module du boss chargé sur PC")
    for f in ("img/boss/canon_ouvert.webp", "img/boss/canon_ferme.webp", "audio/boss/enos_boss.mp3", "enos_boss.css"):
        check(pg.request.get(BASE + f).ok, "fichier présent : " + f)

    # ---- clavier : flèches, puis ZQSD (AZERTY) / WASD (QWERTY) = mêmes touches physiques
    ev(RUN, {"color": "w", "_god": True, "_mute": True, "_wave": 0, "_speed": 1})
    pg.wait_for_function("ENOS.enosBoss._state && ENOS.enosBoss._state.phase === 'fight'", timeout=90000)
    pg.wait_for_timeout(1500)   # premières images du combat (bloom, chargement) : la boucle doit tourner avant de mesurer
    pos = lambda: ev("[ENOS.enosBoss._state.soul.x, ENOS.enosBoss._state.soul.y]")

    def held(key=None, code=None, ms=350):
        o = {"key": key, "code": code or ""}
        ev("(o) => dispatchEvent(new KeyboardEvent('keydown', o))", o); pg.wait_for_timeout(ms); ev("(o) => dispatchEvent(new KeyboardEvent('keyup', o))", o)

    for name, key, code, ax, sg in (("flèche gauche", "ArrowLeft", "ArrowLeft", 0, -1), ("Z (AZERTY) = haut", "z", "KeyW", 1, -1), ("W (QWERTY) = haut", "w", "KeyW", 1, -1),
                                    ("D = droite", "d", "KeyD", 0, 1), ("S = bas", "s", "KeyS", 1, 1), ("Q (AZERTY) = gauche", "q", "KeyA", 0, -1), ("A (QWERTY) = gauche", "a", "KeyA", 0, -1)):
        pg.wait_for_timeout(120); a = pos(); held(key, code); z = pos()
        check((z[ax] - a[ax]) * sg > 5, "%s : l'âme se déplace (%.0f → %.0f)" % (name, a[ax], z[ax]))
        ev("ENOS.enosBoss._state.soul.x = innerWidth / 2; ENOS.enosBoss._state.soul.y = innerHeight * 0.62")
    # ---- souris : elle déplace l'âme sans clic (déplacement relatif)
    a = pos(); pg.mouse.move(700, 450); pg.mouse.move(760, 450, steps=6); z = pos()
    check(z[0] - a[0] > 20, "souris sans clic : l'âme suit (%.0f → %.0f)" % (a[0], z[0]))
    pg.screenshot(path=SH + "pc_boss_combat.png")
    pg.keyboard.press("Escape")
    pg.wait_for_function("window.__r")
    check(ev("window.__r.skipped") is True, "Échap = passer")

    # ---- interrupteur de l'Arène
    pg.click('[data-t="arena"]'); pg.wait_for_selector("#ar-eboss", state="attached")
    check(pg.is_checked("#ar-eboss"), "interrupteur du boss visible et actif par défaut")
    check(ev("!!document.querySelector('.ar-card[data-id=\"naskoprime\"]')"), "Nasko Prime dans « Choisir un adversaire »")
    pg.locator("#ar-eboss").uncheck(); check(ev("ENOS.enosBoss.on()") is False, "coupé → pas de boss")
    pg.locator("#ar-eboss").check(); check(ev("ENOS.enosBoss.on()") is True, "remis → boss")

    # ---- vraie partie de l'Arène : le joueur fait pat → le boss
    moves = [{"uci": u, "san": u, "color": "wb"[i % 2], "q": {"key": "good", "label": "Bon", "loss": 0}, "ew": 0} for i, u in enumerate(LOYD)]
    ev("""(mv) => document.querySelector('#app-arena')._api.launch('enos', { color: 'w', resume: { moves: mv, t: Date.now(), chat: [] } })""", moves)
    pg.wait_for_timeout(2500)
    pg.locator('#df-board [data-sq="c8"]').click(); pg.locator('#df-board [data-sq="e6"]').click()
    try:
        pg.wait_for_selector(".eboss", timeout=15000); ok = True
    except Exception:
        ok = False
    check(ok, "pat du joueur dans l'Arène → boss E.N.O.S.")
    if ok:
        pg.wait_for_timeout(2500); pg.screenshot(path=SH + "pc_boss_arene.png")
        pg.wait_for_selector(".eboss-skip.on", timeout=8000); pg.click(".eboss-skip"); pg.wait_for_timeout(1500)
        txt = ev("document.querySelector('#df-game') ? document.querySelector('#df-game').innerText : ''")
        check(bool(re.search(r"[Pp]at", txt)), "la partie se termine en pat (nulle)")
    bad = [u for u in lost if "favicon" not in u and "/api/" not in u and "sfx.js" not in u]
    check(not bad, "aucun fichier manquant %s" % bad[:5]); check(not errs, "aucune erreur JS %s" % errs[:4])
    b.close()
print("\nÉCHECS :", BAD if BAD else "aucun")
