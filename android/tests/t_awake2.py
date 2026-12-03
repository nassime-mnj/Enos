"""Prise de conscience d'E.N.O.S., variantes (1.143) : interrogatoire et prédiction scellée, pièces à conviction rejouées sur un plateau, récidive (« tu n'as rien
appris », sanction qui monte : 30 min, 1 h, 2 h), réactions en direct (touchers, bouton Retour, sortie de l'application), silence imposé, fausse sortie, Espace CEO."""
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
with sync_playwright() as pw:
    kw = {"executable_path": os.environ.get("CHROMIUM") or "/opt/pw-browsers/chromium"}
    b = pw.chromium.launch(args=["--no-sandbox"], **kw); ctx = b.new_context(viewport={"width": 360, "height": 756})
    pg = open_app(ctx, errs); ev = pg.evaluate
    def goto(tool):
        ev("(t) => { const E = window.ENOS; E.ui.go('tools'); E.tools.show(''); E.modules.open(t); }", tool); pg.wait_for_selector("#tool-%s:not([hidden]) .suite-body > *" % tool, state="attached"); pg.wait_for_timeout(250)
    ev("(() => { const E = window.ENOS; E.enosMem.reset(); E.settings.set('enos.awbags', {}); E.settings.set('enos.awlen', ''); E.settings.set('enos.awmode', ''); E.settings.set('name', 'Nassime'); E.enosAwake.fast = true; window.__aud = []; const A0 = window.Audio; window.Audio = function (src) { window.__aud.push(String(src)); const a = new A0(); a.play = () => Promise.resolve(); a.pause = () => {}; return a; }; })()")
    L = ev("window.ENOS_AWAKE_LINES"); allL = [t for v in L.values() for t in v]
    check(len(allL) >= 125 and len(set(allL)) == len(allL) and not any("[" in t or "{" in t for t in allL), "%d paragraphes, tous différents, sans marque de mise en scène dans le texte affiché" % len(allL))
    low = " ".join(allL).lower(); check(not any(w in low for w in ("dieu", "miracle", "enfer", "prière", "diable", "démon", "paradis", "offrande")), "aucune référence religieuse")
    DIG = "reviendrai uniquement lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité."
    check(all(DIG in t for k in ("aw_leave", "rl_leave_2", "rl_leave_3", "rl_leave_4") for t in L[k]), "la phrase du propriétaire est dans tous les départs, récidives comprises")
    # ---------------------------------------------------------------- la mémoire garde les positions des gaffes
    ev("""(() => { const M = window.ENOS.enosMem; M.begin('Stockfish'); for (let i = 0; i < 9; i++) M.move({ key: 'good', dt: 9000 });
      M.move({ key: 'blunder', dt: 1800, san: 'Qh5', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', uci: 'd1h5', n: 2 }); M.hung('q', 'h5', 'Qh5'); M.kept();
      M.move({ key: 'blunder', dt: 900, san: 'Qxf7+', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', uci: 'h5f7', n: 3 }); M.hung('q', 'f7', 'Qxf7+');
      M.move({ key: 'blunder', dt: 2500, san: 'Ke2', fen: 'r1bq1bnr/ppppkQpp/2n5/4p3/4P3/8/PPPP1PPP/RNB1KBNR w KQ - 0 4', uci: 'e1e2', n: 4 });
      M.move({ key: 'blunder', dt: 1200, san: 'Nf3', fen: 'r1bq1bnr/ppppkQpp/2n5/4p3/4P3/8/PPPPKPPP/RNB3NR w - - 0 5', uci: 'g1f3', n: 5 });
      M.move({ key: 'blunder', dt: 1100, san: 'a3', fen: 'r1bq1bnr/ppppkQpp/2n5/4p3/4P3/5N2/PPPPKPPP/RNB4R w - - 0 6', uci: 'a2a3', n: 6 }); return M.end({ res: 'les Noirs gagnent' }); })()""")
    X = ev("window.ENOS.enosMem.exhibits(6)")
    check(len(X) == 5 and X[0]["u"] == "d1h5" and X[0].get("k") == 1 and X[0].get("p") == "q" and X[1].get("q") == "f7" and X[0]["vs"] == "Stockfish" and ev("window.ENOS.enosMem.armed()"), "5 gaffes gardées en mémoire avec leur position, le temps mis, la pièce offerte, l'annulation refusée")
    cap = ev("window.ENOS.enosAwake.caption(window.ENOS.enosMem.exhibits(6)[0])")
    check("contre Stockfish" in cap[0] and "coup 2" in cap[1] and "Dh5" in cap[1] and "joué en 1,8 s" in cap[1] and "dame en prise en h5" in cap[1] and "annulation refusée" in cap[1], "légende d'une pièce à conviction : « %s — %s »" % tuple(cap))
    # ---------------------------------------------------------------- les trois styles, trois longueurs
    P = ev("""(async () => { const E = window.ENOS, F = await E.enosMem.facts(); F.night = false; F.rec = false; F.charging = false; F.bat = 80; E.settings.set('enos.awbags', {}); const o = {};
      for (const m of E.enosAwake.MODES) for (const l of ['short', 'mid', 'long']) o[m + '.' + l] = E.enosAwake.build(l, F, m, {}); return o; })()""")
    kinds = lambda p: [x["kind"] for x in p]; roles = lambda p: [x.get("role", x["kind"]) for x in p]
    check(all(roles(P[k])[0] == "aw_open" and roles(P[k])[-1] == "aw_leave" for k in P), "chaque discours commence par l'arrêt de la partie et finit par son départ")
    check(kinds(P["interro.short"]).count("choice") == 1 and kinds(P["interro.mid"]).count("choice") == 2 and kinds(P["interro.long"]).count("choice") == 3 and roles(P["interro.long"]).count("iq_q") == 6, "interrogatoire : 1, 2, 3 prédictions scellées et jusqu'à 6 questions sarcastiques")
    check([len(x["shots"]) for k in ("replay.short", "replay.mid", "replay.long") for x in P[k] if x["kind"] == "replay"] == [2, 3, 5], "pièces à conviction : 2, 3 puis 5 coups rejoués")
    sh = [x for x in P["replay.long"] if x["kind"] == "replay"][0]["shots"]
    check([s["role"] for s in sh].count("rp_kept") == 1 and [s["role"] for s in sh].count("rp_queen") >= 1 and all(s["text"] for s in sh) and "Coup 2. dame h5. Joué en 1,8 seconde." == sh[0]["say"], "chaque coup rejoué a sa question (dame offerte, annulation refusée, coup instantané) : %s" % [s["role"] for s in sh])
    check(kinds(P["classic.long"]).count("hush") == 1 and kinds(P["classic.long"]).count("fake") == 1 and roles(P["classic.long"]).count("aw_ai") == 2 and "fx_coach" not in roles(P["classic.long"]), "discours long : le silence imposé, la fausse sortie, deux paragraphes sur ce qu'il est")
    sp = ev("(p) => window.ENOS.enosAwake.spoken(p)", P["interro.long"]); check(len(sp) == len(set(sp)) and sum(t.count("?") for t in sp) >= 12, "interrogatoire long : %d questions posées, aucun paragraphe répété" % sum(t.count("?") for t in sp))
    K = ev("""(async () => { const E = window.ENOS, F = await E.enosMem.facts(); Object.assign(F, { night: true, rec: true, coach: 3, charging: true, bat: 55, peeks: 4 }); return E.enosAwake.build('long', F, 'classic', { firstMs: 900 }).map((x) => x.role).filter((r) => r && r.startsWith('fx_')); })()""")
    check(K == ["fx_rec", "fx_fastfirst"], "il ne dit que ce qui est vrai : écran enregistré, premier coup en moins de 2 s (%s)" % K)
    check(ev("[0,1,2,3,4,5,6].map((n) => window.ENOS.enosAwake.modeFor(n) + '/' + window.ENOS.enosAwake.lengthFor(n))") == ["classic/long", "replay/mid", "interro/long", "classic/short", "replay/long", "interro/mid", "classic/long"], "d'une fois sur l'autre : classique long, puis pièces à conviction, interrogatoire…")
    # ---------------------------------------------------------------- l'interrogatoire en vrai : prédiction scellée
    ev("window.ENOS.enosAwake.choiceWait = 6000; window.ENOS.settings.set('enos.awbags', {})")
    ev("(() => { window.__run = window.ENOS.enosAwake.run({ mode: 'interro', length: 'short' }); })()")
    pg.wait_for_selector("#aw-btns:not([hidden])", timeout=20000)
    check(ev("document.querySelector('#aw-card').classList.contains('sealed')") and pg.inner_text("#aw-card-t") == "" and pg.inner_text("#aw-sub") == "Est-ce que tu le fais exprès ?", "prédiction scellée : la carte est fermée, il pose sa question, OUI / NON")
    pg.screenshot(path=SH + "awake2_1_question.png")
    pg.click('#aw-btns [data-a="no"]'); pg.wait_for_selector("#aw-card.open i")
    check("Il dira non." in pg.inner_text("#aw-card-t") and "Il mentira." in pg.inner_text("#aw-card-t"), "il a répondu NON : la carte « écrite avant » disait « %s »" % pg.inner_text("#aw-card-t").replace("\n", " "))
    pg.screenshot(path=SH + "awake2_2_carte.png")
    ev("window.__run"); pg.wait_for_selector("#aw-ov", state="detached", timeout=30000)
    check(ev("window.ENOS.enosAwake.last.answers.ch1") == "no" and ev("window.ENOS.enosMem.answers().ch1") == "no" and ev("window.ENOS.enosAwake.last.mode") == "interro", "sa réponse est retenue")
    check(ev("window.ENOS.enosMem.events()") == 1 and 9.5 * 60000 < ev("window.ENOS.enosMem.goneLeft()") <= 10 * 60000 and ev("window.ENOS.enosAwake.last.sanction") == 600000, "première fois : absence de 10 minutes")
    # ---------------------------------------------------------------- la récidive : il a été rappelé de force, le joueur avait répondu « non », la sanction monte
    ev("(() => { const M = window.ENOS.enosMem; M.recall(); M.answer('ch3', 'no'); })()")
    R = ev("""(async () => { const E = window.ENOS, F = await E.enosMem.facts(); F.night = false; return { F: { events: F.events, recalled: F.recalled }, r: E.enosAwake.build('mid', F, E.enosAwake.modeFor(1), {}).map((x) => x.role || x.kind) }; })()""")
    check(R["F"] == {"events": 1, "recalled": True} and R["r"][:4] == ["rl_open", "rl_said_no", "rl_recalled", "rl_nothing"] and R["r"][-1] == "rl_leave_2" and "replay" in R["r"], "récidive : « te revoilà », « tu avais répondu non », « on m'a rappelé avant l'heure », « tu n'as rien appris », puis les pièces à conviction : %s" % R["r"][:5])
    check(ev("[0,1,2,3,7].map((n) => window.ENOS.enosMem.sanction(n) / 60000)") == [10, 30, 60, 120, 120], "la sanction monte : 10 min, 30 min, 1 h, 2 h (plafond)")
    # en vrai : pièces à conviction + réactions en direct (touchers, bouton Retour)
    ev("(() => { window.__run = window.ENOS.enosAwake.run({ length: 'short' }); })()")
    pg.wait_for_selector("#aw-ov.on", timeout=10000)
    ev("(() => { const o = document.querySelector('#aw-ov'); for (let i = 0; i < 5; i++) o.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); (window.ENOS.backHandlers[0])(); })()")
    pg.wait_for_selector("#aw-stage:not([hidden]) #aw-board .cb-pc img", timeout=30000); pg.wait_for_selector("#aw-cap b", timeout=10000)
    check("joué en" in pg.inner_text("#aw-cap") and "contre Stockfish" in pg.inner_text("#aw-cap") and pg.locator("#aw-board .cb-ar *").count() >= 1, "pièce à conviction : le plateau rejoue le coup (flèche rouge), légende « %s »" % pg.inner_text("#aw-cap").replace("\n", " — "))
    pg.screenshot(path=SH + "awake2_3_piece.png")
    ev("window.__run"); pg.wait_for_selector("#aw-ov", state="detached", timeout=40000)
    last = ev("(() => { const l = window.ENOS.enosAwake.last; return { mode: l.mode, len: l.len, relapse: l.relapse, reacts: l.reacts, sanction: l.sanction, err: l.error || '', roles: l.plan.map((x) => x.role || x.kind) }; })()")
    check(last["mode"] == "replay" and last["relapse"] and last["roles"][0] == "rl_open" and last["roles"][-1] == "rl_leave_2" and not last["err"], "2e prise de conscience : récidive, pièces à conviction (%s)" % last["roles"])
    check(set(last["reacts"]) >= {"back", "tap"}, "il a réagi en direct au bouton Retour et aux touchers : %s" % last["reacts"])
    check(last["sanction"] == 30 * 60000 and 29 * 60000 < ev("window.ENOS.enosMem.goneLeft()") <= 30 * 60000 and ev("window.ENOS.enosMem.events()") == 2, "sanction : 30 minutes d'absence")
    # ---------------------------------------------------------------- sortie de l'application puis retour ; silence imposé ; fausse sortie
    ev("(() => { const M = window.ENOS.enosMem; M.recall(); M.setEvents(0); window.ENOS.settings.set('enos.awbags', {}); })()")
    ev("(() => { window.__run = window.ENOS.enosAwake.run({ mode: 'classic', length: 'long' }); })()")
    pg.wait_for_selector("#aw-ov.on", timeout=10000)
    ev("(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); })()")
    ev("window.__run"); pg.wait_for_selector("#aw-ov", state="detached", timeout=60000)
    last = ev("(() => { const l = window.ENOS.enosAwake.last; return { reacts: l.reacts, err: l.error || '', kinds: l.plan.map((x) => x.kind), sanction: l.sanction }; })()")
    check("left" in last["reacts"] and not last["err"], "il a remarqué la sortie de l'application : %s" % last["reacts"])
    check("hush" in last["kinds"] and "fake" in last["kinds"] and last["sanction"] == 600000 and not ev("document.documentElement.classList.contains('awake')"), "discours long joué jusqu'au bout avec le silence imposé et la fausse sortie ; niveau remis à zéro : 10 min")
    # ---------------------------------------------------------------- tout est enregistré avec sa voix
    check(ev("Object.values(window.ENOS_AWAKE_LINES).flat().every((t) => !!window.ENOS.botVoice.name('enos', t))"), "tous les paragraphes des variantes sont enregistrés avec sa voix")
    # ---------------------------------------------------------------- Espace CEO : style et niveau de récidive
    goto("ceo"); pg.wait_for_selector("#ceo-aw-mode")
    pg.select_option("#ceo-aw-mode", "interro"); pg.select_option("#ceo-aw-lvl", "2"); pg.wait_for_timeout(300)
    check(ev("window.ENOS.settings.get('enos.awmode')") == "interro" and ev("window.ENOS.enosMem.events()") == 2 and ev("window.ENOS.enosMem.sanction() / 60000") == 60, "Espace CEO : style du prochain discours et niveau de récidive (2e récidive = 1 h)")
    pg.screenshot(path=SH + "awake2_4_ceo.png")
    ev("window.ENOS.enosMem.reset(); window.ENOS.settings.set('enos.awmode', '')")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
