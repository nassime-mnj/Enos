"""Pack League of Legends (1.176, PRIVÉ : js/lol.js, css/lol.css, skin « lol ») : absent de la version grand public (skin, pack, musique) ;
dans une offre privée : 1.177 = le pack SUIT LE SKIN (thème + sons, interrupteurs « pack.theme » / « pack.sound ») en plus de la musique choisie
(musique de la Faille « srift » au choix, plus de thème « lol ») ; en combat de bots, « nous » = le bot du bas ;
« recherche d'une partie » puis « partie trouvée » à l'entrée, first blood à la première prise, maîtrise sur un brillant, ping « ? »,
VICTOIRE au mat, DÉFAITE ; aucune erreur JavaScript. La logique des annonces est testée par tests/node/lol.test.js."""
import os
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp/claude-0") + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
SOUNDS = ["first_blood", "double", "triple", "quadra", "penta", "legendary", "e_double", "e_triple", "e_quadra", "e_penta", "ally_slain",
          "brillant", "defaite", "missing", "file", "partie_trouvee"]


def state(pg):
    return pg.evaluate("""() => ({ lol: document.documentElement.classList.contains('loltheme'), skin: ENOS.skins.cur().id,
        q: !!document.querySelector('.lol-q'), found: !!document.querySelector('.lol-q.found'), played: ENOS.lol.played(),
        pce: (document.querySelector('#df-board img.pce') || {}).src || '' })""")


def tap(pg, sq):
    pg.click('#df-board [data-sq="%s"]' % sq, force=True)
    pg.wait_for_timeout(120)


