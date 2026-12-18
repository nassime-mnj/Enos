"""NASKO PRIME (js/stale_bot.js, 2850 Elo, il veut le PAT ; dans ses parties, tout pat réveille le boss E.N.O.S.).
Module et portrait, place dans les Défis (éditions privées seulement), répliques (courtes, aucune référence religieuse),
choix de coups sur des positions écrites (il joue le pat, il ne mate jamais), puis une vraie partie : il TE met pat → le boss arrive avec son intro à lui.
Le taux de pat sur des parties entières se mesure avec android/tools/stale_lab.py (trop long pour un test)."""
import re
from mobile_common import *

errs = []
# Sam Loyd, 10 coups : les Blancs (Nasko Prime) mettent les Noirs pat par 10.Qe6 ; on rejoue jusqu'à 9...Kg6
LOYD = "e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6".split()

with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    check(ev("typeof ENOS.staleBot.move") == "function", "module chargé")
    check(pg.request.get(URL + "img/bots/naskoprime.png").ok, "portrait présent")
    check(ev("ENOS.botChat.bots.naskoprime.img") == "img/bots/naskoprime.png", "fiche du chat (portrait)")

    # ---- répliques : courtes, aucune référence religieuse
    lines = ev("[].concat(...Object.values(window.ENOS_BOT_LINES.naskoprime))")
    bad = [l for l in lines if re.search(r"\b(dieu|dieux|divin|enfer|paradis|ange|démon|diable|prière|miracle|sacré|god|hell|heaven)\b", l, re.I)]
    check(not bad, "aucune référence religieuse (%s)" % bad)
    check(max(len(l) for l in lines) <= 90, "répliques courtes (max %d caractères)" % max(len(l) for l in lines))

    # ---- choix de coups
    pat = ev("""async () => { const fen = (() => { const c = new Chess(); %s.forEach((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4) })); return c.fen(); })();
        const r = await ENOS.staleBot.move(fen, { mem: { stage: 'etau' }, ms: 300 }); const c = new Chess(fen); c.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4) }); return [r.uci, r.mode, c.in_stalemate()]; }""" % LOYD)
    check(pat[2] and pat[1] == "pat", "il joue le coup qui te met pat (%s)" % pat)
    nomate = ev("""async () => { const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'; const r = await ENOS.staleBot.move(fen, { mem: { stage: 'chasse' }, ms: 300 });
        const c = new Chess(fen); c.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4) }); return [r.uci, c.in_checkmate()]; }""")
    check(not nomate[1], "il ne mate jamais, même avec un mat en un (%s)" % nomate[0])
    hunt = ev("""async () => { const fen = '4k3/8/8/3q4/8/8/3Q4/4K3 w - - 0 1'; const r = await ENOS.staleBot.move(fen, { mem: { stage: 'chasse' }, ms: 300 }); return r.uci; }""")
    check(hunt == "d2d5", "chasse : il prend la dame offerte (%s)" % hunt)

    # ---- dans les Défis (famille « Bots E.N.O.S. »), seulement en édition privée
    open_tool(pg, "defis")
    check(ev("!!document.querySelector('#tool-defis [data-m=\"naskoprime\"], #tool-defis [data-id=\"naskoprime\"]')") or "Nasko Prime" in pg.inner_text("#tool-defis"), "Nasko Prime visible dans les Défis")

    # ---- vraie partie : le joueur a les Noirs ; Nasko Prime (Blancs) trouve 10.Qe6, pat → boss E.N.O.S. (intro « Nasko Prime t'a enfermé »)
    ev("ENOS.settings.set('defi.boss', true)")
    moves = [{"uci": u, "san": u, "color": "wb"[i % 2], "q": {"key": "good", "label": "Bon", "loss": 0}, "ew": 0} for i, u in enumerate(LOYD)]
    ev("""(mv) => document.querySelector('#tool-defis .suite-body')._api.launch('naskoprime', { color: 'b', resume: { moves: mv, t: Date.now(), chat: [] } })""", moves)
    try:
        pg.wait_for_selector(".eboss", timeout=40000); ok = True
    except Exception:
        ok = False
    check(ok, "Nasko Prime te met pat → boss E.N.O.S.")
    if ok:
        check(ev("ENOS.enosBoss.LINES.introPrime[1]") == "Nasko Prime t'a enfermé.", "intro du boss propre à Nasko Prime")
        pg.wait_for_selector(".eboss-skip.on", timeout=8000); pg.click(".eboss-skip"); pg.wait_for_timeout(1500)
        txt = ev("document.querySelector('#df-game') ? document.querySelector('#df-game').innerText : ''")
        check(bool(re.search(r"[Pp]at", txt)), "la partie se termine en pat")
    check(not errs, "aucune erreur JS (%s)" % errs[:3])
    b.close()

print("\nÉCHECS :", BAD if BAD else "aucun")
