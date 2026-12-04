"""GAMBLING (js/m_gamble.js) : ouverture du mode, mise par l'interface (la pièce est remplacée), « Rien », refus du roi / pièce clouée / mise en échec,
pas de pion sur la 1re / 8e rangée, roque perdu après la mise d'une tour, prise en passant effacée, fin de partie après une mise, le Croupier répond et mise,
musique LUXURY qui démarre et s'arrête, aucune erreur JS. Captures (deviceScaleFactor 1) dans SHOTS (par défaut le dossier gamble du scratchpad)."""
import os
from mobile_common import *

S = (os.environ.get("SHOTS") or "/tmp/claude-0/-home-user-Enos/30c76a9a-45de-515d-a61d-f48c0131e373/scratchpad/gamble").rstrip("/") + "/"
os.makedirs(S, exist_ok=True)
PAGE = URL + os.environ.get("GAMBLE_PAGE", "")
A = "document.querySelector('#tool-gamble .suite-body')._api"
errs, bad = [], []


def g(expr):
    return pg.evaluate("(() => { const a = %s, g = a.g; return %s; })()" % (A, expr))


def wait_turn(c="w", ms=60000):
    pg.wait_for_function("(() => { const g = %s.g; return g && !g.busy && !%s.wheel() && (g.over || g.ch.turn() === '%s'); })()" % (A, A, c), timeout=ms)


def launch_fen(fen, color="w"):
    pg.evaluate("(f) => { %s.launch({color: '%s', elo: 400, fen: f}); %s.g.o.botBets = false; }" % (A, color, A), fen)
    pg.wait_for_selector("#gb-board .cb-sq")
    pg.wait_for_timeout(350)


def bet_ui(sq, force):
    pg.evaluate("(f) => { ENOS.gambleRules._force = f; }", force)
    pg.click("#gb-bet")
    pg.click('#gb-board [data-sq="%s"]' % sq)


