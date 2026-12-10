"""Roster principal (prototypes G.R.I.N., T.I.T.A.N., E.C.H.O. : js/persona_*.js) dans les Défis : laboratoire (invisible par défaut), fiches, vraies parties
(coups légaux, dialogues déclenchés par événement, portraits animés propres à chaque personnage), E.C.H.O. (profil tiré des parties enregistrées, réinitialisation),
combinaison de G.R.I.N., statistiques de confrontation, mode silencieux. Les anciens bots A.X.E.L., M.I.R.A., K.A.R.M.A. ont disparu."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp") + "/"
API = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def start(pg, bid, color="w"):
    pg.evaluate(API + ".launch('%s', {color: '%s'})" % (bid, color))
    pg.wait_for_selector("#df-board .cb-sq"); pg.wait_for_timeout(400)
    pg.wait_for_selector(".df-vs", state="detached", timeout=10000)


def my_turn(pg, col="w"):
    pg.wait_for_function("(() => { const g = %s.g; return g.over || (g.ch.turn() === '%s' && !g.busy); })()" % (API, col), timeout=90000)


def play(pg, want, n):
    u = pg.evaluate("([w]) => { const ms = %s.g.ch.moves({verbose: true}); const m = ms.find((x) => x.from + x.to === w) || ms[0]; return m.from + m.to; }" % API, [want])
    pg.click('#df-board [data-sq="%s"]' % u[:2]); pg.click('#df-board [data-sq="%s"]' % u[2:4])
    for _ in range(240):
        if pg.evaluate("%s.g.moves.length >= %d || !!%s.g.over" % (API, n, API)): return True
        if pg.locator(".sheet button >> text=CONTINUER").count(): pg.click(".sheet button >> text=CONTINUER")
        pg.wait_for_timeout(250)
    return False


def legal_history(pg):
    return pg.evaluate("(() => { const g = %s.g, c = new Chess(); return g.moves.every((m) => !!c.move({from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4]})); })()" % API)


def bubble(pg):
    return pg.evaluate("(document.querySelector('#df-botchat .bot-t') || {}).textContent || ''")


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    # ---- historique synthétique pour E.C.H.O. : 5 parties avec les Blancs (1.d4 quatre fois, 1.e4 une fois), finales coûteuses
    ev("""(() => { const mk = (first, me, t) => { const c = new Chess(), sans = first === 'd4' ? ['d4','d5','c4','e6','Nc3','Nf6','Bg5','Be7','e3','O-O','Nf3','h6','Bh4','b6','cxd5','exd5','Bd3','Bb7','O-O','c5','Rc1','Nbd7']
        : ['e4','e5','Nf3','Nc6','Bc4','Bc5','c3','Nf6','d3','d6','O-O','O-O','Re1','a6','Bb3','Ba7','h3','h6','Nbd2','Re8','Nf1','Be6'];
      const mv = sans.map((s, i) => { const m = c.move(s); return [m.from + m.to + (m.promotion || ''), m.san, i < 6 ? 'book' : 'good', i < 6 ? 0 : 20, 0, '']; });
      return { t, me, mv, id: 'eto', result: 'Partie nulle', title: 'test', pgn: '' }; };
      ENOS.settings.set('defi.hist', [mk('d4', 'w', 1), mk('d4', 'w', 2), mk('e4', 'w', 3), mk('d4', 'w', 4), mk('d4', 'w', 5)]);
      ENOS.settings.set('persona.stats', {}); ENOS.settings.set('persona.bags', {}); })()""")
    open_tool(pg, "defis")
    # ---- G.R.I.N., T.I.T.A.N., E.C.H.O. publics (section « Roster », 1.154) ; laboratoire coupé : V.O.I.D. / T.I.K. cachés
    ids = ev("[...document.querySelectorAll('#df-home .df-mode')].map((x) => x.dataset.m)")
    ros = ev("""(() => { const s = [...document.querySelectorAll('#df-home .hub-sec')].find((x) => x.querySelector('h4 span').textContent === 'Roster'); return s ? [...s.querySelectorAll('.df-mode')].map((x) => x.dataset.m) : []; })()""")
    check(ros == ["glorius", "grin", "titan", "echo"], "section Roster publique : GLORIUS, G.R.I.N., T.I.T.A.N., E.C.H.O. (%s)" % ros)
    check(not any(i in ids for i in ["void", "tik", "axel", "mira", "karma"]), "laboratoire coupé : V.O.I.D. et T.I.K. cachés")
    check(len(ids) == 155, "155 tuiles publiques : %d" % len(ids))
    ev("ENOS.settings.set('bots.lab', true); ENOS.defisHome()")
    lab = ev("""(() => { const s = [...document.querySelectorAll('#df-home .hub-sec')].find((x) => /Laboratoire/.test(x.textContent)); return s ? [...s.querySelectorAll('.df-mode')].map((x) => x.dataset.m) : []; })()""")
    check(lab == ["void", "tik"], "laboratoire allumé : V.O.I.D., T.I.K. (%s)" % lab)
    check(ev("document.querySelectorAll('#df-home .df-mode').length") == 157, "157 tuiles avec le laboratoire")
    check(ev("!document.querySelector('.df-mode[data-m=axel],.df-mode[data-m=mira],.df-mode[data-m=karma]')"), "A.X.E.L., M.I.R.A., K.A.R.M.A. supprimés")
    pg.evaluate("document.querySelector('#df-home .hub-sec:last-of-type') && document.querySelector('.df-mode[data-m=grin]').scrollIntoView()")
    pg.screenshot(path=SH + "persona_0_labo.png")
    # ---- fiche de G.R.I.N.
    pg.click('.df-mode[data-m="grin"]'); pg.wait_for_selector(".pv-sheet")
    txt = pg.inner_text(".pv-sheet")
    check("G.R.I.N." in txt and "vérifié" in txt and "tes victoires" in txt and pg.locator(".pv-sheet .pv-grin img").count() == 1, "fiche : portrait, style, statistiques de confrontation")
    check(pg.locator("#pv-talk").count() == 1 and pg.locator("#pv-voice").count() == 1 and pg.locator("#pv-vol").count() == 1, "fiche : dialogues, voix, volume")
    pg.screenshot(path=SH + "persona_1_fiche_grin.png")
    pg.click(".sheet button >> text=ANNULER"); pg.wait_for_timeout(300)
    # ---- fiche d'E.C.H.O. : ce qu'il sait (compté), puis effacement
    pg.click('.df-mode[data-m="echo"]'); pg.wait_for_selector(".pv-prof")
    prof = pg.inner_text(".pv-prof")
    check("Parties lues" in prof and "5" in prof and "D4" in prof.upper() and "4/5" in prof, "E.C.H.O. : 5 parties lues, 1er coup favori d4 (4/5) : %s" % prof.replace("\n", " ")[:140])
    pg.screenshot(path=SH + "persona_2_fiche_echo.png")
    pg.click(".sheet button >> text=ANNULER"); pg.wait_for_timeout(300)

    # ---- partie contre G.R.I.N. (toi Blancs)
    start(pg, "grin", "w")
    pl = ev("[%s.g.pl.b.name, %s.g.pl.b.elo, %s.g.pl.b.kind]" % (API, API, API))
    check(pl == ["G.R.I.N.", 3000, "persona"], "adversaire : %s" % pl)
    check(pg.locator("#df-botchat .pv-grin img").count() == 1 and pg.locator("#df-botchat .pv-grin .pv-led").count() == 1, "portrait animé de G.R.I.N. (œil LED) dans la bannière")
    pg.wait_for_timeout(1800)
    first = bubble(pg)
    check(first in ev("Object.values(ENOS.personaBots.LINES.grin['start.first'])"), "accueil de première rencontre : « %s »" % first)
    for i, u in enumerate(["e2e4", "g1f3", "f1c4", "d2d3"]):
        my_turn(pg)
        if ev(API + ".g.over"): break
        check(play(pg, u, 2 * i + 2), "G.R.I.N. répond au coup %d" % (i + 1))
    check(legal_history(pg), "tous les coups de la partie sont légaux")
    dec = ev("%s.g.moves.filter((m) => m.color === 'b').length" % API)
    check(dec >= 3, "%d coups de G.R.I.N. joués par le moteur de personnalité" % dec)
    pg.screenshot(path=SH + "persona_3_partie_grin.png")
    # réaction forcée : ta gaffe -> il rit, puis s'immobilise d'un coup
    my_turn(pg)
    ev("(() => { const st = %s.g.persona.b; for (let i = 0; i < 10; i++) ENOS.personaTalk.tick(st); const R = Math.random; Math.random = () => 0; ENOS.personaTalk.emit(st, 'blunder_you'); ENOS.personaTalk.flush(st); Math.random = R; })()" % API)
    pg.wait_for_timeout(150)
    m1 = ev("document.querySelector('#df-botchat .pv-grin').dataset.mood")
    pg.wait_for_timeout(1300)
    m2 = ev("document.querySelector('#df-botchat .pv-grin').dataset.mood")
    an = ev("getComputedStyle(document.querySelector('#df-botchat .pv-grin img')).animationName")
    check(m1 == "laugh" and m2 == "still" and an == "none", "G.R.I.N. : rire puis immobilité totale (%s → %s, animation %s)" % (m1, m2, an))
    pg.wait_for_timeout(1200)
    t = bubble(pg)
    check(t in ev("Object.values(ENOS.personaBots.LINES.grin.blunder_you)"), "réplique de gaffe : « %s »" % t)
    pg.screenshot(path=SH + "persona_4_grin_immobile.png")
    # la musique reste sous sa voix : 0,22 au repos, et elle s'efface pendant qu'il parle
    pg.wait_for_function("ENOS._fish && /grin\\/ost/.test(ENOS._fish.src) && Math.abs(ENOS._fish.volume - ENOS._fish.base * (ENOS._fish.duck ? 0.3 : 1)) < 0.01", timeout=8000)
    b0 = ev("ENOS._fish.base")
    ev("ENOS.musicDuck(true)"); pg.wait_for_timeout(600); d1 = ev("ENOS._fish.volume")
    ev("ENOS.musicDuck(false)"); pg.wait_for_timeout(600); d2 = ev("ENOS._fish.volume")
    check(b0 <= 0.25 and d1 < 0.08 and abs(d2 - b0) < 0.01, "musique de G.R.I.N. sous sa voix (%.2f), effacée quand il parle (%.2f), puis revenue (%.2f)" % (b0, d1, d2))
    # contrarié / furieux : il sort de son personnage, l'œil rouge flambe (HDR) — sa voix de colère est plus grave (fx_rage, à l'enregistrement)
    ev("(() => { const st = %s.g.persona.b; const R = Math.random; Math.random = () => 0; ENOS.personaTalk.emit(st, 'blunder_me'); ENOS.personaTalk.flush(st); Math.random = R; })()" % API)
    pg.wait_for_timeout(200)
    rg = ev("(() => { const el = document.querySelector('#df-botchat .pv-grin'), led = el.querySelector('.pv-led'); return [el.dataset.mood, getComputedStyle(led).filter, getComputedStyle(el, '::after').backgroundImage, getComputedStyle(el.querySelector('img')).filter]; })()")
    check(rg[0] == "rage" and "brightness(2.6)" in rg[1] and "radial-gradient" in rg[2] and "brightness(0.62)" in rg[3], "G.R.I.N. furieux : œil rouge saturé + halo, visage assombri (%s)" % rg[0])
    mus = ev("[E => E._fish ? E._fish.src : '', E => E._fish ? E._fish.volume : -1].map((f) => f(ENOS))")
    check("audio/grin/ost.mp3" in mus[0] and mus[1] == 0, "musique de cirque de G.R.I.N. : coupée net pendant sa colère (%s, volume %s)" % (mus[0][-18:], mus[1]))
    pg.screenshot(path=SH + "persona_4b_grin_colere.png")
    # SCÈNE DE LA GAFFE : E.N.O.S. vient voir, G.R.I.N. se tord de rire, E.N.O.S. roaste le joueur
    ev("""(() => { window.__sc = {}; const st = %s.g.persona.b, PT = ENOS.personaTalk;
        window.__sc.p = ENOS.enosPeek.run({ board: document.querySelector('#df-board'), sq: 'e4', kind: 'hang', piece: 'n', detail: 'test',
          duo: { el: document.querySelector('#df-botchat .pv-grin'), laugh: () => { window.__sc.laughing = 1; return PT.hysteria(st); }, done: () => PT.calm(st) } }).then(() => { window.__sc.done = 1; }); })()""" % API)
    pg.wait_for_timeout(5200)
    hy = ev("document.querySelector('#df-botchat .pv-grin').dataset.mood")
    gl = bubble(pg)
    pg.screenshot(path=SH + "persona_4c_scene_fou_rire.png")
    check(ev("window.__sc.laughing") == 1 and hy == "hysteria", "scène : G.R.I.N. part dans un fou rire (portrait « %s »)" % hy)
    check(gl in ev("Object.values(ENOS.personaBots.LINES.grin.hysteria)"), "scène : réplique de fou rire « %s »" % gl)
    check(ev("ENOS.personaVoice.has('grin.hysteria.1', ENOS.personaBots.LINES.grin.hysteria[1])"), "fou rire enregistré (voix de G.R.I.N.)")
    for _ in range(40):
        if ev("window.__sc.done"): break
        pg.wait_for_timeout(500)
    said = ev("(ENOS.settings.get('review.bags', {})._last || {}).roast_grin")
    check(ev("window.__sc.done") == 1 and said is not None, "scène : E.N.O.S. roaste le joueur sur ce rire (roast_grin n° %s) puis repart" % said)
    pg.wait_for_timeout(3000)
    check(ev("document.querySelector('#df-botchat .pv-grin').dataset.mood") == "", "scène finie : le rire retombe")
    # mode silencieux
    ev("ENOS.settings.set('persona.talk', false)")
    n0 = ev("document.querySelectorAll('#df-botchat .bot-msgs .bot-m.b').length")
    ev("(() => { const st = %s.g.persona.b; ENOS.personaTalk.emit(st, 'brilliant_you'); ENOS.personaTalk.flush(st); })()" % API)
    pg.wait_for_timeout(1500)
    check(ev("document.querySelectorAll('#df-botchat .bot-msgs .bot-m.b').length") == n0, "mode silencieux : aucune réplique")
    ev("ENOS.settings.set('persona.talk', true)")
    # abandon : statistiques de confrontation + dernier mot
    ev("%s.g.token++" % API)
    pg.evaluate("(() => { const g = %s.g; })()" % API)
    btn = pg.locator("#df-btns >> text=ABANDONNER")
    if btn.count():
        btn.first.click(); pg.wait_for_timeout(300)
        if pg.locator(".sheet button >> text=ABANDONNER").count(): pg.locator(".sheet button >> text=ABANDONNER").last.click()
    pg.wait_for_function("!!%s.g.over" % API, timeout=10000)
    st = ev("ENOS.settings.get('persona.stats', {}).grin")
    check(st and st["n"] == 1 and st["l"] == 1 and st["last"] == "l", "statistiques : 1 partie, 1 défaite du joueur (%s)" % st)
    pg.wait_for_timeout(1600)
    check(ev("(() => { const l = %s.g.persona.b.log; return l.length && l[l.length - 1].ev.startsWith('end.'); })()" % API), "dernier mot de fin de partie")
    if pg.locator(".gr-close, .sheet button >> text=FERMER").count():
        try: pg.locator(".gr-close, .sheet button >> text=FERMER").first.click(timeout=2000)
        except Exception: pass

    # ---- combinaison de G.R.I.N. rejouée pas à pas
    ok = ev("""(() => { const ov = ENOS.personaPlay.replayCombo({ bot: 'grin', fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 7', moves: [['d3h7','Bxh7+'],['g8h7','Kxh7'],['f3g5','Ng5+'],['h7g8','Kg8'],['d1h5','Qh5']] }); return !!ov && ov.querySelectorAll('.pce').length > 20; })()""")
    pg.click(".pv-combo [data-k='1']"); pg.click(".pv-combo [data-k='1']")
    check(ok and "Fxh7+" in pg.inner_text(".pv-cmv"), "combinaison : plateau et coups (Fxh7+ Rxh7 Cg5+…)")
    pg.screenshot(path=SH + "persona_5_combinaison.png")
    pg.click(".pv-combo [data-k='x']")

    # ---- T.I.T.A.N. : partie, portrait (visière), restriction annoncée avec des nombres comptés
    start(pg, "titan", "w")
    check(pg.locator("#df-botchat .pv-titan .pv-led.wide").count() == 1, "portrait animé de T.I.T.A.N. (visière)")
    for i, u in enumerate(["e2e4", "g1f3", "f1c4"]):
        my_turn(pg)
        if ev(API + ".g.over"): break
        check(play(pg, u, 2 * i + 2), "T.I.T.A.N. répond au coup %d" % (i + 1))
    check(ev("%s.g.moves[1].uci" % API) in ("c7c6", "e7e6"), "T.I.T.A.N. contre 1.e4 : son répertoire (c6 / e6) : %s" % ev("%s.g.moves[1].uci" % API))
    my_turn(pg)
    ev("(() => { const st = %s.g.persona.b; for (let i = 0; i < 10; i++) ENOS.personaTalk.tick(st); st.lastT = 0; const R = Math.random; Math.random = () => 0; ENOS.personaTalk.emit(st, 'squeeze', {a: 31, b: 19}); ENOS.personaTalk.flush(st); Math.random = R; })()" % API)
    pg.wait_for_timeout(1500)
    t = bubble(pg)
    check("19" in t, "T.I.T.A.N. compte tes coups : « %s »" % t)
    check(ev("document.querySelector('#df-botchat .pv-titan').dataset.mood") in ("lock", ""), "visière : réaction « verrou »")
    pg.screenshot(path=SH + "persona_6_titan.png")

    # ---- E.C.H.O. : toi Noirs ; il joue TON ouverture (1.d4), annonce un fait compté, son niveau suit le tien
    start(pg, "echo", "b")
    pg.wait_for_function("%s.g.moves.length >= 1" % API, timeout=60000)
    check(ev("%s.g.moves[0].uci" % API) == "d2d4", "E.C.H.O. joue ton premier coup favori : %s" % ev("%s.g.moves[0].uci" % API))
    pg.wait_for_timeout(1800)
    log = ev("%s.g.persona.w.log.map((x) => x.id + ' : ' + x.text)" % API)
    check(any("start." in x for x in log), "accueil d'E.C.H.O. fondé sur tes parties : %s" % log[:2])
    pr = ev("ENOS.personaPlay.echoProfile()")
    fav = pr.get("fav") or {}
    want = "%d %%" % round(100 * fav.get("n", 0) / max(1, fav.get("of", 1)))
    check(any(want in x or ("%d parties" % pr["games"]) in x for x in log), "chiffre vérifié, recompté sur l'historique (%s ; %d parties) : %s" % (want, pr["games"], log[:2]))
    check(pg.locator("#df-botchat .pv-echo .pv-eye").count() == 2, "portrait animé d'E.C.H.O. (yeux cyan et rouge)")
    pg.screenshot(path=SH + "persona_7_echo.png")
    # réinitialisation : il repart de zéro
    nh = len(ev("ENOS.settings.get('defi.hist', [])"))
    ev("ENOS.personaPlay.echoReset()")
    check(ev("ENOS.personaPlay.echoProfile().games") == 0 and len(ev("ENOS.settings.get('defi.hist', [])")) == nh >= 5, "mémoire d'E.C.H.O. effacée (les parties enregistrées, elles, sont conservées)")
    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
