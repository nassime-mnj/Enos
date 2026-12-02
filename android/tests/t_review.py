"""Bilan de la partie (coups des deux camps, classement estimé, phases, brillants possibles, coup par coup commenté avec ce que le coup permet),
voix et roasts d'E.N.O.S. (phrases enregistrées, sans répétition), et E.N.O.S. qui passe la tête par le bord de l'écran quand le joueur gaffe."""
from mobile_common import *
errs = []
SH = (os.environ.get("SHOTS") or "/tmp") + "/"
SEED = """(() => {
  const sans = ['e4','e5','Nf3','d6','Bc4','Bg4','Nc3','g6','h3','Bxf3','Qxf3','Nf6','d3','Bg7','Bg5','O-O','Qf5','gxf5','exf5','Nc6','O-O','Nd4','Rae1','c6'];
  const ev = [30,30,35,45,50,60,60,250,60,60,60,60,50,50,50,50,-850,-850,-860,-860,-870,-880,-890,-900];
  const bad = { 7: ['mistake', 190, 'Nf6'], 8: ['mistake', 190, 'Nxe5'], 16: ['blunder', 900, 'O-O'] }, book = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 };
  const ch = new Chess(), mv = []; sans.forEach((san, i) => { const m = ch.move(san); if (!m) throw new Error('coup illégal ' + san); const b = bad[i] || [book[i] ? 'book' : i % 5 === 0 ? 'best' : 'good', book[i] ? 0 : 6, '']; mv.push([m.from + m.to + (m.promotion || ''), m.san, b[0], b[1], ev[i], b[2]]); });
  const rec = { t: Date.now(), id: 'rv1', title: 'Test', me: 'w', pw: 'Toi', pb: 'Nasko', result: 'Abandon · les Noirs gagnent', plies: mv.length, acc: 70, brill: 0, mv, pgn: ch.pgn(), ch: [], pk: ['', ''], tc: '' };
  window.ENOS.settings.set('defi.hist', [rec]); window.ENOS.settings.set('review.bags', {}); window.ENOS.settings.set('review.voice', 'rec'); window.ENOS.settings.set('review.roast', true); window.ENOS.settings.set('review.peek', true);
  window.__v = []; const A0 = window.Audio; window.Audio = function (src) { window.__v.push(String(src).slice(0, 5)); const a = new A0(src); a.play = () => { setTimeout(() => a.dispatchEvent(new Event('ended')), 250); return Promise.resolve(); }; return a; };
  return mv.length; })()"""
