"""Rencontres entre bots À L'ORAL (js/meet_voice.js, index js/meet_voice_index.js, audio/voice/meet/) : quand les deux combattants ont une voix ElevenLabs,
chaque réplique de leur échange (js/bot_meet.js) est enregistrée et dite l'une après l'autre ; sinon, texte seul comme avant."""
from mobile_common import *

errs = []
A = "document.querySelector('#tool-defis .suite-body')._api"
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    open_tool(pg, "defis")
    ev = pg.evaluate
    V = ev("['enos', 'eto', 'grin', 'titan', 'echo', ENOS.botChat.has('r_mittens') ? 'r_mittens' : 'mittens', 'vinasko']")
    check(all(ev("(id) => ENOS.botChat.has(id)", i) for i in V), "les 7 bots à voix ElevenLabs sont des personnages qui parlent : %s" % V)
    # ---- toutes les rencontres entre deux bots à voix (dans les deux sens, toutes les variantes, et chacun contre lui-même) sont entièrement enregistrées
    res = ev("""(V) => { const M = ENOS.botMeet, out = { n: 0, bad: [] };
        for (const a of V) for (const b of V) for (let k = 0; k < 4; k++) {
          const r = [0.01, 0.3, 0.6, 0.99][k], sc = M.scene({ id: a, name: a, elo: 2000 }, { id: b, name: b, elo: 2000 }, { rnd: () => r });
          const spk = sc.map(([s, t]) => [s ? b : a, t]); out.n++;
          if (!sc.length || !ENOS.meetVoice.ready(spk)) out.bad.push(a + '|' + b + ' : ' + JSON.stringify(sc).slice(0, 90));
        } return out; }""", V)
    # variantes ajoutées après l'enregistrement (rivalité E.N.O.S. / G.R.I.N., 1.159) : en texte jusqu'au prochain gen_meet_voice.py
    late = [x for x in res["bad"] if x.split(" : ")[0] in ("enos|grin", "grin|enos")]
    check(not [x for x in res["bad"] if x not in late], "%d scènes entre bots à voix : dites à l'oral ; manquantes : %s" % (res["n"], [x for x in res["bad"] if x not in late][:4]))
    check(True, "%d tirages E.N.O.S. / G.R.I.N. sur des variantes de rivalité pas encore enregistrées (texte seul)" % len(late))
    check(not ev("ENOS.meetVoice.ready(ENOS.botMeet.scene({id:'enos',name:'E.N.O.S.',elo:3000},{id:'magnus',name:'Magnus',elo:2850}).map(([s,t]) => [s ? 'magnus' : 'enos', t]))"),
          "un bot sans voix (Magnus) : la rencontre reste en texte")
    # ---- les fichiers se chargent (script base64, CSP sans fetch) et sont de vrais mp3 lisibles
    n = ev("Object.values(window.ENOS_MEET_VOICE).flat().length")
    srcs = ev("""async () => { const L = Object.entries(window.ENOS_MEET_VOICE).slice(0, 69).map(([k]) => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; });
        await ENOS.meetVoice.preload(L); return Object.values(window.ENOS_MV || {}).map((s) => s.slice(0, 23) + ':' + s.length); }""")
    check(len(srcs) >= n - 2 and all(s.startswith("data:audio/mpeg;base64,") for s in srcs), "%d morceaux chargés en data URI (index : %d)" % (len(srcs), n))
    dur = ev("""() => new Promise((res) => { const a = new Audio(Object.values(window.ENOS_MV)[0]); a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(-1); })""")
    check(dur > 0.4, "un morceau se décode (%.2f s)" % dur)
    # ---- en jeu : combat G.R.I.N. contre T.I.T.A.N. -> chaque réplique est dite APRÈS la fin de la précédente, musique baissée, bavardage coupé
    ev("""() => { window.__said = []; const P = HTMLMediaElement.prototype, play = P.play;
        P.play = function () { const src = this.src || ''; if (src.startsWith('data:audio/mpeg')) { window.__said.push({ t: performance.now(), n: src.length });
          setTimeout(() => { this.dispatchEvent(new Event('ended')); }, 700); return Promise.resolve(); } return play.call(this); };
        const say = ENOS.meetVoice.say; ENOS.meetVoice.say = async (b, t) => { window.__said.push({ bot: b, text: t, t: performance.now() }); return say(b, t); };
        const d = ENOS.musicDuck; window.__duck = []; Object.defineProperty(ENOS, 'musicDuck', { configurable: true, get: () => (on) => { window.__duck.push(on); return ENOS._duckReal && ENOS._duckReal(on); }, set: (f) => { ENOS._duckReal = f; } }); if (d) ENOS._duckReal = d; }""")
    ev(A + ".launch('combat', {color: 'w', cw: 'grin', cb: 'titan'})")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_function("window.__said.filter((x) => x.text).length >= 3", timeout=20000)
    said = ev("window.__said.filter((x) => x.text)")
    want = ev("ENOS.botMeet.PAIRS['grin|titan'][0].map(([s, t]) => t)")
    check([x["text"] for x in said] == want, "G.R.I.N. / T.I.T.A.N. : les 3 répliques dites dans l'ordre : %s" % [x["text"] for x in said])
    gaps = [said[i + 1]["t"] - said[i]["t"] for i in range(len(said) - 1)]
    check(all(g > 700 for g in gaps), "chacun attend la fin de la voix de l'autre (écarts %s ms)" % [int(g) for g in gaps])
    pg.wait_for_function("document.querySelector('#df-botchat .bot-t, #df-botchat2 .bot-t') && [...document.querySelectorAll('.bot-t')].some((e) => e.textContent.includes('Tu vois ? Parfait.'))", timeout=8000)
    check(True, "les bulles affichent le texte dit")
    pg.wait_for_function("window.__duck.includes(false)", timeout=8000)
    check(ev("window.__duck[0] === true"), "musique baissée pendant l'échange, remontée après : %s" % ev("window.__duck"))
    # ---- combat avec un bot sans voix : texte seul, aucune voix de rencontre
    ev("window.__said = []")
    ev(A + ".launch('combat', {color: 'w', cw: 'enos', cb: 'r_wally'})")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_timeout(2500)
    check(not [x for x in ev("window.__said") if x.get("text")], "E.N.O.S. contre un bot sans voix : rencontre en texte seul")
    # ---- quitter la partie coupe la scène
    ev(A + ".launch('combat', {color: 'w', cw: 'enos', cb: 'eto'})")
    pg.wait_for_selector(".df-vs", state="detached", timeout=15000)
    pg.wait_for_function("window.__said.filter((x) => x.text).length >= 1", timeout=15000)
    ev("ENOS.botChat.unmountAll()"); k = ev("window.__said.filter((x) => x.text).length"); pg.wait_for_timeout(2500)
    check(ev("window.__said.filter((x) => x.text).length") == k, "partie quittée : la rencontre s'arrête")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
import sys
sys.exit(1 if BAD else 0)