with sync_playwright() as pw:
    b, ctx = launch(pw, device_scale_factor=1)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.on("response", lambda r: r.status >= 400 and bad.append(r.url))
    pg.goto(PAGE); pg.wait_for_selector("#tabbar")
    open_tool(pg, "gamble")
    pg.wait_for_selector("#gb-home .gb-orow")
    check(pg.locator("#gb-home .gb-orow").count() == 6 and pg.locator("#gb-elos button").count() == 10, "accueil : 6 lots affichés avec leurs chances, 10 niveaux d'Elo")
    pg.screenshot(path=S + "01_accueil.png")
    # ---- partie : Croupier 400 Elo, Blancs, lancée au doigt (le geste autorise la musique)
    pg.click('#gb-elos [data-e="400"]'); pg.click('#gb-col [data-c="w"]')
    pg.evaluate("ENOS.settings.set('gamble.music', true)")
    pg.click("#gb-go"); pg.wait_for_selector("#gb-board .cb-sq")
    pg.evaluate("%s.g.o.botBets = false" % A)
    check(pg.evaluate("document.documentElement.classList.contains('gbgame')"), "téléphone : scène plein écran (html.gbgame)")
    pg.wait_for_function("ENOS._gambleMusic && !ENOS._gambleMusic.paused && ENOS._gambleMusic.currentTime > 0.3", timeout=15000)
    check("audio/gamble/luxury.mp3" in pg.evaluate("ENOS._gambleMusic.src"), "musique LUXURY en lecture (%s)" % pg.evaluate("ENOS._gambleMusic.src.split('/').slice(-2).join('/')"))
    check(pg.evaluate("ENOS._gambleMusic.loop"), "musique en boucle")
    # rien ne déborde à 412 px
    ov = pg.evaluate("""(() => { const out = []; document.querySelectorAll('#gb-game *').forEach((n) => { const r = n.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 0.5 || r.left < -0.5) && !n.closest('.gb-moves')) out.push(n.className || n.tagName); }); return out.slice(0, 5); })()""")
    check(not ov, "rien ne déborde en largeur (412 px) : %s" % ov)
    hb = pg.evaluate("(() => { const r = document.querySelector('.gb-acts').getBoundingClientRect(); return r.bottom; })()")
    check(hb <= 860, "toute la partie tient dans l'écran (actions jusqu'à %d px)" % hb)
    sc = pg.evaluate("(() => { const s = document.querySelector('#tool-gamble').closest('.scroll'); return s ? [s.scrollHeight, s.clientHeight] : [0, 0]; })()")
    check(sc[0] <= sc[1] + 1, "pas de défilement pendant la partie (%d / %d px)" % tuple(sc))
    pg.screenshot(path=S + "02_partie.png")
    # mode mise : pièces misables en or, le roi non
    pg.click("#gb-bet")
    check(pg.locator("#gb-board .sq.gb-ok").count() == 15 and pg.locator('#gb-board .sq[data-sq="e1"].gb-no').count() == 1, "mode mise : 15 pièces misables, le roi exclu")
    pg.screenshot(path=S + "03_mode_mise.png")
    pg.click('#gb-board [data-sq="e1"]'); pg.wait_for_timeout(400)
    check(pg.locator(".gb-wheel-ov").count() == 0 and g("g.betMode") and "roi" in pg.inner_text("#toasts"), "refus du roi : « %s »" % pg.inner_text("#toasts").strip().split("\n")[-1])
    # ---- mise par l'interface : cavalier g1 -> Dame (1re rangée : roue sans « Pion »)
    pg.evaluate("ENOS.gambleRules._force = 'q'")
    pg.click('#gb-board [data-sq="g1"]')
    pg.wait_for_selector(".gb-wheel-ov")
    pg.wait_for_timeout(1400)
    check(pg.locator(".gb-wheel-ov .gbw-seg").count() == 15 and pg.locator('.gb-wheel-ov .gbw-seg[data-r="p"]').count() == 0, "1re rangée : la roue affichée n'a pas de case Pion (15 cases)")
    pg.screenshot(path=S + "04_roue_rotation.png")
    pg.wait_for_selector(".gb-wheel-ov.landed", timeout=12000); pg.wait_for_timeout(900)
    check(pg.locator(".gb-wheel-ov.jackpot").count() == 1, "effet jackpot pour la Dame")
    pg.screenshot(path=S + "05_roue_jackpot.png")
    pg.wait_for_selector(".gb-wheel-ov", state="detached", timeout=10000)
    check(g("g.ch.get('g1') && g.ch.get('g1').type + g.ch.get('g1').color") == "qw", "la Dame remplace le cavalier sur g1")
    check(g("g.hist[0].label") == "🎰 Cg1 → Dame" and g("g.cas.w") == 6, "historique : « %s », casino +%s" % (g("g.hist[0].label"), g("g.cas.w")))
    wait_turn("w")
    check(g("g.hist.length") >= 2 and g("g.hist[1].t") == "mv" and g("g.hist[1].c") == "b", "le Croupier répond par un coup : %s" % g("g.hist[1] && g.hist[1].san"))
    pg.screenshot(path=S + "06_apres_mise.png")
    # ---- « Rien » (animation complète pour la capture), pion a2
    bet_ui("a2", "")
    pg.wait_for_selector(".gb-wheel-ov")
    check(pg.locator(".gb-wheel-ov .gbw-seg").count() == 20, "pion en 2e rangée : roue complète (20 cases)")
    pg.wait_for_selector(".gb-wheel-ov.landed.lose", timeout=12000); pg.wait_for_timeout(700)
    pg.screenshot(path=S + "07_roue_rien.png")
    pg.wait_for_selector(".gb-wheel-ov", state="detached", timeout=10000)
    check(not g("g.ch.get('a2')") and g("g.hist[2].label") == "🎰 a2 → rien" and g("g.cas.w") == 5 and g("g.loss.w") == 1, "« Rien » : le pion a2 disparaît (casino ▲6 ▼1 = +5)")
    wait_turn("w")
    pg.evaluate("ENOS.settings.set('anim', false)")                                   # la suite va vite (roue courte)
    # ---- « Pion » impossible sur la 1re rangée, même forcé
    bet_ui("b1", "p")
    pg.wait_for_selector(".gb-wheel-ov.landed", timeout=8000); pg.wait_for_selector(".gb-wheel-ov", state="detached", timeout=8000)
    t = g("g.ch.get('b1') ? g.ch.get('b1').type : ''")
    check(t != "p", "b1 ne devient jamais un pion (tirage : %s)" % (t or "rien"))
    wait_turn("w")
    check(pg.evaluate("(() => { const R = ENOS.gambleRules; return !R.segments('c8').includes('p') && !R.segments('h1').includes('p') && R.segments('e4').includes('p') && R.segments('e4').length === 20; })()"), "règle : pas de case Pion pour une pièce sur la 1re ou la 8e rangée")
    # ---- le Croupier mise (forcé), avec la même roue
    pg.evaluate("%s.g.forceBotBet = true" % A)
    pg.click('#gb-board [data-sq="h2"]'); pg.click('#gb-board [data-sq="h3"]')
    pg.wait_for_selector(".gb-wheel-ov", timeout=15000)
    check("CROUPIER" in pg.inner_text(".gb-wheel-ov .gb-whead"), "le Croupier mise avec la roue animée")
    wait_turn("w")
    hb_ = g("g.hist.filter(h => h.t === 'bet' && h.c === 'b').map(h => h.label)")
    check(len(hb_) == 1, "mise du Croupier dans l'historique : %s" % hb_)
    check("🎰" in pg.inner_text("#gb-moves"), "les mises apparaissent dans la liste des coups : %s" % pg.inner_text("#gb-moves")[:90])
    # ---- pièce clouée
    launch_fen("4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1")
    pg.click("#gb-bet"); pg.click('#gb-board [data-sq="e2"]'); pg.wait_for_timeout(300)
    check(pg.locator(".gb-wheel-ov").count() == 0 and "clouée" in pg.inner_text("#toasts"), "refus de la pièce clouée")
    pg.click("#gb-bet")
    # ---- en échec : pas de mise
    launch_fen("4k3/8/8/8/8/8/3P4/r3K2R w K - 0 1")
    pg.click("#gb-bet"); pg.wait_for_timeout(250)
    check(not g("g.betMode") and "échec" in pg.inner_text("#toasts"), "en échec : le bouton Miser refuse")
    check("échec" in pg.evaluate("ENOS.gambleRules.check('4k3/8/8/8/8/8/3P4/r3K2R w K - 0 1', 'd2')"), "règle : pas de mise en échec")
    # ---- roque perdu après la mise d'une tour (même si la roue redonne une tour)
    launch_fen("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1")
    bet_ui("h1", "r")
    pg.wait_for_selector(".gb-wheel-ov.landed", timeout=8000); pg.wait_for_selector(".gb-wheel-ov", state="detached", timeout=8000)
    wait_turn("w")
    fen = g("g.fen")
    check("K" not in fen.split(" ")[2] and "Q" in fen.split(" ")[2] and g("g.ch.get('h1').type") == "r", "tour h1 misée (→ Tour) : roque côté roi perdu, reste « %s »" % fen.split(" ")[2])
    check(not g("g.ch.moves({square: 'e1', verbose: true}).some(m => m.to === 'g1')"), "le petit roque n'est plus proposé")
    check(pg.evaluate("ENOS.gambleRules.apply('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', 'a2', 'n')") == "rnbqkbnr/ppp1pppp/8/3pP3/8/8/NPPP1PPP/RNBQKBNR b KQkq - 0 3", "règle : prise en passant effacée, trait à l'adversaire")
    check(pg.evaluate("ENOS.gambleRules.apply('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 9', 'a8', '')") == "4k2r/8/8/8/8/8/8/R3K2R w KQk - 0 10", "règle : tour noire a8 misée → grand roque noir perdu, numéro de coup +1")
    # ---- fin de partie après une mise : mat (jackpot) et matériel insuffisant (rien)
    launch_fen("N6k/8/6K1/8/8/8/8/b7 w - - 0 1")
    bet_ui("a8", "q")
    pg.wait_for_function("%s.g.over" % A, timeout=10000)
    check("mat" in g("g.over") and "tu gagnes" in g("g.over"), "mise gagnante → mat détecté : « %s »" % g("g.over"))
    pg.wait_for_selector("#sheet .gb-endt", timeout=5000)
    check("+6" in pg.inner_text("#sheet .gb-endt"), "bilan de fin : gains / pertes au casino affichés")
    pg.screenshot(path=S + "08_fin_bilan.png")
    pg.click("#sheet .opt >> text=VOIR LE PLATEAU")
    launch_fen("N6k/8/6K1/8/8/8/8/b7 w - - 0 1")
    bet_ui("a8", "")
    pg.wait_for_function("%s.g.over" % A, timeout=10000)
    check("insuffisant" in g("g.over"), "mise perdue → matériel insuffisant : « %s »" % g("g.over"))
    pg.wait_for_selector("#sheet .opt", timeout=5000); pg.click("#sheet .opt >> text=VOIR LE PLATEAU")
    # ---- partie normale : le Croupier répond à un coup
    launch_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
    pg.click('#gb-board [data-sq="e2"]'); pg.click('#gb-board [data-sq="e4"]')
    wait_turn("w")
    check(g("g.hist.length") == 2 and g("g.hist[1].c") == "b", "le Croupier répond à 1.e4 : %s" % g("g.hist[1].san"))
    # ---- statistiques + sortie : la musique s'arrête
    check(pg.evaluate("ENOS.settings.get('gamble.stats', {}).games") >= 2, "bilan du casino enregistré")
    pg.click("#gb-mute")
    pg.wait_for_function("ENOS._gambleMusic.paused", timeout=5000)
    check(True, "bouton muet : musique coupée")
    pg.click("#gb-mute")
    pg.wait_for_function("!ENOS._gambleMusic.paused", timeout=5000)
    pg.click("#gb-back")
    pg.wait_for_function("ENOS._gambleMusic.paused", timeout=5000)
    check(not pg.evaluate("document.documentElement.classList.contains('gbgame')"), "sortie de la table : musique arrêtée, scène normale")
    pg.screenshot(path=S + "09_retour_accueil.png")
    mine = [u for u in bad if "gamble" in u]
    check(not mine, "aucun fichier du mode introuvable : %s" % mine)
    check(not errs, "aucune erreur JavaScript : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
