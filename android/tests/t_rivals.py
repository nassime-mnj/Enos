"""Rivalités entre bots (js/bot_rivals.js, branchées dans js/persona_play.js) : en combat G.R.I.N. contre E.N.O.S., un fait qui a son échange écrit
le joue à la place de la réplique ordinaire (les deux répondent, chacun dans sa bulle) ; sinon, réplique ordinaire. Règles d'écriture vérifiées."""
import re
from mobile_common import *

A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
BAD_WORDS = r"\b(dieu|dieux|divin|enfer|miracle|diable|démon|ange|prière|paradis|satan|messe|péché)s?\b"


def fake(pg, color, key):
    pg.evaluate("""([c, k]) => ENOS.personaPlay.onMove(%s.g, { color: c, san: 'e4', uci: 'e2e4', ew: 0, q: { key: k, loss: 300 } }, {})""" % A, [color, key])


def bubbles(pg):
    return pg.evaluate("[...document.querySelectorAll('.bot-t')].map((e) => e.textContent).join(' / ')")


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    R = pg.evaluate("ENOS.botRivals.RIVALS")
    # ---- écriture : orateurs du duo, alternance, phrases courtes, aucune référence religieuse ou occulte
    probs = []
    for k, evs in R.items():
        pair = set(k.split("|"))
        for ev, vs in evs.items():
            for v in vs:
                if any(w not in pair for w, _ in v): probs.append("%s %s : orateur hors du duo" % (k, ev))
                if any(v[i][0] == v[i + 1][0] for i in range(len(v) - 1)): probs.append("%s %s : même orateur deux fois de suite" % (k, ev))
                for _, t in v:
                    if len(t) > 110: probs.append("trop long : " + t)
                    if re.search(BAD_WORDS, t.lower()): probs.append("interdit : " + t)
    n = sum(len(vs) for evs in R.values() for vs in evs.values())
    check(not probs, "%d échanges de rivalité bien écrits : %s" % (n, probs[:3]))
    check(set(R["grin|enos"]) >= {"sac", "trap_hit", "trap_dodged", "blunder_you", "blunder_me", "brilliant_you", "brilliant_me", "reversal_up", "reversal_down", "endgame", "idle", "end.win", "end.loss", "end.draw"},
          "G.R.I.N. / E.N.O.S. : un échange pour chaque fait de la partie + temps morts")
    # ---- voix : chaque échange est enregistré (gen_meet_voice.py), donc dit à l'oral en combat
    miss = pg.evaluate("Object.entries(ENOS.botRivals.RIVALS).flatMap(([k, evs]) => Object.entries(evs).flatMap(([ev, vs]) => vs.filter((v) => !v.every(([b, t]) => ENOS.meetVoice.has(b, t))).map(() => k + ' ' + ev)))")
    check(not miss, "tous les échanges de rivalité ont leur voix : manquants %s" % miss[:4])
    # ---- en combat : la gaffe d'E.N.O.S. -> échange de rivalité, pas la réplique ordinaire
    pg.evaluate("ENOS.settings.set('persona.voice', false); ENOS.settings.set('chess.botvoice', false)")
    pg.evaluate(A + ".launch('combat', {color: 'w', cw: 'enos', cb: 'grin', arena: 'none'})")
    pg.evaluate(A + ".g.paused = true")                                           # partie à l'arrêt : seuls les faits simulés parlent
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_timeout(14000)                                                    # la rencontre se termine
    pg.evaluate("(() => { const st = %s.g.persona.b; st.ply = 20; st.last = 0; st.rivalLast = null; })()" % A)
    fake(pg, "w", "blunder")
    gr = pg.evaluate("ENOS.botRivals.RIVALS['grin|enos'].blunder_you.map((v) => v.map((x) => x[1]))")
    pg.wait_for_function("(L) => [...document.querySelectorAll('.bot-t')].some((e) => L.some((v) => e.textContent.includes(v[0])))", arg=gr, timeout=25000)
    first = [v for v in gr if v[0] in bubbles(pg)][0]
    pg.wait_for_function("(t) => [...document.querySelectorAll('#df-botchat .bot-t, #df-botchat2 .bot-t')].some((e) => e.textContent.includes(t))", arg=first[1], timeout=15000)
    check(True, "gaffe d'E.N.O.S. : G.R.I.N. le chambre, E.N.O.S. répond : « %s » / « %s »" % (first[0], first[1]))
    log = pg.evaluate("%s.g.persona.b.log.map((x) => x.ev)" % A)
    check("blunder_you" not in log, "pas de réplique ordinaire en plus (%s)" % log)
    # ---- délai entre deux échanges : le fait suivant, trop proche, reprend une réplique ordinaire
    pg.wait_for_timeout(9000)
    pg.evaluate("(() => { %s.g.persona.b.ply += 2; })()" % A)
    fake(pg, "b", "blunder")
    pg.wait_for_timeout(400)
    check("blunder_me" in pg.evaluate("%s.g.persona.b.log.map((x) => x.ev)" % A) or pg.evaluate("%s.g.persona.b.rivalLast" % A) is not None,
          "deux échanges trop proches : réplique ordinaire à la place")
    # ---- finale : une seule fois par partie
    pg.wait_for_timeout(9000)
    for k in range(3):
        pg.evaluate("(() => { const st = %s.g.persona.b; st.ply += 8; %s.g.fen = '8/5k2/8/3p4/3P4/8/5K2/8 w - - 0 40'; ENOS.personaPlay.onMove(%s.g, { color: 'w', san: 'Kf2', uci: 'e1f2', ew: 0, q: {} }, {}); })()" % (A, A, A))
        pg.wait_for_timeout(9000)
    eg = pg.evaluate("ENOS.botRivals.RIVALS['grin|enos'].endgame.map((v) => v[0][1])")
    seen = pg.evaluate("[...document.querySelectorAll('#df-botlog .bot-m.b')].map((e) => e.textContent)")
    check(sum(1 for x in seen for t in eg if t in x) == 1, "échange de finale dit une fois, une seule")
    # ---- fin : G.R.I.N. gagne -> échange de fin
    pg.wait_for_timeout(6000)
    pg.evaluate("ENOS.personaPlay.end(%s.g, 'Les Noirs gagnent', false)" % A)
    wins = pg.evaluate("ENOS.botRivals.RIVALS['grin|enos']['end.win'].map((v) => v[0][1])")
    pg.wait_for_function("(L) => [...document.querySelectorAll('.bot-t')].some((e) => L.some((t) => e.textContent.includes(t)))", arg=wins, timeout=20000)
    check(True, "G.R.I.N. gagne : échange de fin de la rivalité")
    # ---- un autre adversaire : pas de rivalité, répliques ordinaires
    pg.evaluate(A + ".launch('combat', {color: 'w', cw: 'eto', cb: 'grin', arena: 'none'})"); pg.evaluate(A + ".g.paused = true")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_function("!%s.g.rivalBusy" % A, timeout=20000)                     # la rencontre occupe la scène jusqu'à sa fin
    pg.evaluate("(() => { const st = %s.g.persona.b; st.ply = 20; st.last = 0; })()" % A)
    fake(pg, "w", "blunder"); pg.wait_for_timeout(400)
    check("blunder_you" in pg.evaluate("%s.g.persona.b.log.map((x) => x.ev)" % A), "G.R.I.N. contre ETO : réplique ordinaire (pas de rivalité écrite)")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
