"""ETO Coach : diagnostic tiré des vraies parties (fuites d'Elo), plan 30 jours, séance d'exercices sur ses propres erreurs (répétition espacée, « Pourquoi ? »),
limites de l'offre gratuite, import Chess.com (pont natif simulé), carte à partager."""
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
SEED = """(() => {
  const E = window.ENOS, pad = (l, n, v) => l.concat(Array(Math.max(0, n - l.length)).fill(v));
  const rec = (k, sans, evals, bad, me, vs) => { const ch = new Chess(), mv = []; sans.forEach((san, i) => { const m = ch.move(san); if (!m) throw new Error('coup illégal ' + san + ' partie ' + k); const b = bad[i] || ['good', 5, '']; mv.push([m.from + m.to + (m.promotion || ''), m.san, b[0], b[1], evals[i], b[2]]); });
    return { t: Date.now() - (10 - k) * 3600000, id: 'seed' + k, me, pw: me === 'w' ? 'Toi' : vs, pb: me === 'w' ? vs : 'Toi', result: 'les Noirs gagnent', plies: mv.length, acc: 70, mv, pgn: ch.pgn(), ch: [], pk: ['', ''], tc: '' }; };
  const A = ['e4','e5','Nf3','Nc6','Bb5','a6','Ba4','b5','Bb3','Nf6','Nxe5','Nxe5','d4','Ng6','e5','Ng8','O-O','d6','Qf3','Be6'];
  const B = ['e4','e5','Nf3','Nc6','Bc4','Nf6','d3','Be7','Nxe5','Nxe5','d4','Nxc4','e5','Ng8','O-O','d6','Qf3','Be6','Nc3','c6'];
  const Cg = ['e4','e5','Bc4','Nc6','Qh5','a6','d3','Nf6','Qf3','d6','h3','Be7','Nc3','O-O','Bg5','h6','Bh4','b5','Bb3','Bb7'];
  const D = ['e4','e5','Qh5','Nc6','Bc4','a6','Nf3','Qe7','O-O','Nf6','Qh4','d6','d3','Be6','Nc3','h6','a3','b5','Ba2','g5'];
  const list = [
    rec(1, A, [30,20,30,25,30,20,40,30,40,30,-280,-280,-290,-290,-300,-300,-300,-300,-300,-300], { 10: ['blunder', 310, 'O-O'] }, 'w', 'Mittens'),
    rec(2, B, pad([30,30,30,30,30,30,30,30,-290], 20, -300), { 8: ['blunder', 320, 'O-O'] }, 'w', 'Nasko'),
    rec(3, Cg, pad([30,30,30,30,30,9998,120], 20, 120), { 6: ['miss', 1000, 'Qxf7#'] }, 'w', 'Lelex'),
    rec(4, D, pad([30,30,30,30,30,9998,150], 20, 150), { 6: ['miss', 1000, 'Qxf7#'] }, 'w', 'GhorGhor'),
  ];
  E.settings.set('defi.hist', list); ['games','deck','start','log','user'].forEach((k) => E.settings.set('coach.' + k, k === 'user' ? {} : k === 'start' ? null : []));
  return list.length; })()"""
