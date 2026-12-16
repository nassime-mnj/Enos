"""Packs dans les edits (1.177, js/pack_edit.js + js/pack_edit_data.js) : skin Rocket League / League of Legends (offre privée) =
ses pièces, son terrain et ses sons dans la vidéo de Chess Edit ; skin classique ou offre publique = rien du pack ; « pack.sound » coupé = pas de sons du pack."""
import os
from mobile_common import *

OUT = (os.environ.get("SHOTS") or "/tmp/claude-0") + "/"
errs = []
JS = """async (a) => { try {
  const [SAN, BR, t] = a, ch = new Chess(), mv = [];
  SAN.forEach((s, i) => { const m = ch.move(s); mv.push([m.from + m.to + (m.promotion || ''), m.san, BR.includes(i) ? 'brilliant' : 'good', 3, null, '', '']); });
  const rec = { t, title: 'x' + t, result: 'Les Blancs gagnent par mat', plies: mv.length, brill: BR.length, pw: 'Toi', pb: 'Stockfish 19', pk: ['h', 'bot'], me: 'w', ch: [], mv };
  const M = ENOS.editMap, pl = M.gamePlies(rec), tl = M.buildViral(pl, rec, null, { voices: false, intro: false, synth: true, syncDrop: false }); window._tl = tl; window._rec = rec;
  return { sfx: tl.sfx.map((x) => x.id) };
} catch (e) { return { err: String(e.stack).slice(0, 600) }; } }"""
G = 'e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bg4 O-O e6 d4 Bxf3 Qxf3 Qb6 Bxe6 fxe6 Qxf6 gxf6 Bh6 Bxh6 Ne4 Bf4 Nxf6+ Kf7 Nh5 Ke7 Nxf4 Qxd4 Rad1 Qxf4 Rd7+ Nxd7 Rd1 Qf6 Rxd7+ Kxd7 h3 Rhg8 g4 Rxg4+ hxg4 Qf3 g5 Rg8 Kh2 Qxf2+ Kh3 Rxg5 c4 Qf3#'.split(' ')
G2 = 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' ')

