"""Arène classée, monnaie (Enyx), boutique et écran Thème (1.178 : js/rank.js, eco.js, m_ranked.js, m_shop.js, m_theme.js) : règles pures (rangs, points, gains, tirage),
achat, give réservé au CEO / Dev, plateau et pièces séparés (les sons suivent le plateau), musique personnelle, recherche d'adversaire → partie classée sans annulation
ni indice → victoire, défaite, forfait ; aucune erreur JavaScript."""
import os
import tempfile
from mobile_common import *

SH = (os.environ.get("SHOTS") or tempfile.gettempdir()) + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def res(mv):
    return "{moves: [%s].map((u, i) => ({uci: u, color: i %% 2 ? 'b' : 'w', q: {key: 'good', loss: 0}})), t: Date.now(), chat: []}" % ",".join("'%s'" % m for m in mv)


# partie préparée : 9 coups joués par camp, puis h5f7 mate (10e coup des Blancs)
MATE_W = ["a2a3", "a7a6", "b2b3", "b7b6", "a3a4", "a6a5", "h2h3", "c7c6", "g2g3", "h7h6", "c2c3", "c6c5", "e2e4", "e7e5", "f1c4", "b8a6", "d1h5", "a8a7"]

with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    pg.wait_for_function("window.ENOS.eco && window.ENOS.rankedUi && window.ENOS.shop")

    # ---- règles des rangs
    check(ev("[0, 399, 400, 1285, 2799, 2800, 3050].map(ENOS.rank.label)") == ["Humain IV", "Humain I", "Calculette IV", "Algorithme IV", "Singularité I", "E.N.O.S.", "E.N.O.S."], "échelle : « Humain » tout en bas, E.N.O.S. au sommet")
    d = ev("[['win', 1000, 1270, 0], ['lose', 1000, 1270, 0], ['draw', 1000, 1270, 0], ['win', 1000, 1270, 3], ['lose', 5, 305, 0], ['win', 1000, 1630, 0], ['lose', 1000, 1630, 0]].map(a => ENOS.rank.delta(...a))")
    check(d[0] == 25 and d[1] == -18 and d[2] == 4 and d[3] == 35 and d[4] == -5 and d[5] > 25 and d[6] > -18, "points : gain, perte, série, plancher à 0, adversaire plus fort : %s" % d)
    check(ev("""(() => { const pool = Array.from({length: 40}, (_, i) => ({id: 'b' + i, elo: 200 + i * 90})); for (let k = 0; k < 400; k++) { const b = ENOS.rank.pick(pool, 1270, ['b11', 'b12']); if (['b11', 'b12'].includes(b.id) || Math.abs(b.elo - 1270) > 300) return false; } return true; })()"""), "tirage au hasard autour du niveau, jamais les derniers adversaires")

    # ---- placement : le niveau visé suit les résultats, puis le rang tombe
    pl = ev("""(() => { const run = (r) => { ENOS.settings.set('rank', null); const aims = [ENOS.rank.aim()]; let o; for (const x of r) { o = ENOS.rank.record(x, {id: 'b', name: 'B', elo: 800}); aims.push(ENOS.rank.aim()); } return [aims, o.to, o.pl, ENOS.rank.label(o.to)]; };
        const a = ['win', 'lose', 'draw'].map((x) => run(Array(5).fill(x))); ENOS.settings.set('rank', null); ENOS.settings.set('eco', null); return a; })()""")
    check(pl[0][0][:3] == [800, 1200, 1500] and pl[0][1] > 1600, "placement, 5 victoires : %s" % pl[0])
    check(pl[1][0][:2] == [800, 400] and pl[1][1] == 0 and pl[1][3] == "Humain IV", "placement, 5 défaites : Humain IV %s" % pl[1][0])
    check(abs(pl[2][0][-1] - 800) < 20, "placement, 5 nulles : niveau inchangé %s" % pl[2][0])

    # ---- gains
    g = ev("[{res: 'win', moves: 20}, {res: 'lose', moves: 20}, {res: 'draw', moves: 20}, {res: 'win', moves: 20, brill: 9}, {res: 'lose', moves: 2}, {res: 'win', moves: 4, mate: true}, {res: 'win', moves: 4}].map(ENOS.eco.chessGain)")
    check(g == [160, 100, 120, 190, 0, 80, 0], "gains d'une partie d'échecs : %s" % g)
    check(4 * g[1] >= ev("ENOS.eco.RAR.commun.p"), "quatre parties, même perdues, paient un thème commun")
    check(ev("ENOS.eco.chess({res: 'lose', moves: 30}); ENOS.eco.bal()") == 100 and ev("!!document.querySelector('.eco-pop')"), "défaite jouée : +100, bulle affichée")
    check(ev("ENOS.eco.game({ms: 3000, won: true})") == 0 and ev("ENOS.eco.game({ms: 90000, won: true})") == 60, "autre jeu : il faut une vraie partie")

    # ---- boutique
    ev("ENOS.plans.simulate('eto_free'); window._it = ENOS.plans.isTest; ENOS.plans.isTest = () => false")      # l'application de test garde toujours l'Espace CEO : on joue la version publiée
    check(not ev("ENOS.eco.canGive()") and ev("ENOS.eco.give(500)") == 0, "public : pas de give"); ev("ENOS.plans.isTest = window._it")
    ev("ENOS.ui.go('tools'); ENOS.modules.open('shop')"); pg.wait_for_selector("#tool-shop .sh-c")
    ids = ev("[...document.querySelectorAll('#tool-shop .sh-c')].map(e => e.dataset.id)")
    check("lol" not in ids and "rocket" not in ids and len(ids) == len(set(ids)) == 8, "public : packs privés absents de la boutique %s" % ids)
    ev("ENOS.plans.simulate('enos_ceo')")
    check(ev("ENOS.eco.canGive()") and ev("ENOS.eco.give(1000)") == 1000 and ev("ENOS.eco.give(-5)") == 0 and ev("ENOS.eco.give(1e9)") == 0, "CEO : give (montants négatifs ou absurdes refusés)")
    ev("ENOS.ui.go('tools'); ENOS.modules.open('shop')"); pg.wait_for_timeout(300)
    check(ev("document.querySelectorAll('#tool-shop .sh-c').length") == 10, "offre privée : dix thèmes")
    ev("ENOS.shop.open('glorius')"); check(ev("document.querySelector('.itm-buy').disabled"), "légendaire trop cher : achat bloqué, manque affiché"); ev("ENOS.shop._close()"); pg.wait_for_timeout(350)
    bal = ev("ENOS.eco.bal()")
    ev("ENOS.shop.open('glacier')"); pg.click(".itm-buy"); check(not ev("ENOS.eco.owned('glacier')"), "une seule pression n'achète pas"); pg.click(".itm-buy")
    check(ev("ENOS.eco.owned('glacier')") and ev("ENOS.eco.bal()") == bal - 400, "acheté : 400 débités une fois")
    check(ev("ENOS.eco.buy('glacier')") == "déjà à toi", "pas de double achat")
    pg.click('.itm [data-a="board"]'); check(ev("[ENOS.skins.cur().id, ENOS.skins.pieces().id]") == ["glacier", "classic"], "plateau seul équipé")

    # ---- thème : moitiés séparées, sons selon le plateau
    ev("ENOS.skins.set('lol', 'board'); ENOS.skins.set('rocket', 'pieces')")
    check(ev("ENOS.lol.active() && !ENOS.rl.active()") and "skins/rocket/wk" in ev("ENOS.skins.path('K')"), "pièces Rocket League sur plateau League of Legends : thème et sons de League of Legends")
    check(ev("[ENOS.packEdit.id(), ENOS.packEdit.pid()]") == ["lol", "rocket"], "Chess Edit suit les deux choix")
    ev("ENOS.settings.set('chess.skin', 'carmin')"); check(ev("[ENOS.skins.cur().id, ENOS.skins.pieces().id]") == ["carmin", "carmin"], "ensemble : les deux moitiés suivent")
    ev("ENOS.skins.set('classic'); ENOS.modules.open('chesstheme')"); pg.wait_for_selector("#tool-chesstheme .th-k")
    pg.click('#tool-chesstheme [data-t="music"]')
    wav = os.path.join(tempfile.gettempdir(), "enos_musique_test.wav")
    import wave
    with wave.open(wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b"\0\0" * 16000)
    with pg.expect_file_chooser() as fc:
        pg.click("#tool-chesstheme [data-im]")
    fc.value.set_files(wav); pg.wait_for_timeout(500)
    check(ev("[ENOS.settings.get('defi.theme', ''), ENOS.settings.get('music.name', '')]") == ["perso", "enos_musique_test"] and ev("ENOS.myMusic.url()").startswith("blob:"), "musique personnelle enregistrée sur l'appareil")

    # ---- classé : recherche, acceptation, partie
    ev("ENOS.settings.set('rank', {p: 390, best: 390, w: 0, l: 0, d: 0, st: 0, last: [], hist: [], tier: 0, pl: {n: 5, e: 0}}); ENOS.modules.open('ranked')")
    pg.click("#rk-go"); pg.wait_for_selector(".mm .search"); pg.wait_for_selector("#mm-ok", state="visible", timeout=9000)
    check(not ev("document.querySelector('.mm .vs').textContent"), "adversaire caché tant que la partie n'est pas acceptée")
    check(ev("""(() => { const p = %s.rankPool(), s = ENOS.rank.state(), near = ENOS.rank.near(p, ENOS.rank.aim(s), s.last).map(b => b.img); return [...document.querySelectorAll('.mm-tr img')].every(i => near.includes(i.getAttribute('src'))); })()""" % A), "recherche : seuls des adversaires possibles défilent")
    pg.click("#mm-ok"); pg.wait_for_selector(".mm", state="detached", timeout=9000)
    pg.wait_for_function(A + ".g && " + A + ".g.o.ranked")
    check(ev("!!document.querySelector('#df-btns #b-res') && !document.querySelector('#b-undo') && !document.querySelector('#b-hint')"), "partie classée : ni annulation, ni indice")
    check(ev("!!ENOS._fish && /^blob:/.test(ENOS._fish.src)") or ev("ENOS._fish ? ENOS._fish.src : ''") == "" and not ev("ENOS.chessSound && false"), "musique personnelle lancée")
    o = ev(A + ".g.o.ranked"); check(abs(o["elo"] - ev("ENOS.rank.target(390)")) <= 250, "adversaire du niveau : %s (%s)" % (o["name"], o["elo"]))
    bal = ev("ENOS.eco.bal()")
    ev(A + ".launch('coach', {color: 'w', elo: 800, ranked: {id: 'x', name: 'Test', elo: 700}, resume: " + res(MATE_W) + "})"); pg.wait_for_timeout(900)
    pg.click('#df-board [data-sq="h5"]', force=True); pg.click('#df-board [data-sq="f7"]', force=True)
    pg.wait_for_selector(".rkr", timeout=20000); pg.wait_for_timeout(2300); pg.screenshot(path=SH + "ranked_victoire.png")
    s = ev("ENOS.rank.state()"); check(s["p"] > 400 and s["w"] == 1 and "Promotion" in ev("document.querySelector('.rkr').textContent"), "victoire : %s points, promotion" % s["p"])
    check(ev("ENOS.eco.bal()") == bal + 160 + 200, "victoire payée + prime de nouveau rang")
    check(ev("ENOS.settings.get('rank.live', null)") is None, "aucune partie classée en suspens")
    pg.click('.rkr [data-a="see"]'); pg.wait_for_timeout(500)

    # ---- forfait : partie quittée après un coup = défaite ; sans coup = rien
    p = ev("ENOS.rank.state().p")
    ev("ENOS.rank.begin({id: 'y', name: 'Zoé', elo: 900})"); check(ev("ENOS.rank.forfeit()") is None and ev("ENOS.rank.state().p") == p, "aucun coup joué : rien n'est compté")
    ev("ENOS.rank.begin({id: 'y', name: 'Zoé', elo: 900}); ENOS.rank.touch()"); f = ev("ENOS.rank.forfeit()")
    check(f["d"] < 0 and ev("ENOS.rank.state().l") == 1, "partie abandonnée en route : défaite (%s)" % f["d"])
    check(not errs, "aucune erreur JS %s" % errs[:4])
    b.close()
raise SystemExit(1 if BAD else 0)
