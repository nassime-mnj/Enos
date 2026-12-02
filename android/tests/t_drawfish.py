"""Drawfish (4000 Elo) : il cherche la nulle à tout prix — pat plutôt que mat, jamais de mat donné, avantage rendu, répétition ; logos de Stockfish et de Drawfish."""
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
with sync_playwright() as pw:
    kw = {"executable_path": os.environ.get("CHROMIUM") or "/opt/pw-browsers/chromium"}
    b = pw.chromium.launch(args=["--no-sandbox"], **kw); ctx = b.new_context(viewport={"width": 360, "height": 756})
    pg = open_app(ctx, errs); open_tool(pg, "defis"); A = "document.querySelector('#tool-defis .suite-body')._api"
    t = pg.locator('#tool-defis [data-m="drawfish"]')
    check(t.count() >= 1, "Drawfish dans les Défis (Légendes)")
    info = pg.evaluate("(() => { const d = window.ENOS.aiBots.def.drawfish, p = window.ENOS.aiBots.prof.drawfish; return [d.name, d.elo, d.img, p.draw, !!window.ENOS_BOT_LINES.drawfish.draw.length]; })()")
    check(info == ["Drawfish", 4000, "img/bots/drawfish.png", True, True], "fiche : %s" % info)
    sizes = pg.evaluate("Promise.all(['img/bots/stockfish.png', 'img/bots/drawfish.png'].map((s) => new Promise((r) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, px = (X, Y) => [...d.slice((Y * c.width + X) * 4, (Y * c.width + X) * 4 + 4)]; r([i.naturalWidth, px(2, 2)[3], px(60, 60), px(250, 250)]); }; i.onerror = () => r(null); i.src = s; })))")
    g, dr = sizes[0], sizes[1]
    check(g and dr and g[0] == 320 and g[1] == 0 and dr[1] == 0, "les deux logos se chargent, coins transparents")
    check(g[2][1] > g[2][0] + 20 and g[2][1] > g[2][2] + 20, "Stockfish : cases VERTES (%s)" % g[2][:3])
    check(abs(dr[2][0] - dr[2][1]) < 14 and abs(dr[2][1] - dr[2][2]) < 14, "Drawfish : cases GRISES (%s)" % dr[2][:3])
    check(pg.evaluate("!!(window.ENOS_IMG && window.ENOS_IMG['img/bots/drawfish.png'] && window.ENOS_IMG['img/bots/stockfish.png'])"), "logos disponibles pour les rendus vidéo (Chess Edit)")
    after = lambda fen, u: pg.evaluate("([fen, u]) => { const c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return { mate: c.in_checkmate(), pat: c.in_stalemate(), dead: c.insufficient_material(), fen: c.fen() }; }", [fen, u])
    mv = lambda fen: pg.evaluate("(fen) => %s.drawMove(fen).then((r) => r.uci)" % A, fen)
    # 1. le pat plutôt que le mat : D + R contre R seul, mat en un possible (Df8#, Dg7#) — il joue le coup qui fait PAT
    f1 = "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"; u = mv(f1); r = after(f1, u)
    check(r["pat"] and not r["mate"], "mat en un sur l'échiquier : il préfère faire PAT (%s)" % u)
    # 2. jamais de mat donné : Ta8# existe, il joue autre chose
    f2 = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"; u = mv(f2); r = after(f2, u)
    check(u != "a1a8" and not r["mate"], "mat du couloir disponible : il ne le donne pas (%s)" % u)
    # 3. avantage rendu : avec une dame de plus, il ramène la position vers l'égalité
    f3 = "6k1/5ppp/8/8/4Q3/8/5PPP/6K1 w - - 0 1"; u = mv(f3)
    ev = pg.evaluate("async ([fen, u]) => { const E = window.ENOS, c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4) }); const b = await E.brain.evaluate(fen, 500), a = await E.brain.evaluate(c.fen(), 700); return [Math.min(b.w, 3000), a.w]; }", [f3, u])
    check(ev[0] >= 600 and abs(ev[1]) <= 250, "une dame d'avance : il la rend (%s, évaluation %+d → %+d)" % (u, ev[0], ev[1]))
    # 4. matériel insuffisant : il prend la dernière pièce adverse si cela fait nulle
    f4 = "8/8/4k3/8/8/2n5/3B4/4K3 w - - 0 1"; u = mv(f4); r = after(f4, u)
    check(u == "d2c3" and r["dead"], "il prend la dernière pièce : matériel insuffisant, nulle (%s)" % u)
    # 5. Drawfish contre Drawfish : la partie finit nulle, vite
    pg.evaluate(A + ".launch('combat', {color: 'w', cw: 'drawfish', cb: 'drawfish'})")
    pg.wait_for_function("(() => { const g = %s.g; return g && g.over; })()" % A, timeout=240000)
    over = pg.evaluate(A + ".g.over"); n = pg.evaluate(A + ".g.moves.length")
    check(("nulle" in over.lower() or "pat" in over.lower()) and n <= 80, "Drawfish contre Drawfish : « %s » en %d demi-coups" % (over, n))
    pg.wait_for_timeout(1200); pg.screenshot(path=SH + "drawfish_fin.png")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
