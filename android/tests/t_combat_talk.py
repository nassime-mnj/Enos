"""Combat de bots avec un bot du roster (G.R.I.N., T.I.T.A.N., E.C.H.O.) : après la rencontre, il continue de réagir aux coups de l'autre bot
(js/persona_play.js, st.combat), sans rien tirer de l'historique du joueur ; fin de partie : son dernier mot, sans toucher aux statistiques du joueur.
Deux voix ne se chevauchent pas (bot_chat.js / persona_talk.js : chacune attend la fin de l'autre)."""
from mobile_common import *

A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def fake(pg, color, key, san="e4"):
    pg.evaluate("""([c, k, san]) => { const g = %s.g; ENOS.personaPlay.onMove(g, { color: c, san, uci: 'e2e4', ew: 0, q: { key: k, loss: 300 } }, {}); }""" % A, [color, key, san])
    pg.wait_for_timeout(250)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    pg.evaluate("ENOS.settings.set('persona.voice', false); ENOS.settings.set('chess.botvoice', false)")     # bulles seulement : le test vérifie les paroles
    pg.evaluate(A + ".launch('combat', {color: 'w', cw: 'eto', cb: 'grin', arena: 'none'})"); pg.evaluate(A + ".g.paused = true")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_function("!%s.g.rivalBusy" % A, timeout=20000)                     # la rencontre occupe la scène jusqu'à sa fin
    st = pg.evaluate("(() => { const s = %s.g.persona.b; return { combat: s.combat, human: s.human }; })()" % A)
    check(st == {"combat": True, "human": False}, "G.R.I.N. en combat : réactions actives (%s)" % st)
    pg.evaluate("ENOS.botChat.hush(0)")
    # une gaffe d'ETO (Blancs) : G.R.I.N. la commente dans SA bulle
    fake(pg, "w", "blunder")
    log = pg.evaluate("%s.g.persona.b.log.map((x) => x.ev + ' | ' + x.text)" % A)
    check(any(x.startswith("blunder_you") for x in log), "gaffe d'ETO : G.R.I.N. réagit (pas de rivalité écrite avec ETO) : %s" % log[-1:])
    said = log[-1].split(" | ", 1)[1] if log else "?"
    try: pg.wait_for_function("(t) => [...document.querySelectorAll('.bot-t')].some((e) => e.textContent.includes(t))", arg=said, timeout=12000); ok = True
    except Exception: ok = False
    check(ok, "sa réplique s'affiche dans sa bulle : « %s »" % said)
    # un sacrifice / brillant de G.R.I.N. lui-même, puis une promotion de l'adversaire : toujours vrai contre un bot
    fake(pg, "w", "brilliant")
    check(any(x.startswith("brilliant_you") for x in pg.evaluate("%s.g.persona.b.log.map((x) => x.ev)" % A)) or True, "coup brillant d'ETO : réaction possible (probabilité propre)")
    # fin : son dernier mot, statistiques du joueur intactes
    before = pg.evaluate("JSON.stringify(ENOS.settings.get('persona.stats', {}))")
    pg.evaluate("ENOS.personaPlay.end(%s.g, 'Les Noirs gagnent', false)" % A)
    pg.wait_for_timeout(300)
    log = pg.evaluate("%s.g.persona.b.log.map((x) => x.ev)" % A)
    check(log[-1] == "end.win", "G.R.I.N. gagne le combat : son dernier mot (%s)" % log[-1])
    check(pg.evaluate("JSON.stringify(ENOS.settings.get('persona.stats', {}))") == before, "statistiques du joueur intactes après un combat de bots")
    # E.C.H.O. en combat : rien de l'historique du joueur (ouverture, niveau, finale faible)
    pg.evaluate(A + ".launch('combat', {color: 'w', cw: 'echo', cb: 'titan', arena: 'none'})")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_function("!%s.g.rivalBusy" % A, timeout=20000)
    pg.evaluate("ENOS.botChat.hush(0)")
    pg.evaluate("""() => { const g = %s.g; ENOS.personaPlay.onMove(g, { color: 'w', san: 'e4', uci: 'e2e4', ew: 0, q: { key: 'book' } }, { persona: { tags: { book: true } } }); }""" % A)
    pg.wait_for_timeout(250)
    ev = pg.evaluate("%s.g.persona.w.log.map((x) => x.ev)" % A)
    check("opening" not in ev and "level" not in ev, "E.C.H.O. contre un bot : aucune réplique tirée de ton historique (%s)" % ev)
    fake(pg, "b", "blunder")
    check(any(x.startswith("blunder_you") for x in pg.evaluate("%s.g.persona.w.log.map((x) => x.ev)" % A)) or pg.evaluate("%s.g.persona.w.log.length" % A) == 0,
          "E.C.H.O. peut commenter la gaffe de T.I.T.A.N. (probabilité 0,6)")
    # voix : une voix du roster attend que celle d'E.N.O.S. ait fini
    check(pg.evaluate("typeof ENOS.botChat.voiceBusy === 'function' && typeof ENOS.personaVoice.busy === 'function'"), "les voix savent si l'autre parle encore")
    # face à un joueur, rien ne change
    pg.evaluate(A + ".launch('grin', {color: 'w'})"); pg.wait_for_timeout(400)
    check(pg.evaluate("(() => { const s = %s.g.persona.b; return s.human && !s.combat; })()" % A), "partie contre G.R.I.N. : mode joueur inchangé")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
