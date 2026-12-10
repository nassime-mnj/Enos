"use strict";
// LE ROSTER PRINCIPAL DANS LES DÉFIS (js/m_defis.js) : coup du personnage (moteur commun js/persona_engine.js), événements de la partie -> dialogues (js/persona_talk.js),
// statistiques de confrontation, fiche de présentation, profil d'E.C.H.O. (réinitialisable), combinaison signature de G.R.I.N. à revoir après la partie.
// Les parties suivent intégralement les règles normales des échecs. G.R.I.N., T.I.T.A.N. et E.C.H.O. sont publics depuis la 1.154 (section « Roster » des Défis) ; les prochains passent d'abord par le LABORATOIRE (bots.lab).
(() => {
  const E = window.ENOS, P = E.persona, PT = E.personaTalk, esc = (s) => (E.esc ? E.esc(s) : String(s));
  const BOTS = () => (E.personaBots ? E.personaBots.BOTS : {});
  const PP = (E.personaPlay = {});
  const POSS = { n: "mon cavalier", b: "mon fou", r: "ma tour", q: "ma dame", p: "mon pion" }, PROMO = { R: "tour", B: "fou", N: "cavalier" };
  PP.has = (id) => !!BOTS()[id];
  /** confrontations, du point de vue du JOUEUR : w = ses victoires, l = ses défaites */
  const allStats = () => E.settings.get("persona.stats", {}) || {};
  PP.stats = (id) => ({ w: 0, d: 0, l: 0, n: 0, last: "", ...(allStats()[id] || {}) });
  const hist = () => E.settings.get("defi.hist", []) || [];
  /** profil d'E.C.H.O. : uniquement les parties des Défis enregistrées APRÈS sa dernière réinitialisation */
  PP.echoProfile = () => P.profile(hist(), { since: +E.settings.get("persona.echo.reset", 0) || 0, botId: "echo" });
  PP.echoReset = () => { E.settings.set("persona.echo.reset", Date.now()); E.settings.set("persona.echo.fresh", 1); };

  let cur = null;                                                                           // partie en cours (pour retrouver l'état depuis le chat des bots)
  // ------------------------------------------------------------------ début de partie
  PP.begin = (g) => {
    g.persona = null; cur = g;
    ["w", "b"].forEach((c) => {
      const p = g.pl[c];
      if (!p || p.kind !== "persona" || !PP.has(p.persona)) return;
      const st = PT.state(p.persona, c);
      st.stats = PP.stats(p.persona); st.lastPov = 0; st.mobRef = 0; st.mobPeak = 0; st.human = !!g.mode.human && !g.teams;
      st.combat = !g.mode.human && !g.teams;                                               // COMBAT DE BOTS : il réagit aux coups de l'autre bot (« tu » = son adversaire), sans rien de ton historique
      if (p.persona === "echo") { st.prof = PP.echoProfile(); const lv = P.echoLevel(st.prof.target); p.elo = lv.elo; st.level = lv; }
      g.persona = g.persona || {}; g.persona[c] = st;
    });
  };
  /** routage des événements génériques du chat des bots (bot_chat.js) : seul l'accueil passe, tout le reste est décidé ici */
  PP.generic = (I, kind) => {
    const g = cur, st = g && g.persona && Object.values(g.persona).find((s) => s.id === I.id);
    if (!st) return false;
    st.I = I;
    if (kind !== "greet" || !st.human) return false;
    start(st);
    return true;
  };
  function start(st) {
    const s = st.stats;
    if (st.id === "echo") {
      const pr = st.prof, fresh = E.settings.get("persona.echo.fresh", 0);
      if (fresh) { E.settings.set("persona.echo.fresh", 0); return PT.emit(st, "start.reset"); }
      if (pr.vsBot >= 1) { const d = pr.botRes.d; return PT.emit(st, "start.rematch", { n: pr.vsBot + 1, w: pr.botRes.w, l: pr.botRes.l, d, dn: d + (d > 1 ? " nulles" : " nulle") }); }
      if (!pr.games) return PT.emit(st, "start.nodata");
      // « tu joues {san}… c'est moi qui vais le jouer » : dit seulement APRÈS son 1er coup, et seulement s'il a vraiment joué ce coup-là
      if (st.col === "w" && pr.fav && pr.fav.of >= 3 && !st.favDone) {
        const u = P.sanToUci(new Chess(), pr.fav.san);
        if (u) { st.favWait = { uci: u, san: frSan(pr.fav.san), pct: Math.round(100 * pr.fav.n / pr.fav.of) }; return; }
      }
      if (pr.weak) return PT.emit(st, "start.weak_" + pr.weak, { avg: pr.ph[pr.weak].avg });
      if (pr.greedy) return PT.emit(st, "start.greedy", { bl: pr.bl, cap: pr.capBl });
      return PT.emit(st, "start.data", { games: pr.games });
    }
    if (!s.n) return PT.emit(st, "start.first");
    if (s.last === "w") return PT.emit(st, "start.revenge");
    return PT.emit(st, "start.rematch", { n: s.n + 1 });
  }
  const frSan = (san) => String(san || "").replace(/^[KQRBN]/, (x) => ({ K: "R", Q: "D", R: "T", B: "F", N: "C" })[x]);

  // ------------------------------------------------------------------ le coup du personnage
  /** o : {g, tcMs} ; renvoie {uci, brilliant?, persona: décision complète (tags : sac, mate, bait, paradox, book)} */
  PP.move = async (fen, p, o) => {
    const g = o && o.g, col = fen.split(" ")[1], st = g && g.persona && g.persona[col];
    const path = g ? g.ch.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")) : [];
    let style = P.STYLES[p.persona], lossScale = 1;
    if (p.persona === "echo") { const es = P.echoStyle((st && st.prof) || PP.echoProfile(), path, col); style = es.style; lossScale = es.lossScale; }
    const cap = p.persona === "glorius" ? (o && o.tcMs ? Math.max(300, Math.min(5000, o.tcMs * 2.5)) : 4000)          // GLORIUS : aucun bridage, 2,5 fois le temps d'E.N.O.S. (1 600 ms au plus haut niveau)
      : o && o.tcMs ? Math.max(250, Math.min(3000, o.tcMs)) : 3000;                       // plafond de temps par recherche (la profondeur fixe la force, le plafond protège les téléphones lents)
    const r = await P.choose(fen, { style, lossScale, path, movetime: cap, analyse: (f, opts) => E.chessLocal.analyse(f, opts) });
    if (!r || !r.uci) throw new Error("Le moteur n'a pas répondu.");
    const out = { uci: r.uci, persona: r };
    if (r.tags.sac) out.brilliant = { piece: P.PIECE_FR[r.tags.sac.piece] || "une pièce", cp: r.tags.sac.cp, line: [] };
    return out;
  };

  // ------------------------------------------------------------------ événements après chaque coup (appelé par judge() dans m_defis.js)
  const blockedPairs = (fen) => { const a = P._arr64(new Chess(fen)); let n = 0; for (let i = 0; i < 56; i++) { const x = a[i], y = a[i + 8]; if (x && y && x.type === "p" && y.type === "p" && x.color === "w" && y.color === "b") n++; } return n; };
  // RIVALITÉS (js/bot_rivals.js) : en combat contre son rival (G.R.I.N. contre E.N.O.S.…), un fait qui a son échange écrit le joue À LA PLACE de la réplique ordinaire ;
  // un seul échange par demi-coup (le plus prioritaire), au moins 6 demi-coups entre deux (sauf la fin), et quelques « temps morts » (3 au plus par partie).
  const rivalOf = (g, st) => { if (!st.combat || !E.botRivals) return ""; const o = g.pl[st.col === "w" ? "b" : "w"], id = o && o.talk; return id && E.botRivals.has(st.id, id) ? id : ""; };
  const rivalHas = (g, st, ev) => { const o = rivalOf(g, st); return !!(o && ((E.botRivals.RIVALS[st.id + "|" + E.botRivals.key(o)] || {})[ev] || []).length); };
  const ONCE = new Set(["endgame", "mate", "lock"]);                                      // faits dits une seule fois par partie (comme dans js/persona_talk.js)
  function emit(g, st, ev, data) {
    if (ONCE.has(ev) && st.said[ev]) return;
    if (rivalHas(g, st, ev) && !g.rivalBusy && (ev.startsWith("end.") || st.ply - (st.rivalLast == null ? -99 : st.rivalLast) >= 6)) { (st.rivalBuf = st.rivalBuf || []).push(ev); return; }
    if (g.rivalBusy && !ev.startsWith("end.")) return;                                     // un échange est en cours : rien ne le coupe
    PT.emit(st, ev, data);
  }
  function rivalFlush(g, st) {
    const buf = st.rivalBuf || []; st.rivalBuf = [];
    if (!buf.length) return false;
    const ev = buf.sort((a, b) => (PT.PRIO[b.split(".")[0]] || 30) - (PT.PRIO[a.split(".")[0]] || 30))[0], c2 = st.col === "w" ? "b" : "w", opp = g.pl[c2].talk;
    if (!E.botRivals.play(g, st.id, opp, ev, { [st.id]: st.I, [E.botRivals.key(opp)]: g.talk && g.talk[c2] })) return false;
    if (ONCE.has(ev)) st.said[ev] = 1;
    st.rivalLast = st.ply; st.last = st.ply; st.lastT = Date.now(); clearTimeout(st.timer); st.timer = 0; st.buf = [];   // l'échange remplace toute autre réplique de ce demi-coup
    PT.mood(st, ev);
    return true;
  }
  PP.onMove = (g, mv, meta) => {
    if (!g || !g.persona) return;
    for (const c of ["w", "b"]) {
      const st = g.persona[c];
      if (!st) continue;
      PT.tick(st);
      if (!st.I && g.talk && g.talk[c]) st.I = g.talk[c];                                    // sa bulle (en combat, la rencontre remplace l'accueil qui la rattachait)
      if (!st.human && !st.combat) continue;
      const mine = mv.color === c, pov = (mv.ew == null ? 0 : mv.ew) * (c === "w" ? 1 : -1), k = mv.q && mv.q.key, pr = (String(mv.san).match(/=([QRBN])/) || [])[1];
      if (mine) {
        const r = meta && meta.persona, t = (r && r.tags) || {}, f = r && r.feat;
        if (st.favWait) { const w = st.favWait; st.favWait = null; st.favDone = true; if (mv.uci === w.uci) emit(g, st, "start.fav", { san: w.san, pct: w.pct }); else start(st); }
        if (t.mate) emit(g, st, "mate", { n: t.mate.n });
        if (st.id === "glorius" && E.glorius) {                                               // GLORIUS : mat forcé trouvé (son « quête accomplie », une fois par partie), frappes d'or sur ses prises et ses échecs
          if (t.mate && !st.mateFx) { st.mateFx = 1; E.glorius.mateFound(t.mate.n); }
          if (/#/.test(mv.san)) { /* le mat : PP.end */ } else if (/\+/.test(mv.san)) E.glorius.strike(kingSq(g.fen, c === "w" ? "b" : "w"), "check");
          else if (/x/.test(mv.san)) E.glorius.strike(mv.uci.slice(2, 4), "cap");
        }
        if (t.narrow) emit(g, st, "sig.narrow");
        if (t.sac) {
          emit(g, st, "sac", { piece: POSS[t.sac.piece] || "ma pièce" });
          if (st.id === "grin" && !(st.combo && st.combo.ok)) { const snap = g.snaps[g.snaps.length - 1]; st.combo = { i: g.moves.length - 1, fen: snap ? snap.fen : "", ok: false, done: false }; }
        } else if (k === "brilliant") emit(g, st, "brilliant_me");
        if (st.id === "grin" && t.paradox && t.paradox.hang >= 2) emit(g, st, "sig.hang");
        else if (st.id === "grin" && f && f.retreat && f.quietWhenCaptures) emit(g, st, "sig.retreat");
        st.trap = t.bait && (st.id === "grin" || st.id === "echo") ? { uci: t.bait.uci } : null;
        if (st.id === "echo" && st.human && t.book && st.prof && st.prof.games) emit(g, st, "opening");     // TON répertoire : seulement face à toi
        // « cent points au-dessus de toi » : seulement si le niveau MESURÉ choisi est vraiment à +100 (± 30) de ton Elo estimé
        if (st.id === "echo" && st.human && st.prof && st.prof.elo && st.level && Math.abs(st.level.elo - (st.prof.elo + 100)) <= 30) emit(g, st, "level", { elo: st.level.elo });
        if (k === "blunder") emit(g, st, "blunder_me");
        if (pr) emit(g, st, pr === "Q" ? "promo_me" : "under_me", { promo: PROMO[pr] });
        if (st.id === "titan") {                                                              // T.I.T.A.N. : combien de coups il te reste (comptés, pas estimés)
          const m = new Chess(g.fen).moves().length;
          st.mobPeak = Math.max(st.mobPeak, m); if (!st.mobRef) st.mobRef = m;
          if (g.moves.length >= 14 && m <= st.mobRef - 8 && m <= Math.round(st.mobPeak * 0.7)) { emit(g, st, "squeeze", { a: st.mobRef, b: m }); st.mobRef = m; }
          if (blockedPairs(g.fen) >= 4) emit(g, st, "lock");
        }
      } else {
        if (st.trap) {
          if (mv.uci === st.trap.uci) { if ((mv.q.loss || 0) >= 150) emit(g, st, "trap_hit"); }     // il a pris l'appât ET ça lui coûte : le piège a marché
          else emit(g, st, "trap_dodged");
          st.trap = null;
        }
        if (k === "brilliant") emit(g, st, "brilliant_you");
        if (k === "blunder" && !(st.id === "grin" && g.sceneN === g.moves.length)) emit(g, st, "blunder_you");   // scène du fou rire avec E.N.O.S. : déjà dit
        if (pr) emit(g, st, pr === "Q" ? "promo_you" : "under_you");
      }
      if (st.lastPov <= -150 && pov >= 150) emit(g, st, "reversal_up");
      else if (st.lastPov >= 150 && pov <= -150) emit(g, st, "reversal_down");
      st.lastPov = pov;
      if (!st.said.endgame && !st.said.endgame_weak && P.phaseOf(g.fen) === "end") {
        if (st.id === "echo" && st.human && st.prof && st.prof.weak === "end") emit(g, st, "endgame_weak", { avg: st.prof.ph.end.avg });
        else emit(g, st, "endgame");
      }
      // combinaison de G.R.I.N. : scellée 7 demi-coups après le sacrifice (ou au mat) si elle a rapporté (+2 pions au moins, ou mat)
      if (st.combo && !st.combo.done && (g.moves.length - st.combo.i >= 7 || g.ch.game_over())) {
        st.combo.done = true; st.combo.ok = pov >= 200 || (g.ch.in_checkmate() && g.ch.turn() !== c);
        st.combo.moves = g.moves.slice(st.combo.i, st.combo.i + 9).map((m) => [m.uci, m.san]);
        if (!st.combo.ok) st.combo = null;
      }
      if (rivalOf(g, st)) {       // temps mort : jamais pendant la rencontre ni un autre échange, et pas avant le 12e demi-coup (la rencontre vient d'avoir lieu)
        if (!g.rivalBusy && !(st.rivalBuf || []).length && !st.buf.length && (g.rivalIdle || 0) < 3 && st.ply - Math.max(st.last, st.rivalLast == null ? 0 : st.rivalLast, 0) >= 12 && Math.random() < 0.3) { g.rivalIdle = (g.rivalIdle || 0) + 1; emit(g, st, "idle"); }
        rivalFlush(g, st);
      }
    }
  };
  const kingSq = (fen, col) => { let k = ""; new Chess(fen).board().forEach((row, r) => row.forEach((p, f) => { if (p && p.type === "k" && p.color === col) k = "abcdefgh"[f] + (8 - r); })); return k; };
  PP.rewind = (g) => { if (g && g.persona) Object.values(g.persona).forEach((st) => { st.trap = null; st.lastPov = (g.evalW || 0) * (st.col === "w" ? 1 : -1); if (st.combo && st.combo.i >= g.moves.length) st.combo = null; }); };

  // ------------------------------------------------------------------ fin de partie : statistiques, dernier mot, combinaison
  PP.end = (g, result, stopped) => {
    if (!g || !g.persona) return null;
    const win = /Blancs gagnent/.test(result) ? "w" : /Noirs gagnent/.test(result) ? "b" : "";
    let combo = null;
    Object.values(g.persona).forEach((st) => {
      if (stopped || (!st.human && !st.combat)) return;
      const res = !win ? "d" : win === st.col ? "l" : "w";
      if (st.id === "glorius" && res === "l" && E.glorius && g.ch && g.ch.in_checkmate()) E.glorius.checkmate(kingSq(g.fen, st.col === "w" ? "b" : "w"));   // GLORIUS mate : jingle, onde d'or, triomphe
      if (st.combat) {                                                                         // combat de bots : son dernier mot, mais ni tes statistiques ni « sa combinaison » (elle n'est pas contre toi)
        if (!(st.id === "echo" && res === "l")) emit(g, st, res === "d" ? "end.draw" : res === "l" ? "end.win" : "end.loss");   // E.C.H.O. vainqueur promet de revenir mieux informé : faux contre un bot
        if (!rivalFlush(g, st)) PT.flush(st); return;
      }
      const all = allStats(), x = { w: 0, d: 0, l: 0, n: 0, ...(all[st.id] || {}) };
      x[res]++; x.n++; x.last = res; E.settings.set("persona.stats", { ...all, [st.id]: x });
      if (st.combo && st.combo.done && st.combo.ok) { combo = { bot: st.id, fen: st.combo.fen, moves: st.combo.moves, t: Date.now() }; E.settings.set("persona.combo." + st.id, combo); }
      PT.emit(st, res === "d" ? "end.draw" : res === "l" ? (combo ? "end.win_combo" : "end.win") : "end.loss");
      PT.flush(st);
    });
    g.personaCombo = combo;
    return combo;
  };

  // ------------------------------------------------------------------ revoir la combinaison (plateau pas à pas)
  PP.replayCombo = (combo) => {
    if (!combo || !combo.fen || !combo.moves || !combo.moves.length || !E.board) return;
    const ov = document.createElement("div"), fens = [combo.fen], c = new Chess(combo.fen), Bd = E.board, b = BOTS()[combo.bot] || {};
    combo.moves.forEach((m) => { c.move({ from: m[0].slice(0, 2), to: m[0].slice(2, 4), promotion: m[0][4] }); fens.push(c.fen()); });
    ov.className = "pv-combo";
    ov.innerHTML = `<div class="pv-cbox"><div class="pv-chead">${PT.avatar(combo.bot, "sm")}<b>La combinaison de ${esc(b.name || "")}</b></div><div class="pv-cboard"></div><p class="pv-cmv"></p>
      <div class="row"><button class="btn" data-k="-1">◀</button><button class="btn pri" data-k="play">▶ REJOUER</button><button class="btn" data-k="1">▶</button><button class="btn" data-k="x">FERMER</button></div></div>`;
    document.body.appendChild(ov);
    const bd = ov.querySelector(".pv-cboard"), txt = ov.querySelector(".pv-cmv"), white = combo.fen.split(" ")[1] === "w";
    let k = 0, timer = 0;
    const draw = () => {
      const last = k ? [combo.moves[k - 1][0].slice(0, 2), combo.moves[k - 1][0].slice(2, 4)] : null;
      Bd.render(bd, Bd.parse(fens[k]).m, { flip: !white, last });
      const n0 = +combo.fen.split(" ")[5] || 1;
      txt.innerHTML = combo.moves.map((m, i) => { const ply = i + (white ? 0 : 1), num = n0 + Math.floor(ply / 2); return `${ply % 2 === 0 ? num + ". " : i === 0 ? num + "… " : ""}<span class="${i === k - 1 ? "on" : ""}">${esc(frSan(m[1]))}</span>`; }).join(" ");
    };
    const go = (d) => { k = Math.max(0, Math.min(fens.length - 1, k + d)); draw(); };
    ov.onclick = (e) => {
      const t = e.target.closest("[data-k]");
      if (!t && e.target === ov) { clearInterval(timer); ov.remove(); return; }
      if (!t) return;
      const a = t.dataset.k;
      if (a === "x") { clearInterval(timer); ov.remove(); }
      else if (a === "play") { clearInterval(timer); k = 0; draw(); timer = setInterval(() => { if (k >= fens.length - 1) return clearInterval(timer); go(1); }, 900); }
      else { clearInterval(timer); go(+a); }
    };
    draw();
    return ov;
  };

  // ------------------------------------------------------------------ fiche de présentation (feuille de lancement des Défis)
  PP.sheet = (id) => {
    const b = BOTS()[id], s = PP.stats(id), c = PT.cfg(), m = b.measured;
    let elo = id === "echo" ? "adaptatif : ton niveau estimé + 100" : `${b.elo} visés`;
    if (m) elo += ` · mesuré ≈ ${m.elo} (${m.lo}–${m.hi}, ${m.games} parties contre Stockfish bridé, échelle Stockfish)`;
    else if (id === "echo" && P.ECHO_LEVELS.every((x) => x.games)) elo += " · niveaux mesurés contre Stockfish bridé";
    else if (b.note) elo += " · " + b.note;
    else elo += " · calibration en cours";
    let extra = "";
    if (id === "echo") {
      const pr = PP.echoProfile(), lv = P.echoLevel(pr.target);
      const rows = [`<span>Parties lues</span><b>${pr.games}</b>`];
      if (pr.elo) rows.push(`<span>Ton niveau estimé (médiane)</span><b>${pr.elo}</b>`);
      rows.push(`<span>Il jouera autour de</span><b>${lv.elo} Elo</b>`);
      if (pr.fav) rows.push(`<span>Ton 1er coup favori (Blancs)</span><b>${esc(frSan(pr.fav.san))} · ${pr.fav.n}/${pr.fav.of}</b>`);
      ["open", "mid", "end"].forEach((ph) => { const x = pr.ph[ph]; if (x.n >= 20) rows.push(`<span>Perte moyenne · ${{ open: "ouverture", mid: "milieu", end: "finale" }[ph]}</span><b>${x.avg} cp · ${x.n} coups</b>`); });
      if (pr.bl) rows.push(`<span>Gaffes (dont prises)</span><b>${pr.bl} (${pr.capBl})</b>`);
      extra = `<div class="pv-prof"><h4>Ce qu'il sait de toi</h4>${rows.map((r) => `<div>${r}</div>`).join("")}<button class="btn" id="pv-reset" type="button">EFFACER SA MÉMOIRE</button></div>`;
    }
    const combo = E.settings.get("persona.combo." + id, null);
    return `<div class="pv-sheet" style="--c:${b.color}"><div class="pv-shead">${PT.avatar(id, "lg")}<div><b>${esc(b.name)}</b><small>${esc(b.tag)}</small><small class="pv-elo">${esc(elo)}</small></div></div>
      <p class="muted" style="margin:10px 0 8px;line-height:1.5">${b.sheet}</p>
      <div class="pv-stats"><div><b>${s.w}</b><small>tes victoires</small></div><div><b>${s.d}</b><small>nulles</small></div><div><b>${s.l}</b><small>tes défaites</small></div><div><b>${s.n}</b><small>parties</small></div></div>
      ${extra}${combo ? `<button class="btn" id="pv-combo" type="button">REVOIR SA DERNIÈRE COMBINAISON</button>` : ""}
      <div class="pv-set"><label><input type="checkbox" id="pv-talk" ${c.talk ? "checked" : ""}> Dialogues</label><label><input type="checkbox" id="pv-voice" ${c.voice ? "checked" : ""}> Voix</label><label class="pv-vol">Volume <input type="range" id="pv-vol" min="0" max="100" value="${Math.round(c.vol * 100)}"></label></div></div>`;
  };
  PP.wire = (s, id) => {
    const q = (x) => s.querySelector(x);
    if (q("#pv-talk")) q("#pv-talk").onchange = (e) => E.settings.set("persona.talk", !!e.target.checked);
    if (q("#pv-voice")) q("#pv-voice").onchange = (e) => E.settings.set("persona.voice", !!e.target.checked);
    if (q("#pv-vol")) q("#pv-vol").onchange = (e) => E.settings.set("persona.vol", +e.target.value / 100);
    if (q("#pv-reset")) q("#pv-reset").onclick = () => { PP.echoReset(); const box = q(".pv-prof"); if (box) box.innerHTML = "<h4>Mémoire effacée</h4><p class=\"muted\">Il ne lira plus que les parties jouées à partir de maintenant.</p>"; E.ui.toast("Mémoire d'E.C.H.O. effacée", "ok"); };
    if (q("#pv-combo")) q("#pv-combo").onclick = () => PP.replayCombo(E.settings.get("persona.combo." + id, null));
  };
})();
