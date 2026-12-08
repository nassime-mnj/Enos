"""ETO compagnon des parties (1.163, réglage « chess.host » = eto) : il donne le BILAN avec ses phrases (js/eto_review_lines.js) et sa voix,
vient voir les GAFFES à la place d'E.N.O.S., et habille les parties du thème ETO NÉON (noir, cyan, bleu ; plateau noir et bleu).
Serveur statique : python -m http.server 8802 --bind 127.0.0.1 dans android/assets/mobile."""
from mobile_common import *
import mobile_common
if os.environ.get("MOBILE_FILE"):                                   # sans serveur (PC Windows où Chromium n'atteint pas 127.0.0.1) : l'application en file://, comme dans le WebView
    mobile_common.URL = "file:///" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "mobile", "index.html")).replace(os.sep, "/")
errs = []


def shot(n):
    try:
        pg.screenshot(path=SH + n, timeout=10000)
    except Exception:                                           # capture facultative (rendu logiciel lent)
        print("     (capture " + n + " impossible)")


SH = (os.environ.get("SHOTS") or os.environ.get("TEMP") or "/tmp") + "/"
SEED = """(() => {
  const sans = ['e4','e5','Nf3','d6','Bc4','Bg4','Nc3','g6','h3','Bxf3','Qxf3','Nf6','d3','Bg7','Bg5','O-O','Qf5','gxf5','exf5','Nc6','O-O','Nd4','Rae1','c6'];
  const ev = [30,30,35,45,50,60,60,250,60,60,60,60,50,50,50,50,-850,-850,-860,-860,-870,-880,-890,-900];
  const bad = { 7: ['mistake', 190, 'Nf6'], 8: ['mistake', 190, 'Nxe5'], 16: ['blunder', 900, 'O-O'] }, book = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 };
  const ch = new Chess(), mv = []; sans.forEach((san, i) => { const m = ch.move(san); const b = bad[i] || [book[i] ? 'book' : i % 5 === 0 ? 'best' : 'good', book[i] ? 0 : 6, '']; mv.push([m.from + m.to + (m.promotion || ''), m.san, b[0], b[1], ev[i], b[2]]); });
  const rec = { t: Date.now(), id: 'rv1', title: 'Test', me: 'w', pw: 'Toi', pb: 'Nasko', result: 'Abandon · les Noirs gagnent', plies: mv.length, acc: 70, brill: 0, mv, pgn: ch.pgn(), ch: [], pk: ['', ''], tc: '' };
  const S = window.ENOS.settings; S.set('defi.hist', [rec]); S.set('review.voice', 'rec'); S.set('review.roast', true); S.set('review.peek', true); S.set('chess.host', 'eto');
  window.__v = []; const A0 = window.Audio; window.Audio = function (src) { window.__v.push(String(src).slice(0, 5)); const a = new A0(src); a.play = () => { setTimeout(() => a.dispatchEvent(new Event('ended')), 200); return Promise.resolve(); }; return a; };
  return mv.length; })()"""
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs); check(pg.evaluate(SEED) == 24, "partie de test enregistrée, compagnon = ETO")
    # rendu logiciel du navigateur de test : les faisceaux et la grille animés du fond (ETO, ciel comme néon) le saturent ; le téléphone a un GPU
    pg.add_style_tag(content="html.etotheme #app::before,html.etotheme #app::after{animation:none!important;display:none!important}")
    L = pg.evaluate("window.ETO_REVIEW_LINES"); EN = pg.evaluate("window.ENOS_REVIEW_LINES")
    flat = [x for v in L.values() for x in v]
    need = [k for k in EN if k != "roast_grin"]
    check(all(k in L and L[k] for k in need), "ETO a une phrase pour chaque moment du bilan et des gaffes (%d catégories)" % len(need))
    check(not set(flat) & set(x for v in EN.values() for x in v), "aucune phrase d'E.N.O.S. dans la bouche d'ETO")
    bad = [x for x in flat if any(w in x.lower() for w in ("dieu", "miracle", "enfer", "prière", "zen", "respire"))]
    check(not bad, "ton : ni religion, ni « zen » (%s)" % bad)
    V = pg.evaluate("window.ENOS_VOICE.eto")
    rec = [x for x in set(flat) if x in V]
    print("     voix : %d / %d phrases d'ETO enregistrées" % (len(rec), len(set(flat))))
    if os.environ.get("ETO_VOICE_DONE"):
        check(len(rec) == len(set(flat)), "toutes les phrases du bilan d'ETO sont enregistrées")
    check(pg.evaluate("window.ENOS.enosVoice.host()") == "eto", "réglage « chess.host » lu : ETO")
    check(pg.evaluate("window.ENOS.enosVoice.pick('roast_blunder')") in L["roast_blunder"], "tirage dans le répertoire d'ETO")
    aw = pg.evaluate("window.ENOS_AWAKE_LINES && window.ENOS_AWAKE_LINES.aw_back ? window.ENOS_AWAKE_LINES.aw_back : []")
    if aw:
        check(pg.evaluate("window.ENOS.enosVoice.pick('aw_back')") in aw, "la prise de conscience reste à E.N.O.S.")

    # ---------------------------------------------------------------- bilan donné par ETO
    open_tool(pg, "defis"); A = "document.querySelector('#tool-defis .suite-body')._api"
    pg.click("#df-hist [data-bilan]"); pg.wait_for_selector("#gr-ov.on .gr-row.big")
    check(pg.locator("#gr-ov.eto").count() == 1, "le bilan prend les couleurs d'ETO (néon cyan / bleu)")
    check(pg.evaluate("(() => { const c = document.querySelector('#gr-ov .gr-av'); return c && (c.dataset.bot === 'eto' || /eto/.test(c.getAttribute('src') || '')); })()"), "portrait d'ETO dans le bilan")
    pg.wait_for_function("document.querySelectorAll('#gr-bub p').length >= 4", timeout=20000)
    said = pg.evaluate("[...document.querySelectorAll('#gr-bub p')].map((p) => p.textContent)")
    check(all(x in flat for x in said), "récapitulatif d'ETO : %s" % " / ".join(said)[:220])
    check(pg.evaluate("getComputedStyle(document.querySelector('#gr-ov .gr-bub')).borderTopColor") == "rgb(0, 229, 255)", "bulle néon cyan")
    shot("eto_1_bilan.png")
    pg.click("#gr-start"); pg.wait_for_selector("#gr-board .cb-pc img")
    pg.evaluate("document.querySelector('#gr-moves [data-i=\"16\"]').click()")
    pg.wait_for_function("document.querySelector('#gr-bub .gr-say')", timeout=15000)
    s2 = pg.inner_text("#gr-bub .gr-say").strip("« »\n ")
    check(s2 in L["roast_blunder"] + L["roast_mate_allowed"], "leçon d'ETO sur la gaffe : « %s »" % s2)
    shot("eto_2_coup.png")
    pg.evaluate("window.ENOS.gameReview.close()"); pg.wait_for_selector("#gr-ov", state="detached")

    # ---------------------------------------------------------------- en partie : thème néon + ETO vient voir la gaffe
    pg.evaluate(A + ".launch('nasko', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(1500)
    cls = pg.evaluate("document.documentElement.className")
    check("etotheme" in cls and "etoneon" in cls, "partie contre Nasko : thème ETO néon posé (%s)" % cls)
    bg = pg.evaluate("[getComputedStyle(document.querySelector('#df-board .sq.l')).backgroundImage, getComputedStyle(document.querySelector('#df-board .sq.d')).backgroundImage]")
    check("63, 111, 158" in bg[0] and "11, 26, 51" in bg[1], "plateau noir et bleu")
    check(pg.locator("#eto-mind").count() == 0, "pas de « pensée d'ETO » : il ne joue pas cette partie")
    shot("eto_3_neon.png")
    mine = lambda: pg.wait_for_function("(() => { const g = %s.g; return g && !g.busy && g.ch.turn() === 'w' && !g.over; })()" % A, timeout=40000)
    tap = lambda u: (pg.click('#df-board [data-sq="%s"]' % u[:2]), pg.wait_for_timeout(120), pg.click('#df-board [data-sq="%s"]' % u[2:4]))
    mine(); tap("e2e4"); pg.wait_for_timeout(600); mine()
    q1 = pg.evaluate("(() => { const c = new Chess(%s.g.fen), ms = c.moves({ verbose: true }).filter((m) => m.piece === 'q'); const far = ms.find((m) => m.to === 'h5') || ms.find((m) => m.to === 'g4') || ms.find((m) => m.to === 'f3') || ms[0]; return far ? far.from + far.to : ''; })()" % A)
    tap(q1); pg.wait_for_timeout(600); mine()
    hang = pg.evaluate("""(() => { const fen = %s.g.fen, c = new Chess(fen), L = window.ENOS.coachLib; for (const m of c.moves({ verbose: true }).filter((m) => m.piece === 'q' && !m.captured)) { const d = new Chess(fen); d.move(m); const h = L.hanging(d, m.to); if (h && h.piece === 'q' && h.net >= 8 && !d.in_check()) return m.from + m.to; } return ''; })()""" % A)
    check(len(hang) == 4, "position préparée : la dame laissée en prise (%s)" % hang)
    # relevé DANS la page (le moteur occupe le navigateur : un relevé depuis Python arriverait après son départ)
    pg.evaluate("""window.__pk = { cls: '', lines: [], cyan: false }; window.__pkI = setInterval(() => { const p = document.querySelector('#enos-peek'); if (!p) return; window.__pk.cls = p.className;
      const t = p.querySelector('.peek-bub:not([hidden]) b'); if (t && t.textContent && !window.__pk.lines.includes(t.textContent)) window.__pk.lines.push(t.textContent);
      if (document.querySelector('#df-board .sq.peeked.eto')) window.__pk.cyan = true; }, 40)""")
    tap(hang)
    pg.wait_for_selector("#sheet:not([hidden])", timeout=60000)
    pk = pg.evaluate("clearInterval(window.__pkI), window.__pk")
    check("eto" in pk["cls"].split(), "c'est ETO qui passe la tête par le bord (%s)" % pk["cls"])
    check(pk["lines"] and all(x in L["roast_hang_q"] + L["peek_in"] for x in pk["lines"]), "ETO sur la dame en prise : %s" % pk["lines"])
    check(pk["cyan"], "case regardée en cyan")
    pg.locator("#sheet .opt", has_text="CONTINUER").click(); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#df-back') && document.querySelector('#df-back').click()"); pg.wait_for_timeout(600)

    # ---------------------------------------------------------------- réglages : ciel, thème coupé, retour à E.N.O.S.
    pg.evaluate("window.ENOS.settings.set('eto.skin', 'ciel')"); pg.evaluate(A + ".launch('nasko', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(800)
    cls = pg.evaluate("document.documentElement.className")
    check("etotheme" in cls and "etoneon" not in cls, "thème « ciel » : l'ancien thème blanc et azur")
    pg.evaluate("window.ENOS.settings.set('eto.hostTheme', false)"); pg.evaluate(A + ".launch('nasko', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(800)
    check("etotheme" not in pg.evaluate("document.documentElement.className"), "thème sur toutes les parties coupé : plateau normal")
    # feuille de lancement (seul accès sur PC : pas de page Réglages) : compagnon et thème d'ETO
    pg.evaluate(A + ".setup('nasko')"); pg.wait_for_selector("#sheet:not([hidden]) #su-skin")
    pg.select_option("#su-host", "eto"); pg.select_option("#su-skin", "neon"); pg.locator("#sheet .opt", has_text="COMMENCER").click()
    pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(800)
    check(pg.evaluate("[window.ENOS.settings.get('chess.host'), window.ENOS.settings.get('eto.skin'), window.ENOS.settings.get('eto.hostTheme'), document.documentElement.classList.contains('etoneon')]") == ["eto", "neon", True, True],
          "feuille de lancement : compagnon ETO + thème néon choisis et appliqués")
    pg.evaluate("window.ENOS.settings.set('chess.host', 'enos')")
    check(pg.evaluate("window.ENOS.enosVoice.host()") == "enos" and pg.evaluate("window.ENOS.enosVoice.pick('roast_blunder')") in EN["roast_blunder"], "compagnon remis à E.N.O.S. : ses roasts reviennent")
    check(not errs, "aucune erreur JavaScript %s" % errs[:3])
    b.close()
print("ÉCHECS : %d" % len(BAD) if BAD else "TOUT OK")