with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    pg.set_default_timeout(120000)
    ev = pg.evaluate
    pg.wait_for_function("window.ENOS && ENOS.editMap && !!ENOS.editSfx && !!ENOS.packEdit")
    check(not ev("!!window.ENOS_PACK"), "données du pack PAS chargées au démarrage (2,5 Mo à la demande)")

    # ---- skin classique : aucun son de pack
    ev("ENOS.settings.set('chess.skin', 'classic')")
    r = ev(JS, [G2, [], 1])
    check("err" not in r and not [x for x in r["sfx"] if x.startswith(("rl_", "lol_"))], "skin classique : aucun son de pack")

    # ---- Rocket League
    ev("ENOS.settings.set('chess.skin', 'rocket')")
    check(ev("ENOS.packEdit.id()") == "rocket", "skin Rocket League (offre privée) : pack « rocket »")
    r = ev(JS, [G2, [], 2])
    ids = r.get("sfx", [])
    check(ids.count("rl_gazon") >= 6 and "rl_but" in ids and any(x.startswith("rl_touche_") for x in ids), "Rocket League : gazon, touche de balle à la prise, but au mat : %s" % sorted({x for x in ids if x.startswith("rl_")}))
    dec = ev("(async () => { const p = new ENOS.editSfx.Player(new OfflineAudioContext(2, 44100, 44100)); await p.load(); return Object.keys(p.bufs).filter((k) => /^(rl|lol)_/.test(k) && p.bufs[k]).length; })()")
    check(dec == 27, "les 27 sons des packs se décodent (Web Audio) : %d" % dec)
    ids = ev("""ENOS.packEdit.sfx([{ impact: 1, n: 1, color: 'w', san: 'O-O', piece: 'k' }, { impact: 2, n: 2, color: 'b', san: 'Qxd2+', piece: 'q', captured: 'p', check: true },
      { impact: 3, n: 3, color: 'w', san: 'Kxd2', piece: 'k', captured: 'q' }, { impact: 4, n: 4, color: 'b', san: 'Rxa1', piece: 'r', captured: 'r' }], 'rocket').map((x) => x.id)""")
    r = ev(JS, [G, [], 3])
    check("rl_demolition" in ids and "rl_boost" in ids and "rl_sauvetage" in ids, "dame prise = démolition, roque = boost, sortie d'échec = « What a save! » (%s)" % sorted({x for x in ids if x.startswith("rl_")}))
    px = ev("""async () => { const cv = document.createElement('canvas'); cv.width = 540; cv.height = 960; const R = new ENOS.editRender.Renderer(cv, window._tl, { rec: window._rec }); await R.load();
      R.draw(window._tl.events.find((e) => e.from && e.kind !== 'ff').impact + 0.4); const d = cv.getContext('2d').getImageData(0, 0, 540, 960).data; let g = 0;
      for (let i = 0; i < d.length; i += 16) if (d[i + 1] > d[i] + 25 && d[i + 1] > d[i + 2] + 10) g++;
      return { pack: R.pack, board: !!R.packBoard, green: g / (d.length / 16), png: cv.toDataURL('image/png').length }; }""")
    check(px["pack"] == "rocket" and px["board"] and px["green"] > 0.02, "rendu : pièces et terrain de foot du pack (vert %.0f %%), canvas exportable" % (px["green"] * 100))
    shot = ev("""async () => { const cv = document.createElement('canvas'); cv.width = 540; cv.height = 960; const R = new ENOS.editRender.Renderer(cv, window._tl, { rec: window._rec }); await R.load();
      R.draw(window._tl.events.filter((e) => e.from && e.kind !== 'ff')[6].impact + 0.5); return cv.toDataURL('image/png'); }""")
    import base64
    open(OUT + "edit_pack_rl.png", "wb").write(base64.b64decode(shot.split(",")[1]))

    # ---- League of Legends : annonces de prises
    ev("ENOS.settings.set('chess.skin', 'lol')")
    r = ev(JS, [G, [], 4])
    ids = r.get("sfx", [])
    check("lol_first_blood" in ids and ids.count("lol_first_blood") == 1 and any(x in ids for x in ("lol_double", "lol_e_double", "lol_legendary")), "League of Legends : first blood (une fois), séries / legendary : %s" % sorted({x for x in ids if x.startswith("lol_")}))
    shot = ev("""async () => { const cv = document.createElement('canvas'); cv.width = 540; cv.height = 960; const R = new ENOS.editRender.Renderer(cv, window._tl, { rec: window._rec }); await R.load();
      R.draw(window._tl.events.filter((e) => e.from && e.kind !== 'ff')[6].impact + 0.5); return [R.pack, cv.toDataURL('image/png')]; }""")
    check(shot[0] == "lol", "rendu League of Legends : pièces et terrain du pack")
    open(OUT + "edit_pack_lol.png", "wb").write(base64.b64decode(shot[1].split(",")[1]))

    # ---- sons du pack coupés ; offre publique
    ev("ENOS.settings.set('pack.sound', false)")
    r = ev(JS, [G2, [], 5])
    check(not [x for x in r["sfx"] if x.startswith(("rl_", "lol_"))], "« Sons du pack » coupé : la vidéo n'en a pas")
    ev("ENOS.settings.set('pack.sound', true); ENOS.plans.simulate('eto_free')")
    check(ev("ENOS.packEdit.id()") == "", "offre publique : aucun pack dans les edits")
    ev("ENOS.plans.simulate(''); ENOS.settings.set('chess.skin', 'classic')")
    check(not errs, "aucune erreur JavaScript : %s" % errs[:3])
    b.close()

print("\nTOUT OK" if not BAD else "\n%d échec(s)" % len(BAD))
