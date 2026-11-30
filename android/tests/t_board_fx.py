"""Plateau partagé (board.js) : case sélectionnée ENTIÈREMENT colorée (plus de collision avec la classe .sel des menus), pièce sélectionnée
qui reste sur sa case (lueur, pas de décalage), glisser-déposer à la souris, animation d'arrivée (la pièce se pose, éclat sobre : voir t_play_feel.py). Testé dans ChatGPT Prime."""
import os
from mobile_common import *

SHOTS = os.environ.get("SHOTS", "")
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    open_tool(pg, "prime")
    A = "document.querySelector('#tool-prime .suite-body')._api"
    pg.wait_for_selector("#pr-go", state="attached"); pg.click('#pr-col [data-c="w"]'); pg.click("#pr-go")
    pg.wait_for_function("(() => { const g = %s.g; return g && !g.busy && new Chess(g.st.fen).turn() === 'w'; })()" % A, timeout=20000)
    pg.locator("#pr-board").scroll_into_view_if_needed(); pg.wait_for_timeout(300)

    def ctr(sq):                                                                          # centre de la case, relu à chaque fois (la page peut défiler)
        bb = pg.locator('#pr-board [data-sq="%s"]' % sq).bounding_box()
        return bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2

    pg.mouse.click(*ctr("e2")); pg.wait_for_timeout(400)
    r = ev("""() => { const b = document.querySelector('#pr-board'), s = b.querySelector('.sq.sel'), n = b._cb.nodes.get('e2');
      if (!s || !n) return { sq: s ? s.dataset.sq : null, node: !!n, h: 0, w: -1, rad: '', lift: false, dx: 99, dy: 99, fen: %s.g.st.fen };
      const sb = s.getBoundingClientRect(), nb = n.getBoundingClientRect();
      return { sq: s.dataset.sq, h: sb.height, w: sb.width, rad: getComputedStyle(s).borderRadius, lift: n.classList.contains('lift'),""" % A + """
               dx: (nb.left + nb.width / 2) - (sb.left + sb.width / 2), dy: (nb.top + nb.height / 2) - (sb.top + sb.height / 2) }; }""")
    check(r["sq"] == "e2" and abs(r["h"] - r["w"]) < 1 and r["rad"] == "0px", "case sélectionnée entière (%.0fx%.0f, coins %s)" % (r["w"], r["h"], r["rad"]))
    check(r["lift"] and abs(r["dx"]) < 2 and abs(r["dy"]) < 2, "la pièce sélectionnée brille SUR sa case (décalage %.1f / %.1f px)" % (r["dx"], r["dy"]))
    if SHOTS: pg.locator("#pr-board").screenshot(path=os.path.join(SHOTS, "1_selection.png"))
    pg.mouse.click(*ctr("e2")); pg.wait_for_timeout(200)                                   # re-clic : désélection (ou reste sélectionnée selon le mode)

    pg.mouse.move(*ctr("d2")); pg.mouse.down()
    x0, y0 = ctr("d2"); x1, y1 = ctr("d4")
    for i in range(1, 11): pg.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); pg.wait_for_timeout(16)
    drag = ev("() => { const b = document.querySelector('#pr-board'); return { drag: !!b.querySelector('.pce.drag'), over: (b.querySelector('.sq.dragover') || {}).dataset?.sq || '' }; }")
    check(drag["drag"] and drag["over"] == "d4", "glisser : la pièce suit la souris, d4 survolée (%s)" % drag)
    if SHOTS: pg.locator("#pr-board").screenshot(path=os.path.join(SHOTS, "2_drag.png"))
    pg.mouse.up(); pg.wait_for_timeout(240)
    land = ev("() => { const b = document.querySelector('#pr-board'); return { landed: !!b.querySelector('.pce.landed'), fx: b.querySelectorAll('.fx-land .fx-ring').length, sparks: b.querySelectorAll('.fx-sp-gold').length }; }")
    if SHOTS: pg.locator("#pr-board").screenshot(path=os.path.join(SHOTS, "3_arrivee.png"))
    first = ev(A + ".g.acts.find((a) => a.from === 'd2')")
    check(first and first["to"] == "d4", "déposer : le coup d2-d4 est joué")
    check(land["landed"] and land["fx"] >= 1 and land["sparks"] == 0, "arrivée : la pièce se pose, la case s'éclaire une fois (sobre, sans étincelles) (%s)" % land)
    pg.wait_for_timeout(900)
    n = ev("() => { const b = document.querySelector('#pr-board'), n = b._cb.nodes.get('d4'), s = b.querySelector('[data-sq=\"d4\"]').getBoundingClientRect(), nb = n.getBoundingClientRect(); return Math.hypot((nb.left + nb.width / 2) - (s.left + s.width / 2), (nb.top + nb.height / 2) - (s.top + s.height / 2)); }")
    check(n < 2, "après l'animation, la pièce est centrée sur d4 (%.1f px)" % n)
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
print("ÉCHECS :", BAD if BAD else "aucun")
raise SystemExit(1 if BAD else 0)
