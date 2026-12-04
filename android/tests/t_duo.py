"""Bot « Vinymo & Nasko » (js/duo.js, js/duo_lines.js) : morceaux tous enregistrés, explications tactiques VRAIES sur des positions connues,
tirage sans répétition, voix assemblées (Web Audio), vraie partie dans les Défis avec discussions (gaffe réfutée, « mais tema », accord), rôles qui s'inversent."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp") + "/"
API = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    # ---- répertoire : chaque morceau de chaque voix est enregistré
    miss = ev("""(() => { const X = ENOS_DUO_LINES.expand(), V = ENOS_DUO_VOICE, out = [];
      for (const v of ['leo', 'nasko']) { for (const [k, a] of Object.entries(X[v])) { if (k === 'mv') { Object.values(a).forEach((t) => { if (!V[v][t]) out.push(v + ' mv ' + t); }); } else a.forEach((t) => { if (!V[v][t]) out.push(v + ' ' + k + ' ' + t); }); } }
      Object.entries(ENOS_DUO_LINES.SCENES).forEach(([k, S]) => S.forEach((sc) => sc.forEach((row) => row.slice(1).forEach((t) => { if (t !== '{mv}' && !V[row[0]][t]) out.push(row[0] + ' scène ' + k + ' ' + t); }))));
      return out; })()""")
    check(not miss, "tous les morceaux sont enregistrés (deux voix, coups, scènes) : %s" % miss[:4])
    n = ev("Object.keys(ENOS_DUO_VOICE.leo).length + Object.keys(ENOS_DUO_VOICE.nasko).length")
    check(n >= 1500, "%d morceaux de voix indexés" % n)
    # ---- explications vraies : échec à la découverte, pièce en l'air, fourchette, mat
    ex = lambda fen, pv, me, mate=None: ev("([f, p, m, mt]) => ENOS.duo.explain(f, {pv: p, cp: -400, mate: mt}, m)", [fen, pv, me, mate])
    r = ex("4r1k1/8/8/8/4n3/8/3N4/4K3 w - - 0 1", ["d2c4", "e4d6", "e1f2", "d6c4"], "w")
    check(r and r[0].get("slot") == "t_disc.n" and r[1].get("slot") == "c_lose.n", "cavalier c4 ?? : « il bouge son cavalier, échec à la découverte, et tu perds ton cavalier » : %s" % r)
    r = ex("4k3/8/7p/8/8/8/8/2B1K3 w - - 0 1", ["c1g5", "h6g5"], "w")
    check(r == [{"slot": "t_hang.b"}], "fou g5 ?? : « ton fou est en l'air, il le prend gratos » : %s" % r)
    r = ex("4k3/8/8/8/3n4/8/7P/R3K3 w - - 0 1", ["h2h3", "d4c2", "e1d2", "c2a1"], "w")
    check(r and r[0].get("slot") == "t_fork.n" and r[1].get("slot") == "c_lose.r", "fourchette de cavalier roi + tour : %s" % r)
    r = ex("6k1/5ppp/8/8/8/8/5PPP/3r2K1 w - - 0 1", ["g1f1"], "w", -1)
    check(r == [{"slot": "t_mate1"}], "mat en un derrière : %s" % r)
    r = ex("4k3/8/8/8/8/8/8/R3K3 w - - 0 1", ["a1a2", "e8d7"], "w")
    check(r is None, "rien de perdu : pas d'explication inventée")
    rs = ev("ENOS.duo.reason('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', {uci: 'e1g1', pv: ['e1g1']}, 'w', 20)")
    check(rs == "rs_castle", "raison du roque : %s" % rs)
    rs = ev("ENOS.duo.reason('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', {uci: 'g1f3', pv: ['g1f3']}, 'w', 0)")
    check(rs == "rs_dev", "raison de cavalier f3 en ouverture : %s" % rs)
    check(ev("ENOS.duo.sanKey('Nxe5+')") == "ne5" and ev("ENOS.duo.sanKey('O-O-O')") == "OOO" and ev("ENOS.duo.sanKey('exd8=Q#')") == "pd8", "coups de l'adversaire lus (Nxe5+, O-O-O, exd8=Q#)")
    t = ev("ENOS.duo.text([{t: 'Bah non, regarde.'}, {t: 'Si tu joues'}, {t: 'cavalier c4', mv: true}, {t: 'il bouge son fou, échec à la découverte,'}, {t: 'et tu perds ton cavalier.'}])")
    check(t == "Bah non, regarde. Si tu joues cavalier c4, il bouge son fou, échec à la découverte, et tu perds ton cavalier.", "phrase assemblée : " + t)
    t = ev("ENOS.duo.text([{t: '[laughs] T\\'es malade !'}])")
    check(t == "T'es malade !", "indication de jeu retirée de l'écran : " + t)
    # ---- aucune répétition : un sac se vide entièrement avant de reservir
    d = ev("(() => { const a = []; for (let i = 0; i < 7; i++) a.push(ENOS.duo._draw('test.sac', 7)); return a; })()")
    check(sorted(d) == list(range(7)), "7 tirages = 7 morceaux différents : %s" % d)
    # ---- voix : les morceaux se décodent et s'enchaînent
    ok = ev("ENOS.duo._play([{v: 'leo', t: ENOS_DUO_LINES.expand().leo.r_no[0]}, {v: 'leo', t: 'cavalier c4', mv: true}])")
    check(ok is True, "voix assemblée jouée (Web Audio)")
    # ---- vraie partie : toi (Blancs) contre Vinymo & Nasko ; discussions forcées pour le test
    open_tool(pg, "defis")
    check(pg.locator('.df-mode[data-m="vinasko"]').count() == 1, "Vinymo & Nasko dans les Défis")
    ev("ENOS.duo.cfg.p = 1; ENOS.duo.cfg.roll = 0.1")
    ev(API + ".launch('vinasko', {color: 'w'})")
    pg.wait_for_selector("#df-board .cb-sq"); pg.wait_for_timeout(500); pg.wait_for_selector(".df-vs", state="detached", timeout=10000)
    names = ev("(() => { const g = %s.g; return [g.pl.w.name, g.pl.b.name, g.pl.b.elo]; })()" % API)
    check(names == ["Toi", "Vinymo & Nasko", 3320], "adversaire : %s" % names)
    props, plays = [], ["e2e4", "g1f3", "f1c4", "d2d3", "b1c3", "e1g1", "c1g5", "h2h3"]
    rolls = [0.1, 0.1, 0.6, 0.1, 0.9, 0.1, 0.6, 0.1]
    for i, want in enumerate(plays):
        pg.wait_for_function("(() => { const g = %s.g; return g.over || (g.ch.turn() === 'w' && !g.busy); })()" % API, timeout=120000)
        if ev(API + ".g.over"): break
        ev("ENOS.duo.cfg.roll = %s" % rolls[i])
        u = ev("([w]) => { const g = %s.g, ms = g.ch.moves({verbose: true}); const m = ms.find((x) => x.from + x.to === w) || ms[0]; return m.from + m.to; }" % API, [want])
        pg.click('#df-board [data-sq="%s"]' % u[:2]); pg.click('#df-board [data-sq="%s"]' % u[2:4])
        if pg.locator(".sheet button >> text=Dame").count(): pg.click(".sheet button >> text=Dame")
        n0 = i * 2 + 2
        for _ in range(240):                                                          # coup perdant du test : la fenêtre « Gaffe catastrophique » attend une réponse -> CONTINUER
            if ev("%s.g.moves.length >= %d || !!%s.g.over" % (API, n0, API)): break
            if pg.locator(".sheet button >> text=CONTINUER").count(): pg.click(".sheet button >> text=CONTINUER")
            pg.wait_for_timeout(500)
        check(ev("%s.g.moves.length >= %d || !!%s.g.over" % (API, n0, API)), "Vinymo & Nasko répondent au coup %d" % (i + 1))
        st = ev("(() => { const I = %s.g.talk.b; return I && I.duo ? {prop: I.duo.prop, left: I.duo.left} : null; })()" % API)
        if st: props.append(st["prop"])
        if i == 0:
            pg.wait_for_timeout(300); pg.screenshot(path=SH + "duo_1_partie.png")
    msgs = ev("[...document.querySelectorAll('#df-botchat .bot-msgs .bot-m.b')].map((m) => [m.dataset.who || '', m.textContent])")
    who = set(m[0] for m in msgs)
    check(len(msgs) >= 8, "%d répliques dans l'historique" % len(msgs))
    check({"Vinymo", "Nasko"} <= who, "les deux parlent : %s" % who)
    refut = [m[1] for m in msgs if any(k in m[1] for k in ("Si tu joues", "Tu mets", "Si tu fais", "Tu joues", "Si on joue", "Imagine, tu joues", "Tu poses"))]
    check(len(refut) >= 1, "au moins une gaffe réfutée avec sa suite : %s" % refut[:2])
    check(len(set(props)) == 2, "les rôles se sont inversés (qui propose : %s)" % props)
    texts = [m[1] for m in msgs]
    check(len(texts) == len(set(texts)), "aucune réplique répétée dans la partie")
    pg.screenshot(path=SH + "duo_2_partie.png")
    pg.evaluate("(() => { const l = document.querySelector('#df-botchat .bot-log'); if (l) l.hidden = false; })()"); pg.wait_for_timeout(200)
    pg.screenshot(path=SH + "duo_3_historique.png")
    for m in msgs[:14]: print("   ", m[0], ":", m[1])
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
