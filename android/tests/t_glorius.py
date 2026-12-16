"""GLORIUS (1.165) : le commandant. Fiche et Elo affiché, thème noir et or (html.glotheme) avec frises grecques, entrée en scène + son d'entrée,
puis « Thermopylae » ; œil gauche animé sur le portrait ; effets (mat forcé trouvé, frappes d'or, mat) ; moteur sans bridage (style « glorius » : pression
pratique, coups légaux, mat le plus court) ; choix « Musique et thème visuel » avant la partie ; arène des combats ; répliques sans référence religieuse."""
import os
import re
import time
from mobile_common import *

SH = (os.environ.get("SHOTS") or "/tmp/claude-0") + "/"
A = "document.querySelector('#tool-defis .suite-body')._api"
errs = []


def theme(pg):
    return pg.evaluate("""() => { const H = document.documentElement.classList, a = ENOS._fish;
        return { glo: H.contains('glotheme'), eto: H.contains('etotheme'), enos: H.contains('enostheme'), frz: document.querySelectorAll('.glo-frz').length,
                 mus: a ? (a.src.match(/audio\\/(\\w+)\\/ost/) || [0, '?'])[1] : '', ost: !!(ENOS.chessOst && ENOS.chessOst.state().on) }; }""")


with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    open_tool(pg, "defis")

    # ---- fichiers
    for f in ["img/bots/glorius.png", "img/glorius/helm.webp", "audio/glorius/ost.mp3", "audio/glorius/entree.mp3", "audio/glorius/mat_force.mp3", "audio/glorius/mat.mp3"]:
        r = pg.request.get(URL + f)
        check(r.ok and len(r.body()) > 10000, "fichier %s (%d octets)" % (f, len(r.body()) if r.ok else 0))
    dur = ev("""async () => { const out = {}; for (const n of ['entree', 'mat_force', 'mat']) { const a = new Audio('audio/glorius/' + n + '.mp3');
        await new Promise((r) => { a.onloadedmetadata = r; a.onerror = r; setTimeout(r, 4000); }); out[n] = a.duration; } return out; }""")
    check(4.5 < dur["entree"] < 6.5 and 5 < dur["mat_force"] < 7 and 12 < dur["mat"] < 16, "sons décodés : %s" % dur)

    # ---- il est dans la section Roster, avec son Elo
    ev("ENOS.defisHome && ENOS.defisHome()")
    tile = pg.locator('#tool-defis .df-mode[data-m="glorius"]')
    check(tile.count() == 1, "GLORIUS dans les Défis")
    sec = ev("""() => { const t = document.querySelector('#tool-defis .df-mode[data-m="glorius"]'); return t ? t.closest('.hub-sec').querySelector('h4 span').textContent : ''; }""")
    check(sec == "Roster", "section : %s" % sec)

    # ---- fiche : 3910 visés, la note honnête, le choix musique + thème
    ev("ENOS.settings.set('defi.theme', 'auto')")
    ev(A + ".setup('glorius')")
    pg.wait_for_selector("#su-th", timeout=5000)
    txt = pg.inner_text(".sheet")
    check("3910" in txt and "rang" in txt and not any(w in txt.lower() for w in ("stockfish", "moteur", "bridage")), "fiche : rang 3910, aucune mention du moteur (personnage préservé)")
    opts = pg.eval_on_selector_all("#su-th option", "o => o.map(x => x.value)")
    check(opts == ["auto", "ost", "glorius", "enos", "eto", "grin", "srift", "perso", "off"], "musique et thème (offre privée : musique de la Faille) : %s" % opts)
    pg.select_option("#su-th", "glorius")
    check("frises" in pg.inner_text("#su-thh"), "le choix est expliqué : « %s »" % pg.inner_text("#su-thh"))
    pg.select_option("#su-th", "auto")
    pg.screenshot(path=SH + "glorius_sheet.png")
    pg.click(".sheet button >> text=ANNULER")

    # ---- partie contre lui (le joueur a les Noirs : il joue d'abord) : entrée en scène, thème, frises, puis sa musique
    t0 = time.time()
    ev(A + ".launch('glorius', {color: 'b'})")
    pg.wait_for_selector(".glo-entry", timeout=3000)
    pg.wait_for_timeout(1900)
    pg.screenshot(path=SH + "glorius_entree.png")
    th = theme(pg)
    check(th["glo"] and th["frz"] == 2 and not th["eto"] and not th["enos"], "thème noir et or + 2 frises : %s" % th)
    pg.wait_for_selector(".glo-entry", state="detached", timeout=8000)
    pg.wait_for_timeout(700)
    th = theme(pg)
    check(th["mus"] == "glorius", "« Thermopylae » après l'entrée : %s" % th)
    eye = ev("() => [...document.querySelectorAll('.pv-glorius .pv-eye')].filter((e) => e.getBoundingClientRect().width > 0).length")
    check(eye >= 1, "portrait : l'œil d'or est posé (%d)" % eye)
    anim = ev("() => { const e = document.querySelector('.pv-glorius .pv-eye'); return e ? getComputedStyle(e).animationName : ''; }")
    check(anim == "gloEye", "l'œil est animé : %s" % anim)
    # son premier coup (moteur sans bridage : plafond 4 s + pression pratique)
    pg.wait_for_function(A + ".g.moves.length >= 1", timeout=30000)
    mv = ev(A + ".g.moves[0]")
    check(bool(mv and mv.get("uci")), "il a joué %s en %.1f s (entrée comprise)" % (mv.get("san"), time.time() - t0))
    pg.screenshot(path=SH + "glorius_partie.png")

    # ---- effets : mat forcé trouvé, frappes d'or, mat
    ev("ENOS.glorius.mateFound(3)")
    pg.wait_for_timeout(500)
    check("MAT EN 3" in ev("() => ((document.querySelector('.glo-mate') || {}).textContent || '').replace(/\\u00a0/g, ' ')"), "bannière « MAT EN 3 » (lettres une à une, espaces insécables)")
    check(ev("document.documentElement.classList.contains('glo-flash')"), "les frises flamboient")
    pg.wait_for_timeout(1000)  # bande ouverte, lettres tombées
    pg.screenshot(path=SH + "glorius_matforce.png")
    ev("ENOS.glorius.strike('e4', 'cap')")
    n = ev("() => document.querySelectorAll('#df-board .cb-tr .gfx .gfx-wave').length")
    check(0 < n <= 12, "prise : onde d'or sous les pièces, autour de la case seulement (%d cases)" % n)
    ev("ENOS.glorius.strike('e1', 'check')")
    check(ev("document.getElementById('df-board').classList.contains('gfx-quake')"), "échec : le plateau encaisse")
    # le mat (chemin réel : fin de partie du roster, js/persona_play.js)
    ev("""() => { const ch = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
        const st = Object.assign(ENOS.personaTalk.state('glorius', 'b'), { human: true, stats: {} });
        ENOS.personaPlay.end({ persona: { b: st }, ch, fen: ch.fen() }, 'Échec et mat — les Noirs gagnent', false); }""")
    pg.wait_for_selector(".glo-win", timeout=3000)
    pg.wait_for_timeout(1700)
    check(ev("() => document.querySelectorAll('#df-board .gfx-mate').length") >= 1, "mat : onde d'or sur tout le plateau")
    check(ev("() => document.querySelectorAll('.glo-win .lf').length") >= 20, "mat : la couronne de laurier se dessine")
    pg.screenshot(path=SH + "glorius_mat.png")
    ev("document.querySelectorAll('.glo-win').forEach((x) => x.remove())")

    # ---- moteur : coups légaux, mat le plus court, pression pratique
    r = ev("""async () => { const P = ENOS.persona, an = (f, o) => ENOS.chessLocal.analyse(f, o), out = [];
        for (const fen of ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
                           'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 10']) {
          const t = performance.now(), d = await P.choose(fen, { style: P.STYLES.glorius, movetime: 1500, analyse: an, path: ['x'] });
          const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ''));
          out.push({ fen, uci: d.uci, legal: legal.includes(d.uci), mate: d.mate, tags: d.tags, loss: d.loss, ms: Math.round(performance.now() - t), cands: d.cands.length }); }
        return out; }""")
    check(r[0]["uci"] == "f3f7" and r[0]["mate"] == 1, "mat en 1 (Dxf7#) : %s" % r[0]["uci"])
    check(r[1]["uci"] == "d1d8" and r[1]["tags"].get("mate", {}).get("n") == 1, "mat du couloir (Td8#), annoncé et vérifié : %s %s" % (r[1]["uci"], r[1]["tags"]))
    check(all(x["legal"] for x in r) and r[2]["loss"] <= 10, "coups légaux, perte ≤ 10 cp au milieu de partie : %s" % [(x["uci"], x["loss"], x["ms"]) for x in r])

    # ---- « Musique et thème visuel » imposé
    def go(thm, bot="coach", extra="elo: 800"):
        ev("ENOS.settings.set('defi.theme', '%s')" % thm)
        ev(A + ".launch('%s', {color: 'w', %s})" % (bot, extra))
        pg.wait_for_timeout(900)
        ev(A + ".g.paused = true")
        return theme(pg)
    t = go("glorius")
    check(t["glo"] and t["frz"] == 2, "thème GLORIUS imposé sur une autre partie : %s" % t)
    pg.wait_for_timeout(5200)
    check(theme(pg)["mus"] == "glorius", "… avec sa musique")
    t = go("eto", "glorius", "")
    check(t["eto"] and not t["glo"] and t["frz"] == 0, "contre GLORIUS, thème ETO choisi : %s" % t)
    t = go("off", "glorius", "")
    check(not t["glo"] and not t["eto"] and not t["enos"] and not t["mus"] and not t["ost"], "« Aucun » : plateau classique, silence : %s" % t)
    t = go("ost")
    check(t["ost"] and not t["glo"], "« Classique » : OST « Lethe » : %s" % t)
    ev("ENOS.settings.set('defi.theme', 'auto')")

    # ---- combat : arène GLORIUS
    ev("ENOS.settings.set('defi.combat', ['glorius', 'enos']); ENOS.settings.set('defi.arena', 'auto')")
    ev(A + ".setup('combat')")
    pg.wait_for_selector("#su-ar", timeout=5000)
    check("glorius" in pg.eval_on_selector_all("#su-ar option", "o => o.map(x => x.value)"), "arène GLORIUS dans les combats")
    check("GLORIUS" in pg.inner_text("#su-arh"), "automatique : celle des Blancs (« %s »)" % pg.inner_text("#su-arh"))
    pg.click(".sheet button >> text=ANNULER")

    # ---- répliques : courtes, aucune référence religieuse
    lines = ev("() => Object.values(ENOS.personaBots.LINES.glorius).flatMap((o) => Object.values(o))")
    bad = [l for l in lines if re.search(r"\b(dieu|dieux|divin|olymp|zeus|ar[eè]s|ath[eé]na|enfer|paradis|pri[eè]re|temple|oracle|ciel|âme|démon|miracle)", l, re.I)]
    check(not bad, "%d répliques, aucune référence religieuse %s" % (len(lines), bad))
    check(max(len(l) for l in lines) <= 80, "phrases courtes (max %d caractères)" % max(len(l) for l in lines))

    check(not errs, "aucune erreur JS : %s" % errs[:3])
    b.close()
print("%d échec(s)" % len(BAD))
