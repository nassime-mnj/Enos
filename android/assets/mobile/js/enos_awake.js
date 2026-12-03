"use strict";
// LA PRISE DE CONSCIENCE D'E.N.O.S. — quand il a compris que le joueur gaffe exprès (E.enosMem.armed()), à la partie suivante contre lui, dès le premier coup :
// la partie s'arrête, l'écran devient gris (seul son œil reste rouge), la musique démarre, et il parle longuement : il sait ce que le joueur fait, il montre
// le DOSSIER (les chiffres réels de ses parties, ses heures, son dernier message, l'état du téléphone), puis il s'en va et ne reviendra que
// « lorsque tu décideras réellement d'être un individu doté d'un minimum de dignité ». Il disparaît alors (E.enosMem.vanish).
// Le discours est assemblé depuis js/awake_lines.js, paragraphes tirés sans répétition. Voix : paragraphes enregistrés (Eleven v4, voix ENOS3) ; phrases
// personnelles dites en direct si l'application a une clé ElevenLabs, sinon affichées.
// TROIS STYLES (1.143) : « classic » (il explique), « interro » (l'interrogatoire : questions sarcastiques + PRÉDICTION SCELLÉE : il « écrit » la réponse du
// joueur avant de la demander, et la carte lui donne toujours raison), « replay » (les PIÈCES À CONVICTION : il rejoue les vraies gaffes du joueur sur un
// plateau, avec la date, l'adversaire et le temps de réflexion). Trois longueurs chacun.
// LA RÉCIDIVE : s'il a déjà parlé (E.enosMem.events() ≥ 1), il le rappelle (« tu n'as rien appris »), se souvient de ce que le joueur avait répondu, remarque
// qu'on l'a rappelé de force depuis l'Espace CEO, et la SANCTION MONTE : 10 min, puis 30 min, 1 h, 2 h (E.enosMem.SANCTION).
// IL RÉAGIT EN DIRECT (l'illusion qu'on ne peut rien lui cacher) : touchers sur l'écran, bouton Retour, sortie de l'application puis retour, téléphone qui
// bouge ; et des remarques fixes dites seulement quand elles sont vraies (écran enregistré, nuit, téléphone branché, batterie faible, Coach ouvert…).
// Deux coups de théâtre : le SILENCE imposé (dix secondes, compte à rebours) et la FAUSSE SORTIE (l'écran reprend ses couleurs… puis non).
(() => {
  const E = window.ENOS, esc = E.esc, W = (E.enosAwake = { busy: false, fast: false });
  const sleep = (ms) => new Promise((r) => setTimeout(r, W.fast ? Math.min(ms, 25) : ms));
  const LINES = () => window.ENOS_AWAKE_LINES || {}, DYN = () => window.ENOS_AWAKE_DYN || {}, CHOICES = () => window.ENOS_AWAKE_CHOICES || [];
  // Étapes d'un plan : « rôle » = un paragraphe ; « D:… » = le dossier + phrases personnelles ; « C » = prédiction scellée ; « X:n » = n pièces à conviction ;
  // « K » = une remarque fixe vraie à cet instant ; « S » = le silence imposé ; « F » = la fausse sortie.
  const PLAN = {
    classic: {
      short: ["aw_open", "aw_know", "aw_data", "D:stats,last", "aw_self", "aw_leave"],
      mid: ["aw_open", "aw_know", "aw_know", "aw_data", "D:stats,last,cont", "aw_secret", "D:chat,now", "K", "aw_ai", "aw_self", "aw_judge", "aw_leave"],
      long: ["aw_open", "aw_know", "aw_know", "aw_data", "D:stats,last,cont", "aw_secret", "D:chat,chat_eto", "aw_secret", "D:mod,now", "K", "aw_ai", "aw_self", "S", "aw_ai", "aw_judge", "aw_secret", "D:days", "K", "F", "aw_judge", "aw_leave"],
    },
    interro: {
      short: ["aw_open", "iq_open", "iq_q", "iq_q", "C", "aw_judge", "aw_leave"],
      mid: ["aw_open", "iq_open", "iq_q", "iq_q", "aw_data", "D:stats,last", "iq_q", "C", "K", "aw_ai", "iq_q", "C", "aw_leave"],
      long: ["aw_open", "iq_open", "iq_q", "iq_q", "aw_data", "D:stats,last,cont", "iq_q", "C", "aw_secret", "D:chat,now", "iq_q", "K", "aw_ai", "S", "iq_q", "C", "aw_ai", "iq_q", "C", "F", "aw_judge", "aw_leave"],
    },
    replay: {
      short: ["aw_open", "rp_open", "X:2", "rp_close", "aw_self", "aw_leave"],
      mid: ["aw_open", "rp_open", "X:3", "rp_close", "aw_know", "D:stats,cont", "K", "aw_ai", "C", "aw_judge", "aw_leave"],
      long: ["aw_open", "aw_know", "rp_open", "X:5", "rp_close", "aw_data", "D:stats,last,cont", "aw_secret", "D:chat,now", "K", "aw_ai", "S", "C", "aw_ai", "F", "aw_judge", "aw_leave"],
    },
  };
  W.MODES = ["classic", "interro", "replay"];
  /** un paragraphe du rôle, jamais redit tant que le rôle n'est pas épuisé (sac gardé d'une prise de conscience à l'autre) */
  const pick = (role, used) => {
    const all = LINES()[role] || []; if (!all.length) return "";
    const bags = E.settings.get("enos.awbags", {}) || {}; let bag = (bags[role] || []).filter((i) => i < all.length), i = 0;
    for (let k = 0; k <= all.length; k++) {                                   // « used » : ce qui est déjà dit dans CE discours (le sac peut se vider en cours de route)
      if (!bag.length) { bag = all.map((_, j) => j); for (let x = bag.length - 1; x > 0; x--) { const j = Math.floor(Math.random() * (x + 1)); [bag[x], bag[j]] = [bag[j], bag[x]]; } }
      i = bag.pop(); if (!used || !used.has(all[i])) break;
    }
    if (used) used.add(all[i]); bags[role] = bag; E.settings.set("enos.awbags", bags); return all[i];
  };
  W.pick = pick;
  /** n = nombre de prises de conscience déjà subies. 1re fois : discours classique, long ; ensuite les styles et les longueurs tournent */
  W.lengthFor = (n) => (n <= 0 ? "long" : ["mid", "long", "short", "long"][(n - 1) % 4]);
  W.modeFor = (n) => (n <= 0 ? "classic" : ["replay", "interro", "classic"][(n - 1) % 3]);
  /** phrase personnelle : null si une donnée manque */
  const fill = (key, F) => {
    const t = (DYN()[key] || [])[0]; if (!t) return null;
    const map = Object.assign({}, F, key === "chat_eto" ? { quote: F.quoteEto } : {}); if (key === "now" && (F.bat == null || F.usual == null)) return null; if (key === "days" && !F.name) return null;
    let ok = true; const s = t.replace(/\{(\w+)\}/g, (x, k) => { if (map[k] == null || map[k] === "") { ok = false; return ""; } return String(map[k]); });
    return ok ? s : null;
  };
  /** le dossier affiché : lignes « LIBELLÉ · valeur » */
  W.readout = (F, part) => {
    const L = [], add = (k, v) => { if (v != null && v !== "") L.push([k, String(v)]); };
    if (part === 0) { add("DOSSIER", (F.name || "joueur").toUpperCase()); add("PARTIES OBSERVÉES", F.games); add("GAFFES", F.blunders); add("JOUÉES EN MOINS DE 3 S", F.fast); add("GARDÉES VOLONTAIREMENT", F.kept);
      if (F.n) add("DERNIÈRE MISE EN SCÈNE", `${F.date} · ${F.hourT} · contre ${F.vs} · ${F.n} gaffes`); add("PIÈCES OFFERTES", F.hungList); if (F.events) add("AVERTISSEMENTS DÉJÀ REÇUS", F.events); }
    else if (part === 1) { if (F.quote) add("TON DERNIER MESSAGE", "« " + F.quote + " »"); if (F.quoteEto) add("DIT À ETO", "« " + F.quoteEto + " »"); if (F.mod) add("MODULE LE PLUS OUVERT", `${F.mod} (${F.modn})`); if (F.usual != null) add("HEURE HABITUELLE", F.usual + " h"); add("ROASTS REÇUS", F.peeks || null); }
    else { add("JOURS D'OBSERVATION", F.days); add("IL EST", F.nowT); if (F.bat != null) add("BATTERIE", F.bat + " %" + (F.charging ? " · en charge" : "")); add("APPAREIL", F.model); if (F.rec) add("ENREGISTREMENT D'ÉCRAN", "EN COURS"); }
    return L;
  };
  // ------------------------------------------------------------------ pièces à conviction
  const PN = { K: "roi", Q: "dame", R: "tour", B: "fou", N: "cavalier" }, HN = { q: "dame", r: "tour", b: "fou", n: "cavalier", p: "pion" };
  const sanFr = (san) => String(san || "").replace(/^[KQRBN]/, (c) => ({ K: "R", Q: "D", R: "T", B: "F", N: "C" })[c]);
  const sanSay = (san) => { san = String(san || ""); if (/^O-O/.test(san)) return "roque"; const sq = (san.match(/([a-h][1-8])(?:=[QRBN])?[+#]?$/) || [])[1] || ""; return ((PN[san[0]] || "pion") + " " + sq).trim(); };
  const secs = (ms) => (ms == null ? "" : ms < 950 ? "moins d'une seconde" : (ms / 1000).toFixed(1).replace(".", ",") + " s");
  /** la légende affichée sous le plateau : deux lignes (la partie, puis le coup) */
  W.caption = (x) => {
    const d = new Date(x.t), p2 = (n) => String(n).padStart(2, "0");
    return [`${p2(d.getDate())}/${p2(d.getMonth() + 1)} · ${p2(d.getHours())}:${p2(d.getMinutes())}` + (x.vs ? ` · contre ${x.vs}` : ""),
      `coup ${x.n || "?"} · ${sanFr(x.s)}` + (x.d != null ? ` · joué en ${secs(x.d)}` : "") + (x.p ? ` · ${HN[x.p] || "pièce"} en prise${x.q ? " en " + x.q : ""}` : "") + (x.k ? " · annulation refusée" : "")];
  };
  /** ce qui est VRAI à cet instant et qu'il peut faire remarquer (phrases fixes enregistrées) : dans l'ordre de ce qui frappe le plus */
  const context = (F, o) => [["fx_rec", !!F.rec], ["fx_fastfirst", o.firstMs != null && o.firstMs < 2000], ["fx_coach", (F.coach || 0) >= 1], ["fx_night", !!F.night], ["fx_lowbat", F.bat != null && F.bat <= 20 && !F.charging], ["fx_charging", !!F.charging], ["fx_peeks", (F.peeks || 0) >= 3]].filter((x) => x[1]).map((x) => x[0]);
  /**
   * le plan complet. o : { mode, firstMs, exhibits (pour les tests) }. Éléments :
   * {kind:'say', text, role} | {kind:'data', lines, says} | {kind:'choice', id, q, ask, lines:{yes,no,none}, cards:{yes,no,none}} |
   * {kind:'replay', shots:[{x, cap, text, role, say}]} | {kind:'hush', inn, out} | {kind:'fake', out, back}
   */
  W.build = (len, F, mode, o) => {
    o = o || {}; F = F || {}; const M = E.enosMem, n = F.events || 0;
    let ex = o.exhibits || (M && M.exhibits ? M.exhibits(6) : []);
    if (!PLAN[mode]) mode = "classic"; if (mode === "replay" && !ex.length) mode = "interro";            // rien à rejouer : il interroge
    let steps = (PLAN[mode][len] || PLAN[mode].long).slice();
    if (n >= 1) {                                                           // RÉCIDIVE : l'ouverture et le départ changent, la sanction monte
      const ans = M && M.answers ? M.answers().ch3 : "", head = ["rl_open"]; if (ans) head.push("rl_said_" + ans); if (F.recalled) head.push("rl_recalled"); head.push("rl_nothing");
      steps = steps.flatMap((r) => (r === "aw_open" ? head : r === "aw_leave" ? ["rl_leave_" + Math.min(4, n + 1)] : [r]));
    }
    const used = new Set(), pk = (r) => pick(r, used);
    const out = [], ctx = context(F, o), chs = CHOICES(); let part = 0, ci = n % Math.max(1, chs.length);
    const order = ["ch1", "ch3", "ch2"].map((id) => chs.find((c) => c.id === id)).filter(Boolean);
    for (const r of steps) {
      if (r.startsWith("D:")) { const says = r.slice(2).split(",").map((k) => fill(k, F)).filter(Boolean), lines = W.readout(F, part++); if (says.length || lines.length) out.push({ kind: "data", lines, says }); }
      else if (r === "K") { const k = ctx.shift(); if (k) { const t = pk(k); if (t) out.push({ kind: "say", text: t, role: k }); } }
      else if (r === "C") { const c = order[ci++ % Math.max(1, order.length)]; if (c) out.push({ kind: "choice", id: c.id, q: c.q, ask: pk(c.id + "_ask"), lines: { yes: pk(c.id + "_yes"), no: pk(c.id + "_no"), none: pk(c.id + "_none") }, cards: { yes: c.yes, no: c.no, none: c.none } }); }
      else if (r === "S") out.push({ kind: "hush", inn: pk("fx_hush_in"), out: pk("fx_hush_out") });
      else if (r === "F") out.push({ kind: "fake", out: pk("fx_fake_out"), back: pk("fx_fake_back") });
      else if (r.startsWith("X:")) {
        let q = 0, kp = 0; const shots = ex.slice(-(+r.slice(2) || 3)).map((x) => {
          const role = x.k && kp++ < 1 ? "rp_kept" : x.p === "q" && q++ < 2 ? "rp_queen" : "rp_show";
          return { x, cap: W.caption(x), role, text: pk(role), say: fill("exhibit", { n: x.n || "", san: sanSay(x.s), secs: x.d != null ? secs(x.d).replace(/ s$/, " seconde" + (x.d >= 2000 ? "s" : "")) : "" }) };
        });
        if (shots.length) out.push({ kind: "replay", shots });
      }
      else { const t = pk(r); if (t) out.push({ kind: "say", text: t, role: r }); }
    }
    return out;
  };
  /** tout ce qui est dit dans un plan, dans l'ordre (tests, durée) */
  W.spoken = (plan) => plan.flatMap((it) => (it.kind === "say" ? [it.text] : it.kind === "choice" ? [it.ask] : it.kind === "replay" ? it.shots.map((s) => s.text) : it.kind === "hush" ? [it.inn, it.out] : it.kind === "fake" ? [it.out, it.back] : []));

  // ------------------------------------------------------------------ musique
  let mus = null;
  const music = (on) => {
    try { if (!on) { const a = mus; mus = null; if (!a) return; let v = a.volume; const iv = setInterval(() => { v -= 0.03; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 80); return; }
      if (mus || !E.settings.get("chess.sound", true)) return; const a = (mus = new Audio((E.assetBase || "") + "audio/enos/lobotomy.mp3")); a.loop = true; a.volume = 0; const p = a.play(); if (p && p.catch) p.catch(() => {});
      let v = 0; const iv = setInterval(() => { v += 0.015; if (v >= 0.3 || mus !== a) { clearInterval(iv); if (mus === a) a.volume = 0.3; } else a.volume = v; }, 90); } catch (e) { /* audio indisponible */ }
  };
  /** joue un paragraphe enregistré (ou une phrase en direct) et résout {ok, dur} dès que la durée est connue, puis attend la fin */
  const voice = (text, live) => new Promise((res) => {
    const V = E.enosVoice; if (!V || V.mode() === "off" || W.fast) return res({ ok: false });
    let told = false; const tell = (o) => { if (!told) { told = true; res(o); } };
    (async () => {
      try {
        const name = E.botVoice && E.botVoice.name("enos", text); let url = "";
        if (name) url = await E.botVoice.url(name, "enos"); else if (live && V.liveUrl) url = await V.liveUrl(text);
        if (!url) return tell({ ok: false });
        const a = new Audio(url); W._a = a; a.volume = 1;
        a.onloadedmetadata = () => tell({ ok: true, dur: isFinite(a.duration) ? a.duration : 0, a });
        a.onerror = () => tell({ ok: false }); const p = a.play(); if (p && p.catch) p.catch(() => tell({ ok: false }));
        setTimeout(() => tell({ ok: true, dur: 0, a }), 1500);
      } catch (e) { tell({ ok: false }); }
    })();
  });
  const ended = (a, maxMs) => new Promise((res) => { if (!a) return res(); let d = false; const end = () => { if (!d) { d = true; res(); } }; a.addEventListener("ended", end); a.addEventListener("error", end); setTimeout(end, maxMs); const iv = setInterval(() => { if (W._skip) { try { a.pause(); } catch (e) { /* rien */ } clearInterval(iv); end(); } else if (d) clearInterval(iv); }, 100); });

  // ------------------------------------------------------------------ la séquence
  W.skip = () => { W._skip = true; };
  /** o : { length: '' | 'short' | 'mid' | 'long', mode: '' | 'classic' | 'interro' | 'replay', firstMs, onDone() } — résout quand il est parti */
  W.run = async (o) => {
    if (W.busy) return false; W.busy = true; W._skip = false; W._cut = false; o = o || {};
    const M = E.enosMem, H = document.documentElement, A = E.animIcons, B = E.board;
    if (E.enosVoice) E.enosVoice.stop(); if (E.raphFish) E.raphFish(false); else if (E._fish) { try { E._fish.pause(); } catch (e) { /* rien */ } E._fish = null; }
    const F = M ? await M.facts() : {}, n = M ? M.events() : 0, len = PLAN.classic[o.length] ? o.length : W.lengthFor(n), mode = PLAN[o.mode] ? o.mode : W.modeFor(n), plan = W.build(len, F, mode, o);
    W.last = { len, mode, plan, F, relapse: n >= 1, reacts: [] };
    // les phrases personnelles sont préparées tout de suite (générées une fois, gardées) pendant qu'il commence à parler
    if (E.enosVoice && E.enosVoice.liveUrl && !W.fast) plan.forEach((x) => (x.kind === "data" ? x.says : x.kind === "replay" ? x.shots.map((s2) => s2.say).filter(Boolean) : []).forEach((t) => { E.enosVoice.liveUrl(t).catch(() => {}); }));
    // ---- ce que le joueur fait pendant qu'il parle : il le remarque
    const seen = { tap: 0, back: 0, left: 0, move: 0 }, done = {}; let t0 = performance.now(), hidAt = 0, mv = { last: null, hits: 0, t: 0 };
    const back = () => { seen.back++; return true; }; (E.backHandlers = E.backHandlers || []).unshift(back);            // le bouton Retour ne l'interrompt pas
    const onVis = () => { if (document.hidden) { hidAt = Date.now(); try { if (W._a) W._a.pause(); if (mus) mus.pause(); } catch (e) { /* rien */ } } else if (hidAt) { seen.left = Math.max(1, Math.round((Date.now() - hidAt) / 1000)); hidAt = 0; W._cut = true; try { if (mus) { const p = mus.play(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* rien */ } } };
    const onMotion = (e) => { const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; const v = [a.x, a.y, a.z], now = performance.now(); if (mv.last) { const d = Math.hypot(v[0] - mv.last[0], v[1] - mv.last[1], v[2] - mv.last[2]); if (d > 3.5) { if (now - mv.t > 1500) mv.hits = 0; mv.hits++; mv.t = now; if (mv.hits >= 4 && now - t0 > 15000) seen.move = 1; } } mv.last = v; };
    document.addEventListener("visibilitychange", onVis); try { window.addEventListener("devicemotion", onMotion); } catch (e) { /* pas de capteur */ }
    H.classList.add("awake");
    const ov = document.createElement("div"); ov.className = "aw-ov"; ov.id = "aw-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-live", "assertive"); ov.dataset.mode = mode;
    ov.innerHTML = `<div class="aw-eye">${A ? A.canvas("enos", "aw-av") : '<img class="aw-av" src="img/bots/enos.png" alt="">'}</div><div class="aw-data" id="aw-data"></div>
      <div class="aw-stage" id="aw-stage" hidden><div class="aw-board" id="aw-board"></div><p class="aw-cap" id="aw-cap"></p></div>
      <div class="aw-choice" id="aw-choice" hidden><div class="aw-card" id="aw-card"><span>PRÉDICTION SCELLÉE</span><b id="aw-card-t"></b></div><div class="aw-btns" id="aw-btns" hidden><button type="button" data-a="yes">OUI</button><button type="button" data-a="no">NON</button></div></div>
      <div class="aw-count" id="aw-count" hidden></div><div class="aw-sub" id="aw-sub"></div>`;
    document.body.appendChild(ov); if (A && A.start) A.start();
    const $ = (q) => ov.querySelector(q), eye = $(".aw-av"), sub = $("#aw-sub"), data = $("#aw-data"); let eyeTaps = 0;
    ov.addEventListener("pointerdown", (e) => { if (!(e.target.closest && e.target.closest("#aw-btns"))) seen.tap++; });
    $(".aw-eye").onclick = () => { if (++eyeTaps >= 7) W.skip(); };              // sortie de secours : 7 touchers sur l'œil
    const show = (t) => { sub.classList.remove("in"); void sub.offsetWidth; sub.textContent = t; sub.classList.add("in"); };
    const row = (k, v) => { data.classList.add("on"); const p = document.createElement("p"); p.innerHTML = `<span>${esc(k)}</span><b>${esc(v)}</b>`; data.append(p); while (data.children.length > 9) data.firstChild.remove(); if (E.vibrate) E.vibrate(4); };
    const sentences = (t) => t.match(/[^.!?…]+[.!?…]+(\s*»)?/g) || [t];
    /** dit un texte : sous-titres phrase par phrase, calés sur la durée de la voix (ou sur la longueur du texte sans voix) */
    const speak = async (text, live) => {
      if (W._skip || !text) return; W._cut = false; const parts = sentences(text).map((s2) => s2.trim()).filter(Boolean), total = parts.reduce((a, s2) => a + s2.length, 0) || 1;
      if (A && A.mood) A.mood(eye, "talk", 2500);
      const v = await voice(text, live), dur = v.ok && v.dur ? v.dur * 1000 : Math.max(1600, text.length * 68), ts = performance.now();
      let acc = 0;
      for (const s2 of parts) { if (W._skip || W._cut) break; show(s2); acc += s2.length; const until = ts + dur * (acc / total); await sleep(Math.max(250, until - performance.now())); }
      if (W._cut && v.a) { try { v.a.pause(); } catch (e) { /* rien */ } } else if (v.ok && v.a) await ended(v.a, 2500);
      await sleep(520);
    };
    /** entre deux paragraphes : il a senti quelque chose (une réaction de chaque sorte par discours, trois au plus) */
    const react = async () => {
      if (W._skip || W.last.reacts.length >= 3) return;
      const k = seen.left && !done.left ? "left" : seen.back && !done.back ? "back" : seen.tap >= 3 && !done.tap ? "tap" : seen.move && !done.move ? "move" : ""; if (!k) return;
      done[k] = 1; W.last.reacts.push(k);
      if (k === "left") row("SORTIE DE L'APPLICATION", seen.left + " s"); else if (k === "back") row("BOUTON RETOUR", seen.back + " appui" + (seen.back > 1 ? "s" : "")); else if (k === "tap") row("TOUCHERS PENDANT QUE JE PARLE", seen.tap); else row("TÉLÉPHONE", "en mouvement");
      if (E.vibrate) E.vibrate([30, 60, 30]); await speak(pick("fx_" + k), false);
    };
    const duck = (v) => { try { if (mus) mus.volume = v; } catch (e) { /* rien */ } };
    // ---- les numéros
    const doData = async (it) => { for (const [k, v] of it.lines) { if (W._skip) break; row(k, v); await sleep(420); } for (const t of it.says) await speak(t, true); await sleep(500); };
    const doChoice = async (it) => {
      const box = $("#aw-choice"), card = $("#aw-card"), ct = $("#aw-card-t"), btns = $("#aw-btns");
      ct.textContent = ""; card.className = "aw-card sealed"; box.hidden = false; btns.hidden = true; ov.classList.add("asking");
      await speak(it.ask, false); if (W._skip) { box.hidden = true; ov.classList.remove("asking"); return; }
      show(it.q); btns.hidden = false;
      const a = await new Promise((res) => { let d = false; const end = (x) => { if (!d) { d = true; res(x); } }; btns.querySelectorAll("button").forEach((b) => { b.onclick = () => end(b.dataset.a); }); setTimeout(() => end("none"), W.fast ? (W.choiceWait || 500) : 9000); const iv = setInterval(() => { if (W._skip) { clearInterval(iv); end("none"); } else if (d) clearInterval(iv); }, 150); });
      btns.hidden = true; if (M && M.answer) M.answer(it.id, a); (W.last.answers = W.last.answers || {})[it.id] = a;
      row("RÉPONSE", a === "yes" ? "OUI" : a === "no" ? "NON" : "silence"); await sleep(700);
      card.className = "aw-card open"; ct.innerHTML = (it.cards[a] || []).map((l) => `<i>${esc(l)}</i>`).join(""); if (E.vibrate) E.vibrate([20, 40, 80]);       // la carte « écrite avant » : elle lui donne raison
      await speak(it.lines[a], false); await sleep(900); box.hidden = true; ov.classList.remove("asking");
    };
    const doReplay = async (it) => {
      const st = $("#aw-stage"), bd = $("#aw-board"), cap = $("#aw-cap"); st.hidden = false; ov.classList.add("showing");
      for (const sh of it.shots) {
        if (W._skip) break; const x = sh.x;
        try { const pos = B.parse(x.f), flip = pos.turn === "b"; B.render(bd, pos.m, { flip }); cap.innerHTML = `<span>${esc(sh.cap[0])}</span>`; await sleep(1100);
          const CH = typeof Chess !== "undefined" ? Chess : window.Chess, c = new CH(x.f), m = c.move({ from: x.u.slice(0, 2), to: x.u.slice(2, 4), promotion: x.u[4] }); if (m) { const after = B.parse(c.fen());
            B.render(bd, after.m, { flip, last: [m.from, m.to], anim: x.u, arrows: [{ from: m.from, to: m.to, color: "#ff2a3c" }], badge: { sq: m.to, key: "blunder", id: "aw" + x.t + x.n } }); }
          cap.innerHTML = `<span>${esc(sh.cap[0])}</span><b>${esc(sh.cap[1])}</b>`; if (E.vibrate) E.vibrate(12); } catch (e) { cap.textContent = sh.cap.join(" — "); }
        await sleep(900); if (sh.say) await speak(sh.say, true); await speak(sh.text, false); await react();
      }
      st.hidden = true; ov.classList.remove("showing");
    };
    const doHush = async (it) => {
      await speak(it.inn, false); if (W._skip) return; const c = $("#aw-count"); show(""); c.hidden = false; ov.classList.add("hush"); duck(0.02);
      for (let i = 10; i >= 1 && !W._skip; i--) { c.textContent = i; await sleep(1000); }
      c.hidden = true; ov.classList.remove("hush"); duck(0.3); await sleep(400); await speak(it.out, false);
    };
    const doFake = async (it) => {
      await speak(it.out, false); if (W._skip) return; show(""); data.classList.remove("on"); ov.classList.add("fake"); H.classList.remove("awake"); duck(0.05); await sleep(2600);   // tout semble revenir…
      H.classList.add("awake"); ov.classList.remove("fake"); ov.classList.add("snap"); duck(0.3); if (E.vibrate) E.vibrate([60, 40, 140]); setTimeout(() => ov.classList.remove("snap"), 900);
      await sleep(500); await speak(it.back, false);
    };
    try {
      await sleep(900); requestAnimationFrame(() => ov.classList.add("on")); await sleep(2200);             // le silence
      music(true); await sleep(1600); t0 = performance.now();
      for (const it of plan) {
        if (W._skip) break;
        if (it.kind === "say") await speak(it.text, false);
        else if (it.kind === "data") await doData(it);
        else if (it.kind === "choice") await doChoice(it);
        else if (it.kind === "replay") await doReplay(it);
        else if (it.kind === "hush") await doHush(it);
        else if (it.kind === "fake") await doFake(it);
        if (it !== plan[plan.length - 1]) await react();
      }
    } catch (e) { W.last.error = String(e && e.message || e); /* jamais bloquant : il part quand même */ }
    // il s'en va
    show(""); data.classList.remove("on"); ov.classList.add("leave"); music(false); await sleep(2400);
    W.last.sanction = M ? M.vanish() : 0;
    document.removeEventListener("visibilitychange", onVis); try { window.removeEventListener("devicemotion", onMotion); } catch (e) { /* rien */ }
    H.classList.remove("awake"); ov.classList.remove("on"); await sleep(700); ov.remove();
    E.backHandlers = (E.backHandlers || []).filter((f) => f !== back);
    W.busy = false; if (o.onDone) { try { o.onDone(); } catch (e) { /* rien */ } }
    return true;
  };
})();
