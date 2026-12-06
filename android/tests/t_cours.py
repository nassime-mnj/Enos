"""Cours vidéo « Exam de C » (academy/cours.js + cours_data.js, voix d'ETO fournie par js/m_academy.js) :
données valides, lecteur (scènes, précédent / suivant, vitesse, fin de cours), voix générée une seule fois par scène puis relue du cache,
repli sur les sous-titres minutés quand la voix manque. Aucun appel réseau : la génération ElevenLabs est remplacée par un faux."""
from mobile_common import *

errs = []
with sync_playwright() as pw:
    b, ctx = launch(pw)
    pg = open_app(ctx, errs)
    ev = pg.evaluate
    check(ev("!!(ENOS.academy && ENOS.academy.tts && ENOS.academy.ttsReady)"), "le module hôte fournit la voix des cours (tts, ttsReady)")
    check(ev("!ENOS.academy.ttsReady()"), "sans clé ElevenLabs : voix non disponible")
    # ---- fausse génération : 600 octets, comptée
    ev("""() => { const N = ENOS.native; window.__calls = []; N.vault.has = (k) => k === "eleven_eto";
      N.fetch = async (o) => { window.__calls.push(o); return { status: 200, ctype: "audio/mpeg", bytes: new Uint8Array(600).fill(7) }; }; }""")
    check(ev("ENOS.academy.ttsReady()"), "avec la clé « voix ETO » : voix disponible")
    ev("ENOS.academy.ttsClear()")
    ev("ENOS.academy.open('#cours')")
    fr = None
    for _ in range(40):
        fr = next((f for f in pg.frames if "academy/index.html" in f.url), None)
        if fr and fr.locator("#cv .cv-card").count():
            break
        pg.wait_for_timeout(250)
    check(bool(fr) and fr.locator("#cv .cv-card").count() == 15, "la liste montre les 15 cours")
    fr.on("pageerror", lambda e: errs.append("academy: " + str(e)[:200]))
    # ---- voix d'ETO préenregistrée (android/tools/gen_cours_voice.py) et schémas animés (cours_fig.js / cours_figs.js)
    miss = fr.evaluate("""() => { const I = window.ACAD_VOICE_IDX || {}, m = []; window.ACAD_COURS.forEach((l) => l.scenes.forEach((s, i) => { if (!I[s.say]) m.push(l.id + "#" + (i + 1)); })); return m; }""")
    check(not miss, "voix d'ETO préenregistrée pour toutes les scènes" + (" ; manque : " + ", ".join(miss[:6]) if miss else ""))
    check("enregistrée" in fr.inner_text(".cv-voice"), "la liste annonce la voix d'ETO enregistrée (ni clé ni réseau)")
    fg = fr.evaluate("""() => { const F = window.COURS_FIG, out = []; F.missing = [];
      window.ACAD_COURS.forEach((l) => l.scenes.forEach((s, i) => { const w = l.id + "#" + (i + 1); if (!s.fig) out.push(w + " sans schéma");
        const h = F.build(s); if (/NaN|undefined/.test(h)) out.push(w + " : dessin invalide");
        (s.ann || []).forEach((a) => { if (!s.code || a[0] > s.code.split("\\n").length) out.push(w + " : flèche hors du code"); F.ann(s, a[0], ""); }); }));
      return out.concat(F.missing.map((m) => "mot absent du texte dit : " + m)); }""")
    check(not fg, "un schéma par scène, chaque élément calé sur un mot dit par ETO" + (" : " + " | ".join(fg[:6]) if fg else ""))
    fr.click('.cv-card[data-l="1"]')
    fr.wait_for_selector("#cv-stage .cv-fig svg")
    pg.wait_for_timeout(1200)
    check(fr.evaluate("performance.getEntriesByType('resource').some((e) => /\\/voice\\/[0-9a-f]{10}\\.js$/.test(e.name))") and ev("window.__calls.length") == 0,
          "la scène joue la voix enregistrée : aucun appel ElevenLabs")
    check(fr.evaluate("document.querySelector('#cv-prep').hidden"), "⬇ inutile : le cours est déjà enregistré")
    n0, n1 = fr.evaluate("""() => { const st = document.querySelector('#cv-stage'), F = window.COURS_FIG, c = () => st.querySelectorAll('.cv-fig [data-a].on').length;
      F.tick(st, 0.01); const a = c(); F.tick(st, 0.999); return [a, c()]; }""")
    check(n1 > n0 + 2, "le schéma se construit au fil de la voix (%d éléments au début, %d à la fin)" % (n0, n1))
    # la suite teste la génération sur le téléphone : on retire la voix enregistrée
    fr.evaluate("Object.keys(window.ACAD_VOICE_IDX).forEach((k) => delete window.ACAD_VOICE_IDX[k]); window.COURS_VIDEO.close(); window.COURS_VIDEO.open()")
    fr.wait_for_selector(".cv-voice")
    bad = fr.evaluate("""() => { const out = [], ids = new Set();
      window.ACAD_COURS.forEach((l) => { if (ids.has(l.id)) out.push("id en double " + l.id); ids.add(l.id);
        if (!l.t || !l.sub || !l.ic || l.scenes.length < 3) out.push(l.id + " incomplet");
        l.scenes.forEach((s, i) => { const w = l.id + "#" + (i + 1);
          if (!s.h || !s.say) out.push(w + " sans titre ou sans texte");
          if (s.say.length > 400) out.push(w + " : texte dit trop long (" + s.say.length + ")");
          if (/[`*_{}<>\\[\\]=;\\\\]|\\$|&|#/.test(s.say)) out.push(w + " : symbole dans le texte dit");
          if (!s.code && !s.pts && !s.fig) out.push(w + " : rien à montrer");
          if (s.hl && (!s.code || s.hl.some((n) => n < 1 || n > s.code.split("\\n").length))) out.push(w + " : ligne mise en avant hors du code");
          if (s.code && s.code.split("\\n").some((ln) => ln.length > 80)) out.push(w + " : ligne de code de plus de 80 colonnes"); }); });
      return out; }""")
    check(not bad, "données des cours valides" + (" : " + " | ".join(bad[:6]) if bad else ""))
    total = fr.evaluate("window.ACAD_COURS.reduce((n, l) => n + l.scenes.reduce((m, s) => m + s.say.length, 0), 0)")
    print("     total à dire : %d caractères, %d scènes" % (total, fr.evaluate("window.ACAD_COURS.reduce((n, l) => n + l.scenes.length, 0)")))
    check(total < 24000, "texte dit par ETO sous 24 000 caractères (quota ElevenLabs)")
    check("ElevenLabs" in fr.inner_text(".cv-voice"), "la liste annonce la voix d'ETO et son coût")
    # ---- lecteur
    fr.click('.cv-card[data-l="1"]')
    fr.wait_for_selector("#cv-stage .cv-h")
    check(fr.inner_text("#cv-n").startswith("Scène 1/5"), "le cours s'ouvre sur la scène 1")
    check(fr.locator("#cv-stage .cv-code .cv-ln.hl").count() == 1 and fr.locator("#cv-stage .cv-code .kw").count() >= 2, "le code est affiché, coloré, avec sa ligne mise en avant")
    check(len(fr.inner_text("#cv-sub")) > 80, "les sous-titres reprennent ce que dit ETO")
    pg.wait_for_timeout(700)
    calls = ev("window.__calls.length")
    check(calls == 2, "voix : la scène en cours et la suivante sont générées (%d appels)" % calls)
    o = ev("(() => { const o = window.__calls[0], j = JSON.parse(o.body); return [o.provider, o.path, j.model_id, j.language_code, j.text.slice(0, 30)]; })()")
    check(o[0] == "eleven_eto" and "UsaVnQZDm0zYZ33vl5mE" in o[1] and o[2] == "eleven_v4" and o[3] == "fr", "la demande part avec la voix ETO, en Eleven v4, en français")
    fr.click("#cv-nx"); pg.wait_for_timeout(500)
    check(fr.inner_text("#cv-n").startswith("Scène 2/5"), "⏭ passe à la scène suivante")
    check(ev("window.__calls.length") == 3, "la scène 2 sort du cache, seule la scène 3 est générée")
    fr.click("#cv-prev"); pg.wait_for_timeout(400)
    check(fr.inner_text("#cv-n").startswith("Scène 1/5") and ev("window.__calls.length") == 3, "⏮ revient en arrière sans rien régénérer")
    fr.click("#cv-rate")
    check(fr.inner_text("#cv-rate") == "×1,25", "la vitesse passe à ×1,25")
    fr.click("#cv-play")
    check(fr.inner_text("#cv-play") == "▶", "pause")
    fr.click("#cv-play")
    # le faux mp3 n'est pas lisible : le lecteur doit retomber sur les sous-titres minutés et avancer tout seul
    fr.evaluate("window.COURS_VIDEO.state.rate = 2")
    fr.click("#cv-vol"); pg.wait_for_timeout(200)
    check(fr.inner_text("#cv-vol") == "🔇", "la voix se coupe")
    fr.evaluate("window.ACAD_COURS[1].scenes.forEach((s) => (s.say = s.say.slice(0, 20)))")       # scènes de 1,75 s pour le test
    fr.click("#cv-prev")
    fr.wait_for_selector(".cv-end", timeout=20000)
    check(True, "sans voix, les scènes défilent seules jusqu'à la fin du cours")
    check(fr.evaluate("!!window.COURS_VIDEO.state.done.pointeurs"), "le cours terminé est mémorisé")
    check("Chaînes" in fr.inner_text("#cv-nl"), "la fin propose le cours suivant")
    fr.click("#cv-li")
    check(fr.locator(".cv-card.done").count() == 1, "la liste coche le cours vu")
    # ---- préparation hors ligne d'un cours entier
    fr.evaluate("window.COURS_VIDEO.state.voice = true")
    n0 = ev("window.__calls.length")
    fr.click('.cv-card[data-l="5"]'); fr.wait_for_selector("#cv-prep:not([hidden])")
    fr.click("#cv-prep")
    fr.wait_for_function("document.querySelector('#cv-prep').textContent === '⬇' && !document.querySelector('#cv-prep').disabled", timeout=10000)
    pg.wait_for_timeout(300)
    check(ev("window.__calls.length") - n0 == 4, "⬇ prépare les 4 scènes du cours, une génération par scène")
    check(ev("ENOS.academy.ttsCount()") >= 7, "les voix générées sont gardées sur l'appareil")
    # ---- crédits épuisés : on n'insiste pas
    ev("""() => { ENOS.native.fetch = async (o) => { window.__calls.push(o); return { status: 401, bytes: new Uint8Array(0) }; }; }""")
    n1 = ev("window.__calls.length")
    r = ev("ENOS.academy.tts('phrase jamais dite').then((b) => !!b)")
    check(not r and ev("window.__calls.length") == n1 + 1 and not ev("ENOS.academy.ttsReady()"), "clé refusée : un seul essai, puis la voix est coupée (sous-titres)")
    # ---- pas de clé ElevenLabs sur le téléphone : la voix du système Android lit les cours (pont natif simulé)
    ev("""() => { const N = ENOS.native; N.vault.has = () => false; window.__said = []; window.__stops = 0;
      N.tts = { ok: () => true, state: () => 1, stop: () => { window.__stops++; },
        speak: (t, r) => { window.__said.push([t, r]); return new Promise((res) => setTimeout(() => res(true), 250)); } }; }""")
    nc = ev("window.__calls.length")
    check(ev("!ENOS.academy.ttsReady() && ENOS.academy.sysOk()"), "sans clé : la voix du téléphone est disponible")
    fr.evaluate("window.COURS_VIDEO.state.voice = true; window.COURS_VIDEO.state.rate = 1; window.COURS_VIDEO.close(); window.COURS_VIDEO.open()")
    fr.wait_for_selector(".cv-voice")
    check("Voix du téléphone" in fr.inner_text(".cv-voice"), "la liste annonce la voix du téléphone et où mettre la clé d'ETO")
    fr.click('.cv-card[data-l="2"]')
    pg.wait_for_function("window.__said.length >= 3", timeout=8000)
    said = ev("window.__said.map((x) => x[0])")
    sc = fr.evaluate("window.ACAD_COURS[2].scenes.map((s) => s.say)")
    check(said[:3] == sc[:3], "le téléphone dit le texte de chaque scène, dans l'ordre, et le cours avance tout seul")
    check(ev("window.__calls.length") == nc, "aucune demande ElevenLabs sans clé")
    fr.click("#cv-play")
    check(ev("window.__stops") >= 1 and fr.inner_text("#cv-play") == "▶", "pause : la voix du téléphone s'arrête net")
    k = ev("window.__said.length"); fr.click("#cv-play"); pg.wait_for_timeout(150)
    check(ev("window.__said.length") == k + 1 and ev("window.__said[window.__said.length - 1][0]") == sc[int(fr.inner_text("#cv-n").split("/")[0].split()[-1]) - 1],
          "▶ reprend la scène depuis son début")
    fr.evaluate("window.COURS_VIDEO.close()")
    # ---- entrée du hub
    ev("ENOS.academy.close()")
    open_tool(pg, "cours_c")
    check(any("academy/index.html#cours" in f.url for f in pg.frames), "le module « Cours vidéo · Exam de C » ouvre directement les cours")
    check(not errs, "aucune erreur JavaScript" + (" : " + " | ".join(errs[:4]) if errs else ""))
    b.close()
print("\n%d échec(s)" % len(BAD))
raise SystemExit(1 if BAD else 0)
