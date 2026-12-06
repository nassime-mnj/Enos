"""Combat de bots à l'oral : deux voix ne se chevauchent JAMAIS (signalé par le propriétaire en 1.160 : E.N.O.S. contre G.R.I.N., la rencontre
et un « temps mort » de rivalité étaient dits en même temps). File unique de js/meet_voice.js, scène occupée pendant la rencontre (g.rivalBusy),
temps morts pas avant le 12e demi-coup, attente mutuelle des voix (bot_chat.js, persona_talk.js, meet_voice.js)."""
from mobile_common import *

A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    ev = pg.evaluate
    # chaque voix (hors musique en boucle) « dure » 900 ms ; on note les débuts / fins et le nombre de voix simultanées
    ev("""() => { window.__v = { on: 0, max: 0, log: [] }; const P = HTMLMediaElement.prototype, play = P.play, pause = P.pause;
        const fin = (a) => { if (a.__on) { a.__on = false; window.__v.on--; window.__v.log.push(['fin', performance.now()]); } };
        P.play = function () { if (this.loop) return play.call(this); if (!this.__on) { this.__on = true; const V = window.__v; V.on++; V.max = Math.max(V.max, V.on); V.log.push(['début', performance.now(), (this.src || '').slice(0, 40)]); }
          Object.defineProperty(this, 'paused', { configurable: true, get: () => !this.__on }); Object.defineProperty(this, 'ended', { configurable: true, get: () => false });
          clearTimeout(this.__t); this.__t = setTimeout(() => { fin(this); this.dispatchEvent(new Event('ended')); }, 900); return Promise.resolve(); };
        P.pause = function () { if (this.__on) { clearTimeout(this.__t); fin(this); this.dispatchEvent(new Event('pause')); } return pause.call(this); }; }""")
    ev("ENOS.settings.set('persona.voice', true); ENOS.settings.set('chess.botvoice', true)")
    # ---- file unique : deux répliques demandées en même temps sont dites l'une APRÈS l'autre
    L = ev("ENOS.botRivals.RIVALS['grin|enos'].idle[0]")
    ev("([a, b]) => Promise.all([ENOS.meetVoice.say(a[0], a[1]), ENOS.meetVoice.say(b[0], b[1])])", L)
    check(ev("window.__v.max") == 1, "deux répliques demandées ensemble : dites l'une après l'autre (voix simultanées au plus : %d)" % ev("window.__v.max"))
    check(ev("!!(ENOS.meetVoice.busy && ENOS.meetVoice.busy())") is False, "file vide à la fin")
    # ---- vrai combat E.N.O.S. contre G.R.I.N. (le cas signalé) : rencontre puis partie, temps morts forcés dès que possible
    ev("window.__v = { on: 0, max: 0, log: [] }")
    ev(A + ".launch('combat', {color: 'w', cw: 'enos', cb: 'grin', arena: 'none'})")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_timeout(300)
    check(ev(A + ".g.rivalBusy") is True, "pendant la rencontre, la scène est occupée")
    check(ev("ENOS.botRivals.play(%s.g, 'grin', 'enos', 'idle', {})" % A) is False, "pendant la rencontre, aucun échange de rivalité ne démarre")
    ev("(() => { const r = Math.random; window.__rnd = r; Math.random = () => 0.01; })()")    # le temps mort tombe à chaque occasion
    st = ev("(() => { const g = %s.g, st = g.persona.b; return { ply: st.ply, idle: g.rivalIdle || 0 }; })()" % A)
    pg.wait_for_function("!%s.g.rivalBusy" % A, timeout=30000)
    check(ev("%s.g.rivalIdle || 0" % A) == 0, "aucun temps mort pendant la rencontre ni dans les premiers coups")
    pg.wait_for_timeout(45000)
    ev("Math.random = window.__rnd")
    r = ev("({ max: window.__v.max, n: window.__v.log.filter((x) => x[0] === 'début').length, idle: %s.g.rivalIdle || 0, ply: %s.g.moves.length })" % (A, A))
    check(r["n"] >= 3, "%d répliques dites en %d demi-coups (%d temps morts)" % (r["n"], r["ply"], r["idle"]))
    check(r["max"] == 1, "jamais deux voix en même temps (au plus %d)" % r["max"])
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