PGN = lambda w, b, moves, d: '[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "%s"]\n[White "%s"]\n[Black "%s"]\n[Result "0-1"]\n[UTCDate "%s"]\n[UTCTime "10:00:00"]\n[Link "https://www.chess.com/game/live/%s"]\n\n%s 0-1' % (d, w, b, d, d.replace(".", ""), moves)
P1 = PGN("Nass", "Bob", "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 b5 5. Bb3 Nf6 6. Nxe5 Nxe5 7. d4 Ng6 8. e5 Ng8 9. O-O d6 10. Qf3 Be6 11. Bxe6 fxe6 12. Qxa8 Qxa8", "2026.11.20")
P2 = PGN("Bob", "nass", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Be7 5. Nc3 d6 6. h3 O-O 7. O-O Na5 8. Bb3 Nxb3 9. axb3 c6 10. Be3 Qc7 11. Qd2 Be6", "2026.11.21")
with sync_playwright() as pw:
    b, ctx = launch(pw); pg = open_app(ctx, errs)
    check(pg.evaluate(SEED) == 4, "4 parties jouées dans l'application (deux pièces laissées en prise, deux mats manqués)")
    open_tool(pg, "coach")
    A = "document.querySelector('#tool-coach .suite-body')._api"
    t = pg.inner_text("#tool-coach .suite-body")
    check("+100 Elo" in t and "4 prêtes" in t and "Chess.com" in t and "Lichess" in t, "accueil : la promesse, les parties prêtes, les imports")
    check(pg.locator(".co-hero .co-eto .co-bub").count() == 1 and len(pg.inner_text(".co-hero .co-bub")) > 15, "ETO accueille le joueur : « %s »" % pg.inner_text(".co-hero .co-bub"))
    check(pg.evaluate("document.documentElement.classList.contains('etotheme') && document.documentElement.classList.contains('incoach')"), "ambiance d'ETO active dans le coach (thème blanc et cyan)")
    check(pg.evaluate("!document.querySelector('#co-go').disabled"), "diagnostic disponible dès 3 parties")
    pg.wait_for_timeout(500); pg.screenshot(path=SH + "coach_1_accueil.png")
    pg.click("#co-go"); pg.wait_for_selector(".co-leak")
    P = pg.evaluate("window.ENOS.coach.profile()")
    names = [l["n"] for l in P["top"]]
    check(P["games"] == 4 and P["moves"] == 40 and 100 <= P["elo"] <= 3200, "diagnostic : 4 parties, 40 coups, Elo de jeu %s, précision %s %%" % (P["elo"], P["acc"]))
    check("Pièces laissées en prise" in names and "Mats manqués" in names, "fuites trouvées : %s" % ", ".join("%s (+%s Elo, %s %%)" % (l["n"], l["gain"], l["share"]) for l in P["top"]))
    check(all(10 <= l["gain"] <= 250 for l in P["top"]), "gains estimés bornés")
    check(pg.locator(".co-leak").count() == len(P["top"]) and "TES FUITES D'ELO" in pg.inner_text("#tool-coach .suite-body"), "les fuites sont affichées avec leur gain")
    pg.wait_for_timeout(700); pg.screenshot(path=SH + "coach_2_diagnostic.png", full_page=False)
    pg.click(".co-leak [data-see]"); pg.wait_for_selector("#sheet #co-ex .cb-ar path, #sheet #co-ex .cb-ar line, #sheet #co-ex .cb-ar polyline", state="attached")
    check("Il fallait" in pg.inner_text("#sheet"), "exemple : la position de la partie, le coup joué et celui qu'il fallait")
    pg.wait_for_timeout(400); pg.screenshot(path=SH + "coach_3_exemple.png")
    pg.evaluate("window.ENOS.ui.closeSheet(true)")
    pg.click("#co-start"); pg.wait_for_selector(".co-plan")
    t = pg.inner_text("#tool-coach .suite-body")
    check("JOUR" in t and "/ 30" in t and "SÉANCE DU JOUR" in t and "4 exercices" in t, "plan lancé : jour 1/30, séance du jour de 4 exercices")
    check(pg.evaluate("window.ENOS.coach.plan().goal") == P["elo"] + 100, "objectif : Elo de départ + 100")
    pg.wait_for_timeout(400); pg.screenshot(path=SH + "coach_4_plan.png")

    # ---------------------------------------------------------------- la séance
    pg.click("#co-ses"); pg.wait_for_selector("#co-board .cb-pc")
    card = pg.evaluate(A + ".X.c")
    check(card["box"] == 0 and len(pg.inner_text("#co-say")) > 15, "exercice : la position de SA partie (contre %s, coup %s) — ETO : « %s »" % (card["vs"], card["n"], pg.inner_text("#co-say")))
    pg.wait_for_timeout(300); pg.screenshot(path=SH + "coach_5_exercice.png")
    tap = lambda uci: (pg.evaluate(A + ".tap('%s')" % uci[:2]), pg.evaluate(A + ".tap('%s')" % uci[2:4]))
    tap(card["uci"]); pg.wait_for_function("document.querySelector('#co-say').classList.contains('ko')", timeout=8000)
    check("le coup de ta partie" in pg.inner_text("#co-say") and pg.locator("#co-btns button", has_text="POURQUOI").count() == 1, "rejouer sa gaffe : refusé, bouton « POURQUOI ? »")
    pg.locator("#co-btns button", has_text="POURQUOI").click()
    pg.wait_for_selector("#co-board .eh-hand.on", timeout=8000); pg.wait_for_timeout(2600); pg.screenshot(path=SH + "coach_6_pourquoi.png")
    check(pg.locator("#co-board .eh-hand").count() == 2, "« Pourquoi ? » : les mains hologrammes rejouent le coup et sa réfutation")
    pg.wait_for_function("!document.querySelector('#co-board .eh-layer') && document.querySelector('#co-btns button')", timeout=30000)
    check(pg.evaluate(A + ".X.ch.fen()") == card["fen"], "retour à la position de départ")
    tap(card["bestUci"]); pg.wait_for_function("document.querySelector('#co-say').classList.contains('ok')", timeout=8000)
    check(pg.evaluate("document.querySelector('#co-say b.good') !== null"), "le bon coup est reconnu : « %s »" % pg.inner_text("#co-say")[:60])
    pg.screenshot(path=SH + "coach_7_bon.png")
    d0 = pg.evaluate("window.ENOS.settings.get('coach.deck').find((c) => c.id === '%s')" % card["id"])
    check(d0["box"] == 0 and d0["ko"] == 1, "ratée au premier essai : la carte reviendra demain")
    check(pg.evaluate(A + ".X.cards.length") == 5, "et elle est reposée à la fin de la séance")
    pg.locator("#co-btns button", has_text="SUIVANT").click()
    # carte 2 : un coup quelconque qui ne suffit pas (vérifié par le moteur), puis la solution
    c2 = pg.evaluate(A + ".X.c")
    bad = pg.evaluate("(() => { const c = %s.X.c, ch = new Chess(c.fen); const m = ch.moves({ verbose: true }).find((m) => m.piece === 'p' && m.from[0] === 'a'); return m.from + m.to; })()" % A)
    tap(bad); pg.wait_for_function("document.querySelector('#co-say').classList.contains('ko') || document.querySelector('#co-say').classList.contains('ok')", timeout=20000)
    check(pg.evaluate("document.querySelector('#co-say').classList.contains('ko')"), "un coup faible est refusé après vérification par le moteur : « %s »" % pg.inner_text("#co-say")[:50])
    pg.locator("#co-btns button", has_text="SOLUTION").click()
    check("Il fallait" in pg.inner_text("#co-say"), "solution montrée avec les flèches")
    pg.locator("#co-btns button", has_text="SUIVANT").click()
    # cartes 3 et 4 : trouvées du premier coup ; puis les deux cartes ratées, reposées en fin de séance
    check(pg.evaluate(A + ".X.cards.length") == 6, "les deux cartes ratées sont reposées en fin de séance")
    for k in range(4):
        c = pg.evaluate(A + ".X.c")
        if k == 2: check("refait" in pg.inner_text("#co-say") and c["id"] == card["id"], "la première carte ratée revient : « %s »" % pg.inner_text("#co-say")[:40])
        tap(c["bestUci"]); pg.wait_for_function("document.querySelector('#co-say').classList.contains('ok')", timeout=8000)
        pg.locator("#co-btns button").first.click()
    pg.wait_for_selector(".co-done")
    check("2 / 4" in pg.inner_text(".co-done h2").replace("\\n", " "), "bilan de séance : %s" % pg.inner_text(".co-done h2"))
    pg.wait_for_timeout(700); pg.screenshot(path=SH + "coach_8_bilan.png")
    log = pg.evaluate("window.ENOS.settings.get('coach.log')"); dk = pg.evaluate("window.ENOS.settings.get('coach.deck')")
    check(len(log) == 1 and log[0]["n"] == 4 and log[0]["ok"] == 2 and log[0].get("full") == 1, "séance enregistrée : %s" % log)
    check(sorted(c["box"] for c in dk) == [0, 0, 1, 1], "répétition espacée : 2 cartes montent d'une boîte, 2 reviennent demain")
    pg.click("#co-end"); pg.wait_for_selector(".co-plan")
    t = pg.inner_text("#tool-coach .suite-body")
    check("Séance du jour faite" in t and "SÉANCE BONUS" in t and pg.evaluate("document.querySelector('#co-ses').disabled"), "séance du jour faite ; plus rien à revoir aujourd'hui")
    check(pg.evaluate("window.ENOS.coach.plan().streak") == 1, "série : 1 jour")
    # le lendemain : les cartes ratées sont dues
    pg.evaluate("(() => { const E = window.ENOS, d = E.coachLib.today(); E.settings.set('coach.deck', E.settings.get('coach.deck').map((c) => ({ ...c, due: c.due - 1 }))); E.settings.set('coach.log', E.settings.get('coach.log').map((l) => ({ ...l, d: l.d - 1 }))); E.settings.set('coach.start', { ...E.settings.get('coach.start'), d: d - 1 }); })()")
    pg.evaluate(A + ".home()"); t = pg.inner_text("#tool-coach .suite-body")
    check("SÉANCE DU JOUR" in t and "4 exercices" in t and pg.evaluate("window.ENOS.coach.plan().day") == 2 and pg.evaluate("window.ENOS.coach.plan().streak") == 1, "jour 2 : nouvelle séance, la série tient")

    # ---------------------------------------------------------------- offre gratuite
    pg.evaluate("window.ENOS.settings.set('plan.test', 'eto_free')"); pg.evaluate(A + ".home()")
    check(pg.locator(".co-mini .co-lock").count() >= 1, "ETO Free : les séances ciblées portent l'étiquette PRO")
    pg.click(".co-mini"); pg.wait_for_selector("#sheet:not([hidden])")
    check("ETO Pro" in pg.inner_text("#sheet"), "séance ciblée en Free : feuille « Avec ETO Pro »")
    pg.evaluate("window.ENOS.ui.closeSheet(true)")
    check(pg.evaluate(A + ".view") == "home", "rien n'est lancé")
    pg.evaluate("window.ENOS.settings.set('plan.test', 'eto_pro')"); pg.evaluate(A + ".home()")
    pg.click(".co-mini"); pg.wait_for_selector("#co-board .cb-pc")
    check(pg.evaluate(A + ".X.focus") in ("en_prise", "mat_rate") and pg.evaluate(A + ".X.cards.every((c) => c.motif === " + A + ".X.focus)"), "ETO Pro : séance ciblée sur une fuite (%s)" % pg.evaluate(A + ".X.focus"))
    pg.click("#co-quit"); pg.wait_for_selector(".co-plan")
    pg.evaluate("window.ENOS.settings.set('plan.test', '')")

    # ---------------------------------------------------------------- import Chess.com (pont natif simulé)
    pg.evaluate("""(pgn) => { window.__paths = []; window.ENOS.native.fetch = async (o) => { window.__paths.push(o.provider + o.path); return o.path.endsWith('/pgn') && window.__paths.length === 1 ? { status: 200, text: pgn } : { status: 200, text: '' }; }; }""", P1 + "\n\n" + P2)
    pg.click("#co-more"); pg.wait_for_selector("#co-cc")
    import time; t0 = time.time()
    pg.fill("#co-cc", "Nass"); pg.click("#co-cc-go")
    pg.wait_for_function("(window.ENOS.settings.get('coach.games') || []).length === 2 && !window.ENOS.coach.job()", timeout=180000)
    dt = time.time() - t0
    check(dt < 30, "analyse rapide : 2 parties en %.1f s" % dt)
    g = pg.evaluate("window.ENOS.settings.get('coach.games')")
    check(pg.evaluate("window.__paths[0]").startswith("chesscom/pub/player/nass/games/") and pg.evaluate("window.__paths[0]").endswith("/pgn"), "requête : API publique de Chess.com, pseudo en minuscules")
    check([x["me"] for x in g] == ["w", "b"] and all(len(x["mv"]) >= 20 and x["mv"][0][4] is None and x["mv"][10][4] is not None for x in g), "2 parties importées et analysées, le camp du joueur est reconnu (Blancs puis Noirs)")
    check(pg.evaluate("window.ENOS.coach.profile().games") == 6, "elles rejoignent le diagnostic (6 parties)")
    f = [m for m in g[0]["mv"] if m[2] in ("blunder", "mistake") and m[5]]
    check(any(m[1] == "Nxe5" for m in f), "la gaffe de la partie importée (Cxe5) est trouvée avec le coup qu'il fallait : %s" % [(m[1], m[3], m[5]) for m in f][:3])
    pg.fill("#co-cc", "Nass"); pg.click("#co-cc-go"); pg.wait_for_timeout(1500)
    check(len(pg.evaluate("window.ENOS.settings.get('coach.games')")) == 2, "réimporter ne crée pas de doublon")
    # ---------------------------------------------------------------- carte à partager
    n = pg.evaluate("(async () => { const E = window.ENOS, cv = E.coach.shareCard(E.coach.profile(), E.coach.plan()); const b = await new Promise((r) => cv.toBlob(r, 'image/png')); return [cv.width, cv.height, b.size]; })()")
    check(n[0] == 1080 and n[1] == 1350 and n[2] > 20000, "carte à partager : image %sx%s, %s octets" % tuple(n))
    pg.evaluate("(() => { const E = window.ENOS, cv = E.coach.shareCard(E.coach.profile(), E.coach.plan()); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99999;object-fit:contain;background:#000'; cv.id = 'shot'; document.body.appendChild(cv); })()")
    pg.wait_for_timeout(300); pg.screenshot(path=SH + "coach_9_carte.png"); pg.evaluate("document.getElementById('shot').remove()")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
    # ---------------------------------------------------------------- petit écran (360 x 756) : rien ne déborde, séance en plein écran
    b = pw.chromium.launch(args=["--no-sandbox"], executable_path=os.environ.get("CHROMIUM") or "/opt/pw-browsers/chromium"); ctx = b.new_context(viewport={"width": 360, "height": 756})
    pg = open_app(ctx, errs); pg.evaluate(SEED.replace("'Mittens'", "'Lepoissonsteve80'").replace("'GhorGhor'", "'Lepoissonsteve80'")); open_tool(pg, "coach")
    wide = lambda: pg.evaluate("(() => { const r = document.querySelector('#co-root'); return [r.closest('.scroll').scrollWidth, [...r.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > 361).length]; })()")
    pg.wait_for_timeout(1200)                                                              # fin de l'animation d'ouverture du module (la page glisse)
    w = [wide()]; pg.click("#co-go"); pg.wait_for_selector(".co-leak"); w.append(wide()); pg.click("#co-start"); pg.wait_for_selector(".co-plan"); w.append(wide())
    pg.evaluate(A + ".start('mat_rate')"); pg.wait_for_selector("#co-board .cb-pc"); pg.wait_for_timeout(300); w.append(wide())
    check(all(x == [360, 0] for x in w), "360 px de large : aucun écran du coach ne déborde (%s)" % w)
    R = lambda s: pg.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }", s)
    bd, bt = R("#co-board"), R("#co-btns")
    check(bd[0] == 0 and bd[2] == 360 and bt[1] + bt[3] <= 756 and R("#top")[3] == 0 and R("#tabbar")[3] == 0, "séance : plateau bord à bord (%s px), boutons visibles, en-tête et onglets masqués" % bd[2])
    check(R(".co-eto")[3] == 78, "ETO et sa bulle : hauteur fixe pendant la séance")
    pg.click("#co-quit"); pg.wait_for_selector(".co-plan")
    check(R("#top")[3] > 0 and R("#tabbar")[3] > 0 and pg.evaluate("document.documentElement.classList.contains('etotheme')"), "fin de séance : en-tête et onglets reviennent, l'ambiance d'ETO reste")
    pg.evaluate("window.ENOS.tools.show('')"); pg.wait_for_timeout(300)
    check(not pg.evaluate("document.documentElement.classList.contains('etotheme') || document.documentElement.classList.contains('incoach')"), "en quittant le coach : thème d'ETO retiré")
    check(not errs, "petit écran : aucune erreur JS : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