def res(mv):
    return "{moves: [%s].map((u) => ({uci: u, color: 'w', q: {key: 'good', loss: 0}})), t: Date.now(), chat: []}" % ",".join("'%s'" % m for m in mv)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    pg.wait_for_timeout(500)

    # ---- fichiers
    dur = ev("""async (names) => { const out = {}; for (const n of names) { const a = new Audio('audio/lol/' + n + '.mp3');
        await new Promise((r) => { a.onloadedmetadata = r; a.onerror = r; setTimeout(r, 4000); }); out[n] = Math.round(a.duration * 10) / 10; } return out; }""", SOUNDS)
    check(all(0.8 < d < 6 for d in dur.values()) and len(dur) == 16, "16 sons décodés : %s" % dur)
    for f in ["img/lol/etoile.webp", "img/lol/cristal.webp", "img/skins/lol/plateau.webp", "img/skins/lol/wk.webp", "img/skins/lol/bp.webp"]:
        r = pg.request.get(URL + f)
        check(r.ok and len(r.body()) > 3000, "fichier %s" % f)

    # ---- version grand public : rien du pack
    ev("ENOS.plans.simulate('eto_free')")
    check(not ev("ENOS.lol.allowed()") and "lol" not in ev("ENOS.skins.list().map(s => s.id)"), "public : pack et skin absents")
    open_tool(pg, "defis")
    ev(A + ".setup('coach')")
    pg.wait_for_selector("#su-th", timeout=5000)
    check(not {"lol", "srift"} & set(pg.eval_on_selector_all("#su-th option", "o => o.map(x => x.value)")), "public : ni thème ni musique League of Legends")
    pg.click(".sheet button >> text=ANNULER")
    ev("ENOS.settings.set('defi.theme', 'srift'); ENOS.settings.set('chess.skin', 'lol')")
    ev(A + ".launch('coach', {color: 'w', elo: 800})")
    pg.wait_for_timeout(600)
    s = state(pg)
    check(not s["lol"] and not s["q"] and s["skin"] == "classic" and not ev("ENOS._fish && /faille/.test(ENOS._fish.src)"), "public : skin « lol » et musique « srift » enregistrés ne font rien")
    ev(A + ".g.paused = true")

    # ---- offre privée
    ev("ENOS.plans.simulate('enos_std')")
    pg.reload(); pg.wait_for_selector("#tabbar"); pg.wait_for_timeout(500)
    check(ev("ENOS.lol.allowed()") and "lol" in ev("ENOS.skins.list().map(s => s.id)"), "privé : pack et skin disponibles")
    open_tool(pg, "defis")
    ev(A + ".setup('coach')")
    pg.wait_for_selector("#su-th", timeout=5000)
    opts = pg.eval_on_selector_all("#su-th option", "o => o.map(x => x.value)")
    check("srift" in opts and "lol" not in opts and "rl" not in opts, "privé : musique de la Faille proposée, les packs ne sont plus des thèmes (%s)" % opts)
    pg.select_option("#su-th", "srift")
    check("Faille" in pg.inner_text("#su-thh") and "s'ajoutent" in pg.inner_text("#su-thh"), "la musique est expliquée, avec le pack du skin")
    pg.click(".sheet button >> text=ANNULER")

    # ---- entrée : file d'attente, partie trouvée ; le skin choisi + la musique choisie (OST « Lethe »)
    ev("ENOS.settings.set('defi.theme', 'ost')")
    ev(A + ".launch('coach', {color: 'b', elo: 800})")
    pg.wait_for_timeout(500)
    s = state(pg)
    check(s["lol"] and s["q"] and s["played"][:1] == ["file"], "entrée : thème + « recherche d'une partie »")
    check(s["skin"] == "lol" and "/img/skins/lol/" in s["pce"], "skin League of Legends (celui des Réglages)")
    pg.screenshot(path=SH + "lol_file.png")
    pg.wait_for_timeout(1700)
    s = state(pg)
    check(s["found"] and "partie_trouvee" in s["played"], "« partie trouvée » avec son son")
    pg.screenshot(path=SH + "lol_trouvee.png")
    pg.wait_for_selector(".lol-q", state="detached", timeout=5000)
    ev(A + ".g.paused = true")

    # ---- first blood (le joueur prend le premier)
    ev("ENOS.lol.stop()")
    ev(A + ".launch('coach', {color: 'w', elo: 800, resume: %s})" % res(["e2e4", "d7d5"]))
    pg.wait_for_timeout(800)
    check(not state(pg)["q"], "partie reprise : pas d'écran d'entrée")
    tap(pg, "e4"); tap(pg, "d5")
    pg.wait_for_selector(".lol-kill", timeout=3000)
    check("FIRST BLOOD" in ev("document.querySelector('.lol-kill').textContent") and state(pg)["played"][-1] == "first_blood", "première prise : FIRST BLOOD")
    pg.wait_for_timeout(500)
    pg.screenshot(path=SH + "lol_firstblood.png")
    ev(A + ".g.paused = true")

    # ---- annonces directes : série de l'adversaire, legendary, ping, maîtrise
    ev(A + ".g.token++")                          # la réponse du bot (une prise : « un allié a été tué ») ne doit pas se mêler des annonces suivantes
    pg.wait_for_timeout(2500)
    ev("ENOS.lol.announce('e_triple')")
    pg.wait_for_timeout(400)
    check(ev("document.querySelector('.lol-kill').classList.contains('red')") and "enchaîne" in ev("document.querySelector('.lol-kill').textContent"), "série de l'adversaire : bandeau rouge « l'adversaire enchaîne »")
    pg.screenshot(path=SH + "lol_enemy.png")
    ev("ENOS.lol.announce('legendary')")
    pg.wait_for_timeout(400)
    check("LEGENDARY" in ev("document.querySelector('.lol-kill').textContent"), "legendary kill : bandeau or")
    pg.screenshot(path=SH + "lol_legendary.png")
    ev("ENOS.lol.missing('e4')")
    pg.wait_for_timeout(300)
    check(ev("!!document.querySelector('.lol-ping')") and state(pg)["played"][-1] == "missing", "gaffe : ping « ? » sur la case")
    ev("ENOS.lol.brilliant()")
    pg.wait_for_timeout(700)
    check(ev("!!document.querySelector('.lol-mastery')") and state(pg)["played"][-1] == "brillant", "brillant : emblème de maîtrise")
    pg.screenshot(path=SH + "lol_maitrise.png")
    ev("ENOS.lol.end('lose')")
    pg.wait_for_timeout(500)
    check(ev("!!document.querySelector('.lol-end.lose')") and state(pg)["played"][-1] == "defaite", "défaite : bandeau + son")
    pg.screenshot(path=SH + "lol_defaite.png")

    # ---- mat donné par le joueur : VICTOIRE, le bilan attend
    ev("ENOS.lol.stop()")
    ev(A + ".launch('coach', {color: 'w', elo: 800, resume: %s})" % res(["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"]))
    pg.wait_for_timeout(800)
    tap(pg, "h5"); tap(pg, "f7")
    pg.wait_for_selector(".lol-end.win", timeout=5000)
    check(state(pg)["played"][-1] == "first_blood", "Dxf7# : la première prise de la partie est un first blood")
    pg.wait_for_timeout(600)
    check(ev("document.getElementById('sheet').hidden"), "le résultat attend la fin du bandeau")
    pg.wait_for_function("!document.getElementById('sheet').hidden", timeout=8000)
    check(True, "… puis s'ouvre")
    pg.screenshot(path=SH + "lol_victoire.png")

    ev("ENOS.lolModeOff(); ENOS.ui.closeSheet(true)")
    pg.wait_for_timeout(300)
    s = state(pg)
    check(not s["lol"] and not ev("document.querySelectorAll('.lol-fx').length"), "fin de partie : thème et effets retirés")

    # ---- musique de la Faille : une musique comme les autres, avec le pack par-dessus
    ev("ENOS.settings.set('defi.theme', 'srift')")
    ev(A + ".launch('coach', {color: 'w', elo: 800})")
    pg.wait_for_timeout(900)
    check(ev("!!(ENOS._fish && /faille[.]ogg/.test(ENOS._fish.src))") and state(pg)["lol"], "musique de la Faille + thème du pack")
    dur = ev("""new Promise((r) => { const a = new Audio('audio/lol/faille.ogg'); a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(-1); setTimeout(() => r(-2), 6000); })""")
    check(dur > 1200, "faille.ogg décodée (%.0f s)" % dur)
    ev(A + ".g.paused = true; ENOS.lolModeOff()")

    # ---- interrupteurs : thème coupé = sons seuls ; tout coupé = rien
    ev("ENOS.settings.set('defi.theme', 'off'); ENOS.settings.set('pack.theme', false)")
    ev(A + ".launch('coach', {color: 'w', elo: 800, resume: %s})" % res(["e2e4", "d7d5"]))
    pg.wait_for_timeout(700)
    tap(pg, "e4"); tap(pg, "d5")
    pg.wait_for_timeout(700)
    s = state(pg)
    check(not s["lol"] and s["played"][-1:] == ["first_blood"] and not ev("document.querySelectorAll('.lol-fx').length"), "thème coupé : annonce à l'oral, aucune bannière ni décor")
    ev(A + ".g.paused = true; " + A + ".g.token++; ENOS.lolModeOff()")
    ev("ENOS.settings.set('pack.sound', false)")
    ev(A + ".launch('coach', {color: 'w', elo: 800})")
    pg.wait_for_timeout(500)
    check(not ev(A + ".g.lol") and not state(pg)["q"], "thème et sons coupés : le pack ne fait rien (le skin reste)")
    ev(A + ".g.paused = true; ENOS.settings.set('pack.theme', true); ENOS.settings.set('pack.sound', true)")

    # ---- combat de bots : « nous » = le bot du bas
    ev("ENOS.settings.set('defi.arena', 'none')")
    ev(A + ".launch('combat', {arena: 'none'})")
    pg.wait_for_timeout(600)
    me = ev(A + ".g.lolMe"); fl = ev(A + ".g.flip")
    check(me == ("b" if fl else "w"), "combat : point de vue = camp du bas (%s, flip=%s)" % (me, fl))
    ev(A + ".g.token++; " + A + ".g.paused = true")
    k = ev("(() => { const g = { lolMe: 'w', me: null, lolSt: ENOS.lol.newState() }; ENOS.lol.onMove(g, 'b', { piece: 'p', captured: 'p' }); return ENOS.lol.onMove(g, 'b', { piece: 'n', captured: 'p' }); })()")
    pg.wait_for_timeout(300)
    check(k == "e_double" and "camp du haut" in ev("(document.querySelector('.lol-kill') || {}).textContent || ''"), "combat : le bot du haut enchaîne = « enemy double kill », bandeau « le camp du haut enchaîne »")
    ev("ENOS.lolModeOff(); ENOS.settings.set('chess.skin', 'classic')")
    ev("ENOS.plans.simulate('')")
    check(not errs, "aucune erreur JavaScript : %s" % errs[:3])
    b.close()

print("\nTOUT OK" if not BAD else "\n%d échec(s)" % len(BAD))