with sync_playwright() as pw:
    kw = {"executable_path": os.environ.get("CHROMIUM") or "/opt/pw-browsers/chromium"}
    b = pw.chromium.launch(args=["--no-sandbox"], **kw); ctx = b.new_context(viewport={"width": 360, "height": 756})
    pg = open_app(ctx, errs); check(pg.evaluate(SEED) == 24, "partie de test enregistrée (24 demi-coups : un brillant manqué, une dame offerte)")
    L = pg.evaluate("Object.values(window.ENOS_REVIEW_LINES).flat()"); V = pg.evaluate("window.ENOS_VOICE.enos")
    check(len(L) >= 200 and len(set(L)) == len(L) and all(x in V for x in L), "répertoire d'E.N.O.S. : %d phrases, toutes enregistrées, aucun doublon" % len(L))
    open_tool(pg, "defis"); A = "document.querySelector('#tool-defis .suite-body')._api"
    check(pg.locator("#df-hist [data-bilan]").count() == 1, "historique : bouton BILAN")
    pg.click("#df-hist [data-bilan]"); pg.wait_for_selector("#gr-ov.on .gr-row.big")
    R = lambda s: pg.evaluate("(s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }", s)
    t = pg.inner_text("#gr-ov")
    check("Précision" in t and "Classement estimé" in t and "Toi" in t and "Nasko" in t, "résumé : précision et classement estimé des deux camps")
    rows = pg.evaluate("[...document.querySelectorAll('#gr-ov .gr-row[data-k]')].map((r) => [r.dataset.k, +r.children[1].textContent, +r.children[3].textContent])")
    d = {r[0]: r[1:] for r in rows}
    check(d["blunder"] == [1, 0] and d["mistake"] == [1, 1] and d["book"] == [3, 2] and sum(x[0] for x in d.values()) == 12 and sum(x[1] for x in d.values()) == 12, "coups des DEUX camps par catégorie : %s" % rows)
    boxes = pg.evaluate("[...document.querySelectorAll('#gr-ov .gr-box')].map((x) => x.textContent)")
    check(len(boxes) == 4 and all(x != "—" for x in boxes) and 100 <= int(boxes[2]) <= 3200 and int(boxes[3]) > int(boxes[2]), "précision et Elo estimé : %s" % boxes)
    check(pg.locator("#gr-ov .gr-row.ph").count() == 3, "niveau par phase (ouverture, milieu, finale)")
    pg.wait_for_selector("#gr-missed .gr-miss")
    check("Cxe5" in pg.inner_text("#gr-missed") and "Coup 5" in pg.inner_text("#gr-missed"), "coup brillant possible repéré : %s" % pg.inner_text("#gr-missed .gr-miss").replace("\\n", " "))
    pg.wait_for_function("document.querySelectorAll('#gr-bub p').length >= 4", timeout=20000)
    rec = pg.evaluate("[...document.querySelectorAll('#gr-bub p')].map((p) => p.textContent)")
    check(len(rec) >= 4 and all(x in L for x in rec), "récapitulatif d'E.N.O.S. : %s" % " / ".join(rec)[:200])
    check(pg.evaluate("window.__v.filter((x) => x === 'blob:').length") >= 3, "le récapitulatif est DIT (voix enregistrée)")
    check(R("#gr-ov .gr-foot")[1] + R("#gr-ov .gr-foot")[3] <= 756 and pg.evaluate("document.querySelector('#gr-ov').scrollWidth") <= 360, "tout tient en largeur, le bouton « Démarrer le bilan » reste visible")
    pg.screenshot(path=SH + "rev_1_resume.png")
    pg.evaluate("document.querySelector('#gr-ov .gr-scroll').scrollTop = 9999"); pg.wait_for_timeout(200); pg.screenshot(path=SH + "rev_2_resume_bas.png")
    # ---------------------------------------------------------------- coup par coup
    pg.click("#gr-start"); pg.wait_for_selector("#gr-board .cb-pc img")
    bd, ft = R("#gr-board"), R("#gr-ov .gr-foot")
    check(bd[0] == 0 and bd[2] == 360 and ft[1] + ft[3] <= 756, "coup par coup : plateau bord à bord (%s px), boutons visibles" % bd[2])
    check(R("#gr-bub")[3] >= 150, "la bulle du coach profite de la hauteur libre (%s px)" % R("#gr-bub")[3])
    check("théorie" in pg.inner_text("#gr-bub").lower() and "1 / 24" in pg.inner_text("#gr-step"), "coup 1 : « %s »" % pg.inner_text("#gr-bub").replace("\\n", " ")[:70])
    for _ in range(8): pg.click("#gr-next"); pg.wait_for_timeout(120)
    pg.wait_for_function("document.querySelector('#gr-bub').textContent.includes('permet')", timeout=15000)
    t = pg.inner_text("#gr-bub")
    check("Il fallait" in t and "Cxe5" in t and "Brillant possible" in t and pg.locator("#gr-bub .gr-say").count() == 1, "coup 5 (h3) : roast, ce que ça permet, le coup qu'il fallait, le brillant possible : « %s »" % t.replace("\\n", " ")[:230])
    pg.screenshot(path=SH + "rev_3_coup.png")
    pg.click("#gr-best"); pg.wait_for_timeout(250)
    check(pg.evaluate("document.querySelectorAll('#gr-board .cb-ar > *').length") >= 2, "MEILLEUR : la position d'avant avec le coup joué et le meilleur coup en flèches")
    pg.evaluate("document.querySelector('#gr-moves [data-i=\"16\"]').click()")
    pg.wait_for_function("document.querySelector('#gr-bub').textContent.includes('permet')", timeout=15000)
    t = pg.inner_text("#gr-bub")
    check("gaffe" in t.lower() and "tu perds la dame." in t and "gxf5" in t, "coup 9 (Df5 ??) : ce que la gaffe permet et ce qu'elle coûte : « %s »" % t.replace("\\n", " ")[:200])
    said = pg.inner_text("#gr-bub .gr-say").strip("« »\\n ")
    check(said in pg.evaluate("window.ENOS_REVIEW_LINES.roast_blunder"), "roast d'E.N.O.S. sur la gaffe : « %s »" % said)
    pg.screenshot(path=SH + "rev_4_gaffe.png")
    pg.click("#gr-next"); pg.wait_for_timeout(300)
    check("meilleur coup" in pg.inner_text("#gr-bub") or "bon coup" in pg.inner_text("#gr-bub"), "coup adverse commenté aussi : « %s »" % pg.inner_text("#gr-bub").replace("\\n", " ")[:90])
    pg.evaluate("document.querySelector('#gr-moves [data-i=\"23\"]').click()"); pg.click("#gr-next"); pg.wait_for_selector("#gr-start")
    check(pg.evaluate("[...document.querySelectorAll('#gr-bub p')].pop().textContent") in pg.evaluate("window.ENOS_REVIEW_LINES.review_end"), "fin du bilan : retour au résumé, mot de la fin")
    # sans les roasts : texte neutre, aucune voix
    n0 = pg.evaluate("window.__v.length"); pg.evaluate("window.ENOS.gameReview.close(); window.ENOS.settings.set('review.roast', false)")
    pg.wait_for_selector("#gr-ov", state="detached")
    pg.click("#df-hist [data-bilan]"); pg.wait_for_selector("#gr-ov.on #gr-bub p"); pg.wait_for_timeout(1500)
    check("Précision" in pg.inner_text("#gr-bub") and pg.evaluate("window.__v.length") == n0, "roasts coupés dans les réglages : bilan neutre, sans voix")
    pg.evaluate("window.ENOS.gameReview.close(); window.ENOS.settings.set('review.roast', true)")
    # sans répétition : 36 tirages = les 36 phrases
    pg.evaluate("window.ENOS.settings.set('review.bags', {})")
    N = pg.evaluate("window.ENOS_REVIEW_LINES.roast_blunder.length")
    seen = pg.evaluate("Array.from({ length: %d }, () => window.ENOS.enosVoice.pick('roast_blunder'))" % (N + 1)); again = seen.pop()
    check(N >= 40 and len(set(seen)) == N and again != seen[-1], "roasts sans répétition : %d tirages, %d phrases différentes, et le suivant n'est pas le dernier" % (N, N))
    short = pg.evaluate("Object.values(window.ENOS_REVIEW_LINES).flat().map((x) => x.length)")
    check(sum(short) / len(short) <= 40, "ton sec : %.0f caractères par phrase en moyenne" % (sum(short) / len(short)))

    # ---------------------------------------------------------------- en partie : E.N.O.S. vient voir la gaffe
    pg.evaluate(A + ".launch('nasko', {color: 'w'})"); pg.wait_for_selector("#df-board .cb-pc img"); pg.wait_for_timeout(1500)
    mine = lambda: pg.wait_for_function("(() => { const g = %s.g; return g && !g.busy && g.ch.turn() === 'w' && !g.over; })()" % A, timeout=40000)
    tap = lambda u: (pg.click('#df-board [data-sq="%s"]' % u[:2]), pg.wait_for_timeout(120), pg.click('#df-board [data-sq="%s"]' % u[2:4]))
    mine(); tap("e2e4"); pg.wait_for_timeout(600); mine()
    q1 = pg.evaluate("(() => { const c = new Chess(%s.g.fen), ms = c.moves({ verbose: true }).filter((m) => m.piece === 'q'); const far = ms.find((m) => m.to === 'h5') || ms.find((m) => m.to === 'g4') || ms.find((m) => m.to === 'f3') || ms[0]; return far ? far.from + far.to : ''; })()" % A)
    tap(q1); pg.wait_for_timeout(600); mine()
    # un coup de dame qui la laisse en prise sans reprise possible
    hang = pg.evaluate("""(() => { const fen = %s.g.fen, c = new Chess(fen), L = window.ENOS.coachLib; for (const m of c.moves({ verbose: true }).filter((m) => m.piece === 'q' && !m.captured)) { const d = new Chess(fen); d.move(m); const h = L.hanging(d, m.to); if (h && h.piece === 'q' && h.net >= 8 && !d.in_check()) return m.from + m.to; } return ''; })()""" % A)
    check(len(hang) == 4, "position préparée : un coup de dame qui la laisse en prise (%s)" % hang)
    v0 = pg.evaluate("window.__v.length"); tap(hang)
    pg.wait_for_selector("#enos-peek.in", timeout=30000)
    check(not pg.evaluate("/gaffe/i.test(document.querySelector('#df-judge').textContent) && !document.querySelector('#df-judge').hidden"), "silence : le verdict n'est pas encore affiché quand E.N.O.S. arrive")
    pg.wait_for_timeout(600); pk = R("#enos-peek")
    check(pk[0] + pk[2] > 360 and pk[0] > 150, "il passe la tête par le bord DROIT de l'écran (x = %s)" % pk[0])
    pg.wait_for_selector("#df-board .sq.peeked", timeout=5000); check(True, "il regarde la case de la gaffe (%s)" % pg.evaluate("document.querySelector('#df-board .sq.peeked').dataset.sq"))
    ov = pg.evaluate("(() => { const a = document.querySelector('#enos-peek .peek-av').getBoundingClientRect(), q = document.querySelector('#df-board .sq.peeked').getBoundingClientRect(); return !(a.left >= q.right || a.right <= q.left || a.top >= q.bottom - 6 || a.bottom <= q.top + 6); })()")
    check(not ov, "il ne cache pas la case qu'il regarde")
    pg.screenshot(path=SH + "peek_1_regard.png")
    pg.wait_for_selector("#enos-peek.talk .peek-bub:not([hidden])", timeout=8000)
    line = pg.inner_text("#enos-peek .peek-bub b")
    check(line in pg.evaluate("window.ENOS_REVIEW_LINES.roast_hang_q"), "roast précis sur la dame laissée en prise : « %s »" % line)
    check("dame" in pg.inner_text("#enos-peek .peek-bub small") and "en prise" in pg.inner_text("#enos-peek .peek-bub small") and pg.inner_text("#enos-peek .peek-bub small").startswith("D"), "détail de la gaffe : « %s »" % pg.inner_text("#enos-peek .peek-bub small"))
    check(pg.evaluate("/gaffe/i.test(document.querySelector('#df-judge').textContent)"), "le verdict tombe quand il parle")
    check(pg.evaluate("window.__v.length") > v0, "le roast est dit avec sa voix")
    pg.screenshot(path=SH + "peek_2_roast.png")
    pg.wait_for_selector("#sheet:not([hidden])", timeout=15000)
    check("Gaffe catastrophique" in pg.inner_text("#sheet") and pg.locator("#enos-peek.in").count() == 0, "il repart, puis la feuille « Gaffe catastrophique » s'ouvre")
    check(pg.evaluate("document.querySelector('#pager').scrollLeft") == 0 and R("#df-board")[0] == 0, "la page n'est jamais décalée")
    pg.locator("#sheet .opt", has_text="CONTINUER").click(); pg.wait_for_timeout(400)
    # pat offert : son roast dédié (appel direct : la position est longue à provoquer)
    pg.evaluate("(() => { window.__pk = window.ENOS.enosPeek.run({ board: document.querySelector('#df-board'), sq: 'e8', kind: 'stalemate', detail: 'Le roi adverse n a plus aucun coup.' }); })()")
    pg.wait_for_selector("#enos-peek.talk .peek-bub:not([hidden])", timeout=10000)
    check(pg.inner_text("#enos-peek .peek-bub b") in pg.evaluate("window.ENOS_REVIEW_LINES.roast_stalemate"), "pat : « %s »" % pg.inner_text("#enos-peek .peek-bub b"))
    pg.wait_for_selector("#enos-peek", state="detached", timeout=12000)
    # voix en direct : une phrase sans enregistrement est générée UNE fois, puis reprise depuis l'appareil
    r = pg.evaluate("""(async () => { const E = window.ENOS, N = E.native; let calls = 0; const has0 = N.vault.has; N.vault.has = (k) => k === 'eleven_enos' || has0(k); E.settings.set('voice_enos', 'voixtest'); E.settings.set('review.voice', 'live'); await E.enosVoice.cacheClear();
      N.fetch = async (o) => { calls++; window.__tts = o; return { status: 200, bytes: new Uint8Array(2000).fill(7) }; };
      const t = 'Df5 : gaffe. Ce que ça permet : gxf5, tu perds la dame.'; await E.enosVoice.say(t, { live: true }); const c1 = calls; await E.enosVoice.say(t, { live: true }); const c2 = calls;
      await E.enosVoice.say('Comme prévu.', { live: true }); const c3 = calls; E.settings.set('review.voice', 'off'); const off = await E.enosVoice.say(t, { live: true });
      E.settings.set('review.voice', 'rec'); const rec = await E.enosVoice.say(t, { live: true }); return [c1, c2, c3, off, rec, await E.enosVoice.cacheCount(), window.__tts.provider, window.__tts.path]; })()""")
    check(r[0] == 1 and r[1] == 1 and r[2] == 1 and r[5] == 1, "voix en direct : 1 génération pour la phrase, 0 à la répétition (gardée sur l'appareil), 0 pour une phrase déjà enregistrée : %s" % r[:3])
    check(r[3] is False and r[4] is False and r[6] == "eleven_enos" and "/v1/text-to-speech/voixtest" in r[7], "« muet » ne dit rien ; « phrases enregistrées » ne génère jamais ; l'appel passe par la clé E.N.O.S. de l'application")
    # réglages
    pg.evaluate("window.ENOS.settingsUi.open()"); pg.wait_for_selector("#st-rv-voice")
    check(pg.locator("#st-rv-voice option").count() == 3 and pg.locator("#st-rv-roast").count() == 1 and pg.locator("#st-rv-peek").count() == 1, "Réglages : choix de la voix du bilan, roasts, apparition d'E.N.O.S.")
    pg.select_option("#st-rv-voice", "off"); pg.click("#st-save"); pg.wait_for_timeout(300)
    check(pg.evaluate("window.ENOS.settings.get('review.voice')") == "off" and pg.evaluate("window.ENOS.enosVoice.mode()") == "off", "le choix est enregistré")
    # réglage coupé : plus d'apparition
    pg.evaluate("window.ENOS.settings.set('review.peek', false)"); check(not pg.evaluate("window.ENOS.enosVoice.peekOn()"), "réglage : l'apparition d'E.N.O.S. peut être coupée")
    check(not errs, "aucune erreur JS : %s" % errs)
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
