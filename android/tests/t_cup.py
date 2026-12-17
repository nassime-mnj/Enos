"""Tournois (1.179 : js/cup.js, m_cup.js, css/cup.css) : le monde vit tout seul (calendrier déduit de l'heure), personne n'est dans deux tournois à la fois, parties légales et
gagnées par le bon camp, arbre des deux côtés, spectateur, inscription, match du joueur, élimination (le tournoi continue), nulle rejouée, forfait, titre ; aucune erreur JavaScript."""
import os
import tempfile
from mobile_common import *

SH = (os.environ.get("SHOTS") or tempfile.gettempdir()) + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []
MATE_W = ["a2a3", "a7a6", "b2b3", "b7b6", "a3a4", "a6a5", "h2h3", "c7c6", "g2g3", "h7h6", "c2c3", "c6c5", "e2e4", "e7e5", "f1c4", "b8a6", "d1h5", "a8a7"]


def res(mv):
    return "{moves: [%s].map((u, i) => ({uci: u, color: i %% 2 ? 'b' : 'w', q: {key: 'good', loss: 0}})), t: Date.now(), chat: []}" % ",".join("'%s'" % m for m in mv)


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    pg.wait_for_function("window.ENOS.cup && window.ENOS.cupUi")
    ev("ENOS.plans.simulate('enos_ceo'); ENOS.ui.go('tools'); ENOS.modules.open('defis')"); pg.wait_for_function(A); pg.wait_for_function(A + ".rankPool().find((b) => b.id === 'nasko').elo !== 1000")      # profils de style chargés après coup
    d = ev("""(() => { const f = (l) => l.filter((b) => b.id !== 'drawfish').map((b) => [b.id, b.name, b.elo, b.img].join('|')).sort(), a = f(%s.rankPool()), c = f(ENOS.cup.pool()); return [a.length, a.filter((x) => !c.includes(x)), c.filter((x) => !a.includes(x))]; })()""" % A)
    check(d[0] > 100 and not d[1] and sorted(x.split('|')[0] for x in d[2]) == ['r_mittens', 'stockfish'], "mêmes participants que l'arène classée (sauf Drawfish), plus Stockfish et Mittens : %s" % d)
    # ---- hiérarchie (1.182) : GLORIUS 1er, E.N.O.S. 2e, ETO 3e, Stockfish 4e, au moins 7 titres d'avance sur le 5e ; puis G.R.I.N., Mittens, Vinymo & Nasko
    h = ev("""(() => { const C = ENOS.cup, n = C.now(); let bad = [], ord = 0, gap = 99; for (let k = 0; k < 400; k++) { const l = C.circuit(n - 20 * 864e5 + k * 4321e3), ids = l.map((x) => x[0]), g = l[3][1] - l[4][1]; gap = Math.min(gap, g);
      if (ids.slice(0, 4).join() !== 'glorius,enos,brillant,stockfish' || g < 7) bad.push(l.slice(0, 5).map((x) => x.join(':')).join(' ')); if (ids.slice(4, 7).join() !== 'grin,r_mittens,vinasko') ord++; } return [bad.slice(0, 3), gap, ord]; })()""")
    check(not h[0] and h[1] >= 7, "400 instants sur 20 jours : GLORIUS, E.N.O.S., ETO, Stockfish en tête, %s titres d'avance au moins sur le 5e %s" % (h[1], h[0]))
    check(h[2] <= 20, "puis G.R.I.N., Mittens, Vinymo & Nasko (ordre exact %d fois sur 400)" % (400 - h[2]))
    # ---- parties spectaculaires (js/cup_stars.js) : légales, gagnées par le héros, brillants = demi-coups du héros
    st = ev("""(() => { const S = (ENOS.cupStars || {}).g || [], bad = []; S.forEach((g, i) => { const c = new Chess(), d = { raw: g.raw, n: (g.raw.length - 2) / 3 }, q = (s) => 'abcdefgh'[s % 8] + (1 + (s >> 3)); for (let j = 0; j < d.n; j++) { const [f, t] = ENOS.cup.ply(d, j); if (!c.move({ from: q(f), to: q(t), promotion: 'q' })) { bad.push([i, j]); return; } }
      if ((g.raw[1] === 'm') !== c.in_checkmate()) bad.push([i, 'mat']); if (g.br.length < 2 || g.br.some((j) => (j % 2 === 0) !== (g.w === 'w'))) bad.push([i, 'br']); }); return [S.length, bad]; })()""")
    check(st[0] >= 1 and not st[1], "%s parties spectaculaires, légales, brillants du bon camp %s" % (st[0], st[1]))
    sw = ev("""(() => { const C = ENOS.cup, n = C.now(); let star = 0, all = 0; C.at(n).done.concat(C.at(n).live).forEach((t) => C.view(t, n).rounds.flat().forEach((m) => { if (m.st === 'done' && C.SHOW.has(m.w) && m.d) { all++; if (m.d.br.length) star++; } })); return [star, all]; })()""")
    check(sw[1] > 0 and sw[0] == sw[1], "GLORIUS, E.N.O.S., ETO, Vinymo & Nasko gagnent avec une partie spectaculaire (%s/%s)" % tuple(sw))
    w = ev("""(() => { const C = ENOS.cup, n = C.now(); let clash = 0, mn = 99, late = 0; for (let k = 0; k < 720; k++) { const x = C.at(n - 864e5 + k * 24e4), l = x.live; mn = Math.min(mn, l.length); const all = l.flatMap((t) => t.ids); if (new Set(all).size !== all.length) clash++; if (!x.soon.length) late++; } return [clash, mn, late]; })()""")
    check(w[0] == 0, "sur deux jours, personne dans deux tournois à la fois"); check(w[1] >= 2 and w[2] == 0, "toujours des tournois en cours (%s au moins) et à venir" % w[1])
    g = ev("""(() => { const G = ENOS.cupGames, bad = []; let n = 0; G.g.forEach((l, t) => l.forEach((raw, i) => { const c = new Chess(), d = { raw, n: (raw.length - 2) / 3 }; for (let j = 0; j < d.n; j++) { const [f, to] = ENOS.cup.ply(d, j), q = (s) => 'abcdefgh'[s % 8] + (1 + (s >> 3)); if (!c.move({ from: q(f), to: q(to), promotion: 'q' })) { bad.push([t, i, j]); return; } } n++; if ((raw[1] === 'm') !== c.in_checkmate()) bad.push([t, i, 'mat']); if (raw[1] === 'm' && (raw[0] === 'w') === (c.turn() === 'w')) bad.push([t, i, 'camp']); })); return [n, bad.slice(0, 5)]; })()""")
    check(g[0] >= 600 and not g[1], "%s parties, toutes légales, vainqueur exact %s" % (g[0], g[1]))
    s = ev("""(() => { const C = ENOS.cup, n = C.now(), t = C.at(n).done[0], a = JSON.stringify(C.view(t, n).rounds.map((l) => l.map((m) => m.w))), v = C.view(t, n); return [a === JSON.stringify(C.view(t, n + 1).rounds.map((l) => l.map((m) => m.w))), v.rounds.map((l) => l.length), !!v.champ, v.rounds.slice(1).every((l, r) => l.every((m, i) => m.a === v.rounds[r][i * 2].w && m.b === v.rounds[r][i * 2 + 1].w))]; })()""")
    check(s == [True, [8, 4, 2, 1], True, True], "arbre cohérent : 8, 4, 2, 1 parties, un champion %s" % s)

    # ---- le hall
    ev("ENOS.modules.open('cups')"); pg.wait_for_selector("#tool-cups .lv .cu-c"); pg.wait_for_selector("#tool-cups .so .cu-c")
    check(ev("document.querySelectorAll('#tool-cups .lv .cu-c').length") >= 2 and ev("document.querySelectorAll('#tool-cups .so .cu-c').length") == 5, "hall : tournois en cours et cinq à venir")
    # ---- spectateur : l'échiquier avance avec l'heure
    k = ev("(() => { const C = ENOS.cup, n = C.now(); for (const t of C.at(n).live) { const v = C.view(t, n), m = v.rounds[v.r].find((x) => x.st === 'live' && x.d && x.d.len - x.ms > 60e3); if (m) return [t.key, m.r, m.i]; } return null; })()")
    if not k:                                                                      # entre deux tours : on avance de deux minutes
        ev("ENOS.cup.off += 12e4"); k = ev("(() => { const C = ENOS.cup, n = C.now(); for (const t of C.at(n).live) { const v = C.view(t, n), m = v.rounds[v.r].find((x) => x.st === 'live' && x.d); if (m) return [t.key, m.r, m.i]; } })()")
    ev("k => ENOS.cupUi.watch(...k)", k); pg.wait_for_selector(".cu-sp .cb2 img", timeout=8000); pg.wait_for_selector(".cu-in", state="detached"); pg.wait_for_timeout(6000); pg.screenshot(path=SH + "cup_spectateur.png")
    ok = ev("""(k) => { const C = ENOS.cup, m = C.view(C.get(k[0]), C.now()).rounds[k[1]][k[2]], c = new Chess(), q = (s) => 'abcdefgh'[s % 8] + (1 + (s >> 3)); let n = 0; while (n < m.d.n && m.d.at[n] <= m.ms) { const [f, t] = C.ply(m.d, n++); c.move({ from: q(f), to: q(t), promotion: 'q' }); } return [document.querySelectorAll('.cu-sp .cb2 img:not(.gone)').length, c.fen().split(' ')[0].replace(/[^a-zA-Z]/g, '').length]; }""", k)
    check(abs(ok[0] - ok[1]) <= 1, "spectateur : les bonnes pièces sont sur l'échiquier %s" % ok)
    pg.click(".cu-sp .cu-x"); pg.wait_for_timeout(300); check(ev("document.querySelectorAll('.cu-tree .nd').length") == 30, "arbre des deux côtés : trente places"); pg.click(".cu-o .cu-x"); pg.wait_for_selector(".cu-o", state="detached")

    # ---- combats passés : liste cliquable, revoir coup par coup, Chess Edit
    ev("ENOS.modules.open('cups'); ENOS.cupUi.hall()"); pg.wait_for_selector("#tool-cups .cu-pc"); check(ev("document.querySelectorAll('#tool-cups .cu-pc').length") >= 6, "hall : derniers combats")
    pg.evaluate("document.querySelector('#tool-cups .cu-pa').scrollIntoView()"); pg.wait_for_timeout(400); pg.screenshot(path=SH + "cup_combats.png")
    pg.click("#tool-cups .cu-pc"); pg.wait_for_selector(".cu-sp .cw-rp:not([hidden])", timeout=8000); pg.wait_for_selector(".cu-in", state="detached"); pg.wait_for_timeout(2500)
    check(ev("/^Revoir/.test(document.querySelector('.cw-l').innerText) && !document.querySelector('.cw-p.won')"), "combat terminé : on le revoit depuis le début, vainqueur caché")
    pg.click(".cw-rp [data-k='9']"); pg.wait_for_timeout(700); check(ev("!!document.querySelector('.cu-sp.end .cw-p.won') && document.querySelector('.cu-sp').classList.contains('paused')"), "aller à la fin : vainqueur affiché")
    pg.click(".cw-rp [data-k='0']"); pg.wait_for_timeout(500); check(ev("document.querySelectorAll('.cu-sp .cb2 img:not(.gone)').length") == 32, "retour au début : trente-deux pièces")
    pg.click(".cw-ce"); pg.wait_for_selector("#ce-gs", timeout=8000); pg.wait_for_timeout(800)
    ce = ev("[document.querySelector('#ce-gs').innerText, ENOS.settings.get('chessedit.imports', []).filter((x) => x.cup).length]"); check(ce[1] == 1 and " – " in ce[0], "Chess Edit : le combat est chargé (%s)" % ce[0].split("\n")[0])
    ev("ENOS.ui.go('tools'); ENOS.modules.open('cups')")

    # ---- inscription
    key = ev("ENOS.cup.at(ENOS.cup.now()).soon[1].key"); pg.click('#tool-cups [data-join="%s"]' % key); pg.wait_for_timeout(500)
    check(ev("ENOS.cup.busy()") and ev("ENOS.cup.join(ENOS.cup.at(ENOS.cup.now()).soon[2].key)") == "tu es déjà inscrit à un tournoi", "inscrit ; un seul tournoi à la fois")
    ev("k => { const C = ENOS.cup; C.off += C.get(k).t - C.now() + 4000; }", key); pg.wait_for_selector(".cu-call", timeout=6000); pg.screenshot(path=SH + "cup_appel.png")
    pg.click(".cu-call .cu-go"); pg.wait_for_selector(".cu-vs"); pg.wait_for_timeout(1500); pg.screenshot(path=SH + "cup_vs.png"); pg.wait_for_selector(".cu-vs", state="detached", timeout=20000)
    o = ev(A + ".g.o.ranked"); check(o["cup"] == key and not ev("!!document.querySelector('#b-undo')"), "match lancé contre %s (%s), sans annulation" % (o["name"], o["elo"]))
    bal = ev("ENOS.eco.bal()")
    L = lambda: ev(A + ".launch('coach', {color: 'w', elo: 800, ranked: {id: 'x', name: 'Test', elo: 700, cup: '%s'}, resume: %s})" % (key, res(MATE_W)))
    ev("ENOS.settings.set('cup.live', null)"); L(); pg.wait_for_timeout(900); pg.click('#df-board [data-sq="h5"]', force=True); pg.click('#df-board [data-sq="f7"]', force=True)
    pg.wait_for_selector(".cu-res.win", timeout=20000); pg.wait_for_timeout(900); pg.screenshot(path=SH + "cup_qualifie.png")
    check(ev("ENOS.eco.bal()") == bal + 160 + 50 and ev("ENOS.cup.mine().r") == 1, "qualifié : partie et prime payées")
    pg.click('.cu-res [data-a="tree"]'); pg.wait_for_selector(".cu-o .nd.me"); pg.wait_for_selector(".cu-in", state="detached"); pg.wait_for_timeout(1500); pg.screenshot(path=SH + "cup_arbre_moi.png")
    v = ev("k => { const C = ENOS.cup, t = C.get(k), v = C.view(t, C.now()); return [v.starts[1] - C.now(), C.view(t, v.starts[1]).rounds[0].every((m) => m.st === 'done')]; }", key)
    check(v[0] <= 76e3 and v[1], "les autres parties s'accélèrent : tour suivant dans %.0f s" % (v[0] / 1000))

    # ---- nulle : on rejoue, couleurs inversées ; défaite : le tournoi continue
    ev("k => { const C = ENOS.cup; C.off += C.view(C.get(k), C.now()).starts[1] - C.now() + 2000; }", key); ev("ENOS.cup.setCol('w')"); z = ev("ENOS.cup.record('draw')")
    check(z.get("again") and ev("ENOS.cup.mine().my.col") == "b" and ev("ENOS.cup.mine().r") == 1, "nulle : rejouée avec l'autre couleur")
    z = ev("ENOS.cup.record('lose')"); check(z["w"] is False and z["r"] == 1 and not ev("ENOS.cup.busy()"), "battu en quart : libre pour un autre tournoi")
    ev("z => ENOS.cupUi.result({...z, gain: 100})", z); pg.wait_for_timeout(700); pg.screenshot(path=SH + "cup_elimine.png"); ev("document.querySelector('.cu-res').remove()")
    e = ev("k => { const C = ENOS.cup, t = C.get(k), v = C.view(t, C.over(t) + 1000); return [v.champ, v.rounds[3][0].st, C.who(v.champ).name]; }", key); check(e[0] and e[0] != "me" and e[1] == "done", "le tournoi va au bout sans le joueur : %s champion" % e[2])
    c = ev("k => { const C = ENOS.cup, n = C.over(C.get(k)); let bad = 0; for (let x = n - 25 * 6e4; x < n + 40 * 6e4; x += 6e4) { const a = C.at(x).live.flatMap((t) => t.ids); if (new Set(a).size !== a.length) bad++; } return bad; }", key); check(c == 0, "tournoi décalé par le joueur : toujours personne en double")

    # ---- forfait, puis titre
    k2 = ev("ENOS.cup.at(ENOS.cup.now()).soon[0].key"); check(ev("k => ENOS.cup.join(k)", k2) == "", "nouvelle inscription après l'élimination")
    ev("k => { const C = ENOS.cup; C.off += C.get(k).t - C.now() + C.WAIT + 5000; }", k2); pg.wait_for_function("!ENOS.cup.busy()", timeout=5000); check(ev("ENOS.cup.hist()[0].r") == 0, "absent dix minutes : forfait")
    k3 = ev("ENOS.cup.at(ENOS.cup.now()).soon[0].key"); ev("k => ENOS.cup.join(k)", k3)
    r = ev("""(k) => { const C = ENOS.cup, t = C.get(k); let o; for (let r = 0; r < 4; r++) { C.off += C.mine().start - C.now() + 3000; o = C.record('win'); } ENOS.cupUi.result({ ...o, gain: 160 }); return [o, C.view(t, C.now() + 1000).champ]; }""", k3)
    check(r[0]["champ"] and r[0]["prize"] == 800 and r[1] == "me", "quatre victoires : champion"); pg.wait_for_timeout(1900); pg.screenshot(path=SH + "cup_trophee.png")
    pg.click('.cu-res [data-a="tree"]'); pg.wait_for_selector(".cu-in", state="attached"); pg.wait_for_selector(".cu-in", state="detached"); pg.wait_for_timeout(900); pg.screenshot(path=SH + "cup_couronne.png")
    pg.click(".cu-o .cu-x"); pg.wait_for_selector(".cu-o", state="detached"); ev("ENOS.modules.open('cups'); ENOS.cupUi.hall()"); pg.wait_for_timeout(700); check(ev("document.querySelectorAll('#tool-cups .cu-pm .tr img').length") == 1, "trophée au palmarès")
    ev("ENOS.modules.open('shop')"); pg.wait_for_selector(".sh-give"); pg.click(".sh-give"); pg.wait_for_selector("[data-give]"); pg.screenshot(path=SH + "cup_give.png"); check(True, "give : bouton visible dans la boutique (CEO)")
    check(not errs, "aucune erreur JS %s" % errs[:4])
    b.close()
raise SystemExit(1 if BAD else 0)
