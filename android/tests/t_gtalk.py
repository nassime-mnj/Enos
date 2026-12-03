"""Répliques d'ETO et d'E.N.O.S. dans les jeux (js/games/talk.js, talk_lines.js) : chaque fait signalé par un jeu a ses répliques pour les deux bots, le moteur choisit
qui parle et dans quel rôle (toi / moi / un autre), se tait quand il le faut, n'enchaîne pas les phrases ; tout est enregistré avec la voix du bot ; en vraie partie
(dames contre ETO, bowling contre E.N.O.S.) la bulle apparaît avec la bonne phrase. Et ETO le professeur : plus rien de « zen », sa voix aux échecs."""
import re, glob
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
MOB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mobile")
with sync_playwright() as pw:
    b, ctx = launch(pw); pg = open_app(ctx, errs); pg.set_default_timeout(60000); ev = pg.evaluate
    pg.add_style_tag(content="#toasts{display:none!important}")
    ev("(() => { const E = window.ENOS; E.enosMem && E.enosMem.reset(); window.__aud = []; const A0 = window.Audio; window.Audio = function (src) { window.__aud.push(String(src)); const a = new A0(); a.play = () => Promise.resolve(); a.pause = () => {}; return a; }; })()")
    L = ev("window.ENOS_GAME_LINES")
    # ---------------------------------------------------------------- les textes
    for bot in ("eto", "enos"):
        allL = [t for v in L[bot].values() for t in v]
        check(len(allL) == len(set(allL)) and not any(re.search(r"[{}0-9]", t) for t in allL), "%s : %d répliques, toutes différentes, aucune valeur variable (elles sont enregistrées)" % (bot, len(allL)))
        low = " ".join(allL).lower(); check(not any(w in low for w in ("dieu", "miracle", "enfer", "prière", "diable", "démon", "paradis") + (("respire", "zen", "médit") if bot == "eto" else ())), "%s : ni référence religieuse, ni ton « zen »" % bot)
    check(sorted(L["eto"]) == sorted(L["enos"]), "ETO et E.N.O.S. réagissent aux mêmes faits (%d clés)" % len(L["eto"]))
    # chaque réplique correspond à un fait que le jeu sait signaler (son nom figure dans le code du jeu ; début et fin viennent du salon commun)
    src = {os.path.basename(f)[2:-3]: open(f, encoding="utf-8").read() for f in glob.glob(os.path.join(MOB, "js", "games", "g_*.js"))}
    facts = {}
    for k in L["eto"]:
        g, e = k.split(".")[:2]
        if g != "*": facts.setdefault(g, set()).add(e)
    orphan = sorted(g + "." + e for g, es in facts.items() for e in es if '"%s"' % e not in src.get(g, ""))
    check(not orphan, "aucune réplique pour un fait que le jeu ne signale pas (%s)" % orphan)
    check(all("api.talk(" in src[g] for g in src) and sum(len(v) for v in facts.values()) >= 60 and all(len(facts.get(g, ())) >= 7 for g in ("flick", "golf", "bowling", "dames", "chroma", "poker", "loup", "neocite")), "8 jeux, %d faits situationnels : %s" % (sum(len(v) for v in facts.values()), {g: len(v) for g, v in sorted(facts.items())}))
    # ---------------------------------------------------------------- le moteur
    R = ev("""(() => { const E = window.ENOS, T = E.gtalk, st = document.body, out = {};
      const S = (bots) => ({ players: [{ name: 'Toi', human: true }].concat(bots.map((b) => ({ name: b, bot: b, human: false }))) });
      const go = (k, game, evn, info, bots) => { T.stop(); const ok = T.event(game, evn, info, S(bots), st); const l = T.log[T.log.length - 1]; out[k] = ok ? { bot: l.bot, role: l.role, key: l.key, text: l.text, bubble: (document.querySelector('.gt-say p') || {}).textContent, who: (document.querySelector('.gt-say b') || {}).textContent } : null; };
      go('you', 'bowling', 'gutter_first', { by: 0 }, ['enos']); go('me', 'bowling', 'strike', { by: 1, final: true }, ['eto']); go('mute', 'loup', 'night_death', { by: 1 }, ['eto']);
      go('none', 'bowling', 'gutter_first', { by: 0 }, ['nasko']); go('other', 'neocite', 'bankrupt', { by: 1 }, ['nasko', 'enos']); go('any', 'loup', 'vote_tie', { by: null }, ['eto']);
      go('endme', 'dames', 'end', { by: 1, final: true }, ['eto']); go('endyou', 'dames', 'end', { by: 0, final: true }, ['enos']); go('unknown', 'dames', 'nimportequoi', { by: 0 }, ['eto']);
      T.stop(); const a = T.event('bowling', 'gutter_first', { by: 0 }, S(['enos']), st), b2 = T.event('bowling', 'spare', { by: 0 }, S(['enos']), st), c = T.event('bowling', 'end', { by: 0, final: true }, S(['enos']), st); out.chain = [a, b2, c];
      E.settings.set('games.talk', false); T.stop(); out.off = T.event('bowling', 'gutter_first', { by: 0 }, S(['enos']), st); E.settings.set('games.talk', true);
      const seen = new Set(); T.gap = 0; T.same = 0; for (let i = 0; i < 12; i++) { T.event('bowling', 'gutter_first', { by: 0 }, S(['enos']), st); seen.add(T.log[T.log.length - 1].text); } out.vary = seen.size; T.gap = 5200; T.same = 26000; T.stop(); return out; })()""")
    check(R["you"] and R["you"]["bot"] == "enos" and R["you"]["role"] == "you" and R["you"]["text"] in L["enos"]["bowling.gutter_first.you"] and R["you"]["bubble"] == R["you"]["text"] and R["you"]["who"] == "E.N.O.S.", "tu fais une rigole contre E.N.O.S. : « %s »" % (R["you"] or {}).get("text"))
    check(R["me"] and R["me"]["bot"] == "eto" and R["me"]["role"] == "me" and R["me"]["text"] in L["eto"]["bowling.strike.me"] and R["me"]["who"] == "ETO", "ETO fait un strike et l'explique : « %s »" % (R["me"] or {}).get("text"))
    check(R["mute"] is None and R["none"] is None and R["unknown"] is None, "silence voulu : un bot mort ne commente pas sa mort, les autres bots ne parlent pas, un fait inconnu est ignoré")
    check(R["other"] and R["other"]["role"] == "other" and R["other"]["bot"] == "enos" and R["any"] and R["any"]["role"] == "any", "un autre joueur fait faillite : « %s » ; fait sans auteur : « %s »" % ((R["other"] or {}).get("text"), (R["any"] or {}).get("text")))
    check(R["endme"]["key"] == "*.end.me" and R["endyou"]["key"] == "*.end.you", "fin de partie : « %s » / « %s »" % (R["endme"]["text"], R["endyou"]["text"]))
    check(R["chain"] == [True, False, True] and R["off"] is False, "il ne coupe pas sa propre phrase (2e fait ignoré), sauf pour la fin de partie ; réglage « games.talk » coupé = silence")
    check(R["vary"] == len(L["enos"]["bowling.gutter_first.you"]), "il fait tourner ses répliques (%d variantes entendues)" % R["vary"])
    # qui subit l'action (info.to), fait décisif, réplique de fin qui attend la fin de la phrase en cours
    R2 = ev("""(async () => { const E = window.ENOS, T = E.gtalk, st = document.body, out = {};
      const S = (bots) => ({ players: [{ name: 'Toi', human: true }].concat(bots.map((b) => ({ name: b, bot: b, human: false }))) });
      const key = (game, evn, info, bots) => { T.stop(); return T.event(game, evn, info, S(bots), st) ? T.log[T.log.length - 1].key : null; };
      out.a = key('chroma', 'plus4', { by: 1, to: 0 }, ['enos']); out.b = key('chroma', 'plus4', { by: 0, to: 1 }, ['eto']); out.c = key('chroma', 'plus4', { by: 0, to: 2 }, ['enos', 'nasko']);
      out.d = key('chroma', 'plus4', { by: 2, to: 0 }, ['eto', 'nasko']); out.e = key('chroma', 'plus4', { by: 1, to: 2 }, ['enos', 'nasko']); out.f = key('poker', 'bust', { by: 0, to: 1 }, ['enos']);
      out.g = key('flick', 'goal', { by: 0, decisive: 1 }, ['enos']); out.h = key('flick', 'goal', { by: 0, decisive: 0 }, ['enos']);
      T.stop(); T.event('poker', 'bust', { by: 0, to: 1 }, S(['enos']), st); const n = T.log.length, first = document.querySelector('.gt-say p').textContent;
      out.endNow = T.event('poker', 'end', { by: 1, final: true }, S(['enos']), st); out.kept = T.log.length === n && document.querySelector('.gt-say p').textContent === first;
      const t0 = Date.now(); while (T.log.length === n && Date.now() - t0 < 9000) await new Promise((r) => setTimeout(r, 100));
      out.late = T.log.length > n ? T.log[T.log.length - 1].key : null; out.wait = Date.now() - t0; T.stop(); return out; })()""")
    check(R2["a"] == "chroma.plus4.me.to_you" and R2["b"] == "chroma.plus4.you.to_me" and R2["c"] == "chroma.plus4.you" and R2["d"] == "chroma.plus4.other.to_you" and R2["e"] is None and R2["f"] == "poker.bust.you.to_me",
          "il dit qui subit l'action : « je te donne quatre cartes », « tu me les donnes », « un autre te les donne » ; rien si ça ne te concerne pas (%s)" % R2)
    check(R2["g"] is None and R2["h"] == "flick.goal.you", "le but qui termine le match laisse la place à la réplique de fin")
    check(R2["endNow"] is True and R2["kept"] and R2["late"] == "*.end.me" and R2["wait"] >= 1200, "la réplique de fin attend qu'il ait fini sa phrase (%d ms), elle ne la coupe pas" % R2["wait"])
    # E.N.O.S. parti (prise de conscience) : il ne dit rien non plus dans les jeux
    gone = ev("(() => { const E = window.ENOS, T = E.gtalk; T.stop(); E.enosMem.vanish(); const r = T.event('bowling', 'gutter_first', { by: 0 }, { players: [{ human: true }, { bot: 'enos' }] }, document.body); E.enosMem.recall(); E.enosMem.reset(); T.stop(); return r; })()")
    check(gone is False, "E.N.O.S. absent (prise de conscience) : muet dans les jeux aussi")
    # ---------------------------------------------------------------- tout est enregistré
    rec = ev("(() => { const L = window.ENOS_GAME_LINES, V = window.ENOS.botVoice, o = {}; for (const b of ['eto', 'enos']) o[b] = Object.values(L[b]).flat().filter((t) => !V.name(b, t)); return o; })()")
    check(not rec["enos"], "toutes les répliques d'E.N.O.S. dans les jeux sont enregistrées (manquantes : %s)" % rec["enos"][:3])
    check(not rec["eto"], "toutes les répliques d'ETO dans les jeux sont enregistrées (manquantes : %d)" % len(rec["eto"]))
    # ---------------------------------------------------------------- ETO le professeur aux échecs : plus de « zen », des phrases enregistrées avec sa voix
    E2 = ev("(() => { const e = window.ENOS_BOT_LINES.eto, all = Object.values(e).flat(), V = window.ENOS.botVoice; return { n: all.length, zen: all.filter((t) => /respir|zen|médit|✦|surprise\\b/i.test(t)), q: all.filter((t) => t.includes('?')).length, mute: all.filter((t) => !t.includes('{') && !V.name('eto', t)).length, holes: all.filter((t) => t.includes('{')).length }; })()")
    check(E2["n"] >= 95 and not E2["zen"] and E2["q"] >= 8, "ETO aux échecs : %d répliques de professeur, %d posent une question, plus rien de « zen »" % (E2["n"], E2["q"]))
    check(E2["mute"] == 0, "ses répliques d'échecs sont enregistrées avec sa voix (sauf les %d phrases à trou) ; manquantes : %d" % (E2["holes"], E2["mute"]))
    sysp = ev("window.ENOS.ai.PERSONAS.eto.system('x')"); check("pédagogue" in sysp and "une présence zen" not in sysp and ev("window.ENOS.ai.PERSONAS.eto.voice.speed") == 1, "consigne de chat d'ETO : professeur et pédagogue, débit posé")
    # ---------------------------------------------------------------- en vraie partie : dames contre ETO (prise), bowling contre E.N.O.S. (rigole)
    ev("(() => { const E = window.ENOS; for (const g of ['dames', 'bowling']) { const c = E.settings.get('games.cfg.' + g, {}); c.bots = (g === 'dames' ? ['eto', 'eto'] : ['enos', 'enos']).concat(['eto', 'enos', 'eto', 'enos', 'eto', 'enos', 'eto', 'enos']); c.n = 2; c.kinds = ['h', 'b', 'b', 'b', 'b', 'b', 'b', 'b', 'b', 'b']; E.settings.set('games.cfg.' + g, c); } E.gtalk.log.length = 0; window.__aud = []; })()")
    open_tool(pg, "dames"); pg.wait_for_selector("#tool-dames .gm-mode"); pg.click('#tool-dames .gm-mode[data-m="party"]'); pg.click('#tool-dames .gm-opt [data-v="10"]')
    pg.click("#tool-dames #gm-go"); pg.wait_for_function("ENOS.jeux.cur && ENOS.jeux.cur.inst && ENOS.jeux.cur.inst._st", timeout=60000)
    pg.wait_for_selector(".gt-say.eto.on", timeout=15000)
    check(pg.inner_text(".gt-say.eto p") in L["eto"]["*.start"] and len(ev("window.__aud")) >= 1, "dames contre ETO : il ouvre la partie à voix haute (« %s »)" % pg.inner_text(".gt-say.eto p"))
    pg.screenshot(path=SH + "gtalk_1_eto.png")
    ev("ENOS.gtalk.stop()")
    ev("(() => { const b = new Array(100).fill(0); b[63] = 1; b[98] = 1; b[96] = 1; b[54] = -1; b[1] = -1; b[3] = -1; b[5] = -1; b[7] = -1; ENOS.jeux.cur.inst._load(b, 1); })()"); pg.wait_for_timeout(300)
    ev("ENOS.jeux.cur.inst._tap(6, 3)"); pg.wait_for_timeout(300); ev("ENOS.jeux.cur.inst._tap(4, 5)")
    pg.wait_for_function("ENOS.gtalk.log.some((l) => l.game === 'dames' && l.ev === 'capture')", timeout=30000)
    l = ev("ENOS.gtalk.log.find((l) => l.game === 'dames' && l.ev === 'capture')")
    check(l["bot"] == "eto" and l["role"] == "you" and l["text"] in L["eto"]["dames.capture.you"], "tu prends un pion : le professeur commente (« %s »)" % l["text"])
    ev("ENOS.jeux.close()"); pg.wait_for_function("!document.querySelector('#gm-stage')")
    check(pg.locator(".gt-say").count() == 0, "en quittant le jeu, la bulle disparaît")
    ev("ENOS.gtalk.log.length = 0")
    open_tool(pg, "bowling"); pg.wait_for_selector("#tool-bowling .gm-mode"); pg.click('#tool-bowling .gm-mode[data-m="party"]')
    pg.click('#tool-bowling .gm-opt[data-k="frames"] [data-v="3"]'); pg.click('#tool-bowling .gm-count:not(.gm-opt) [data-n="2"]'); pg.click("#tool-bowling #gm-go")
    pg.wait_for_function("ENOS.jeux.cur && ENOS.jeux.cur.inst && ENOS.jeux.cur.inst._st && ENOS.jeux.cur.inst._st().phase === 'aim'", timeout=120000); pg.wait_for_timeout(2600)
    ev("ENOS.gtalk.stop()"); ev("ENOS.jeux.cur.inst._throw(0.4, 0.06, 7, 1)")
    pg.wait_for_function("ENOS.gtalk.log.some((l) => l.ev === 'gutter_first')", timeout=200000); pg.wait_for_selector(".gt-say.enos.on", timeout=5000)
    l = ev("ENOS.gtalk.log.find((l) => l.ev === 'gutter_first')")
    check(l["bot"] == "enos" and l["role"] == "you" and pg.inner_text(".gt-say.enos p") == l["text"], "bowling contre E.N.O.S., ta boule finit dans la rigole : « %s »" % l["text"])
    pg.wait_for_timeout(400); pg.screenshot(path=SH + "gtalk_2_enos.png")
    ev("ENOS.jeux.close()")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
