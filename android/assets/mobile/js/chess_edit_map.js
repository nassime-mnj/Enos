"use strict";
// CHESS EDIT STUDIO — MAPPING PARTIE <-> AUDIO. Trois étapes, toutes pures (testables sans navigateur) :
//   1. gamePlies(rec)   : rejoue la partie enregistrée (defi.hist : mv=[uci,san,jugement,perte,éval,meilleur], ch=[[coups,bot,texte,type]]) et donne à chaque coup un dramaScore.
//   2. autoSlots / manualSlots : les « emplacements » du montage (temps + coup imposé ou libre) viennent soit de l'analyse audio (mode IA), soit des marqueurs posés à la main.
//   3. build(plies, slots)    : attribue les coups aux emplacements EN GARDANT L'ORDRE DE LA PARTIE (le drop reçoit le coup le plus dramatique, les coups passifs intermédiaires
//      sont joués en accéléré ×8 ou sautés), puis exporte la timeline (rendu mobile) et le manifeste JSON (pont Godot).
(() => {
  const E = window.ENOS;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const STRONG_CHAT = new Set(["bot_brilliant", "h_brilliant", "bot_blunder", "h_blunder", "mate_win", "mate_lose", "elo_up", "r_target", "mate_coming", "minor_lost", "resign_win", "predict_hit", "predict_streak", "seq_hit1", "seq_hit2", "touch_many", "touch_switch", "touch_right", "hesitate_pair", "slow", "hanging", "mate_seen", "forced", "doom", "haunt"]);   // + mind games d'E.N.O.S. : ces moments sont mis en avant dans l'edit (et sa voix y passe en reverb)
  const sqXY = (s) => ({ col: s.charCodeAt(0) - 97, row: 8 - +s[1] });                  // col 0 = colonne a ; row 0 = rangée 8 (en haut pour les Blancs)

  // ---------------------------------------------------------------- 1. les coups et leur dramaScore
  /** Parties des VARIANTES (Élixir, Élixir +, Roulette, 2v2…) : pas de règles standard (poses, cartes, écrasements) -> on lit les actions enregistrées (rec.v.acts) au lieu de rejouer avec chess.js. */
  function variantPlies(rec) {
    const V = rec.v || {}, acts = (V.acts || []).filter((a) => a.k !== "spin" && a.k !== "pass"), out = [], VALX = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0, m: 9, e: 9, g: 3, s: 1 };
    const START = V.start || "4k3/8/8/8/8/8/8/4K3 w - - 0 1", SPN2 = { mk: "mk", rei: "rei", barrel: "barrel", army: "army" };
    acts.forEach((a, i) => {
      const prevFen = i ? out[i - 1].fen : START, drop = a.k === "drop", smash = a.smash || [], special = a.special || "", key = a.key || "good", tags = [];
      let d = 1;
      if (a.cap) { d += 6 + (VALX[a.cap] || 1) * 4; tags.push("capture"); }
      if (smash.length) { d += 22 * smash.length; tags.push("écrasement"); }
      if (special) { d += { mk: 40, rei: 25, army: 30, barrel: 20 }[special] || 15; tags.push(special); }
      if (drop && !special) d += 3;
      const cheat = a.cheat || ""; if (cheat) { d += cheat === "twist" ? 140 : cheat === "kill" ? 110 : cheat === "double" || cheat === "revive" ? 25 : 60; tags.push("illégal"); }
      if (a.elim && a.elim.length) { d += 90 * a.elim.length; tags.push("élimination"); }
      const last = i === acts.length - 1, over = last && (V.over === "mate" || V.over === "smash" || /mate|smash/.test(V.over || ""));
      if (over) { d += 70; tags.push("mat"); }
      if (key === "brilliant") { d += 80; tags.push("brillant"); } else if (key === "blunder") { d += 45; tags.push("gaffe"); } else if (key === "mistake") d += 12; else if (key === "miss") { d += 30; tags.push("manqué"); } else if (key === "forced") tags.push("forcé");
      const prevEv = i ? acts[i - 1].ev : 0; if (a.ev != null) d += Math.min(30, Math.abs(a.ev - (prevEv || 0)) / 20);
      const to = a.to, piece = (a.piece || "p"), color = a.side || "w", fen = a.fen, mapAfter = mapOf(fen);
      out.push({ i, n: i + 1, pid: a.n + ":" + to, fenBefore: prevFen, color, san: a.san || "", uci: a.uci || "@" + to, from: drop ? "" : a.from, to, piece, captured: a.cap || (smash.length ? "p" : ""), promo: a.promo || "", key, loss: a.loss || 0, ev: a.ev == null ? null : a.ev, best: "",
        check: /\+/.test(a.san || "") && !/#/.test(a.san || ""), mate: over || (/#/.test(a.san || "") && cheat !== "twist"), sacrifice: false, boss: special === "mk" && smash.length >= 2, drama: Math.round(d * 10) / 10, tags, cheat, lines: a.say && (cheat || i % 3 === 0) ? [{ bot: a.side === (V.primeSide || "") || V.mode === "prime" ? "prime" : "", text: a.say, kind: cheat ? "prime_cheat" : "prime" }].filter((l) => l.bot) : [], fen, drop, special: SPN2[special] || "", smash, filled: a.filled || [], elim: a.elim || [], variant: true, dropPiece: mapAfter[to] || "", conv: a.conv || "" });
    });
    return out;
  }
  function gamePlies(rec) {
    if (rec.variant) return variantPlies(rec);
    const ch = new Chess(), out = [], chat = rec.ch || [], ids = {};
    "abcdefgh".split("").forEach((f) => ["1", "2", "7", "8"].forEach((r) => { ids[f + r] = f + r; }));                          // identité d'une pièce = sa case de départ, suivie coup après coup
    const transformAt = chat.filter((c) => c[3] === "transform").map((c) => c[0] - 1);
    (rec.mv || []).forEach((m, i) => {
      const uci = m[0], mv = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (!mv) return;
      const pid = ids[mv.from] || mv.from;
      delete ids[mv.from];
      if (mv.flags && mv.flags.indexOf("e") >= 0) delete ids[mv.to[0] + mv.from[1]];
      if (/^O-O/.test(mv.san)) { const rk = mv.from[1], short = mv.to[0] === "g", rf = (short ? "h" : "a") + rk, rt = (short ? "f" : "d") + rk; ids[rt] = ids[rf] || rf; delete ids[rf]; }
      ids[mv.to] = pid;
      const key = m[2] || "good", loss = m[3] | 0, ev = m[4] == null ? null : m[4], prevEv = i && rec.mv[i - 1][4] != null ? rec.mv[i - 1][4] : 0;
      const lines = chat.filter((c) => c[0] - 1 === i).map((c) => ({ bot: c[1], text: c[2], kind: c[3] || "", ...(c[4] ? { voice: c[4] } : {}) }));
      const tags = [];
      let sac = false;                                                                  // sacrifice : pièce ≥ 3 qui arrive sur une case où elle peut être prise par moins forte, ou sans recapture possible
      if (VAL[mv.piece] >= 3 && !mv.captured || (mv.captured && VAL[mv.captured] < VAL[mv.piece] - 1 && VAL[mv.piece] >= 3)) {
        try {
          for (const c of ch.moves({ verbose: true })) {
            if (c.to !== mv.to || !c.captured) continue;
            ch.move(c); const re = ch.moves({ verbose: true }).some((x) => x.to === mv.to && x.captured); ch.undo();
            if (VAL[c.piece] < VAL[mv.piece] || !re) { sac = true; break; }
          }
        } catch (e) { sac = false; }
      }
      if (sac) tags.push("sacrifice");
      let d = 1;
      if (mv.captured) { d += 6 + VAL[mv.captured] * 4; tags.push("capture"); if (VAL[mv.captured] >= 5) tags.push("majeure"); }
      if (/#/.test(mv.san)) { d += 70; tags.push("mat"); } else if (/\+/.test(mv.san)) { d += 14; tags.push("échec"); }
      if (mv.promotion) { d += mv.promotion === "q" ? 40 : 25; tags.push("promotion"); }
      if (/^O-O/.test(mv.san)) d += 3;
      if (sac && key !== "blunder" && loss <= 120) d += 18;
      if (key === "brilliant") { d += 80; tags.push("brillant"); }
      else if (key === "blunder" || loss > 300) { d += 45 + Math.min(30, loss / 40); tags.push("gaffe"); }
      else if (key === "mistake") d += 12;
      else if (key === "miss") { d += 30; tags.push("manqué"); }
      else if (key === "forced") tags.push("forcé");
      else if (key === "best") { d += 6; tags.push("meilleur"); }
      else if (key === "excellent") d += 4;
      if (ev != null) d += Math.min(30, Math.abs(ev - prevEv) / 20);
      if (transformAt.includes(i)) { d += 55; tags.push("boss"); }
      else if (lines.some((l) => STRONG_CHAT.has(l.kind))) { d += 20; tags.push("réplique"); }
      const fenBefore = i ? out[i - 1].fen : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
      out.push({ i, n: i + 1, pid, fenBefore, color: mv.color, san: mv.san, uci, from: mv.from, to: mv.to, piece: mv.piece, captured: mv.captured || "", promo: mv.promotion || "", key, loss, ev, best: m[5] || "", by: m[6] || "",
        check: /[+#]/.test(mv.san), mate: /#/.test(mv.san), sacrifice: sac, alien: !!(rec.clip && rec.clip.alien === i + 1), boss: transformAt.includes(i), drama: Math.round(d * 10) / 10, tags, lines, fen: ch.fen() });
    });
    return out;
  }

  // ---------------------------------------------------------------- 2. emplacements
  const argmax = (pl, lo, hi) => { let b = -1; for (let i = lo; i < hi; i++) if (b < 0 || pl[i].drama > pl[b].drama) b = i; return b; };

  /** Mode IA : introBeats -> montée (coup « boss ») -> DROP (coup le plus dramatique) -> hardBeats -> dernier coup sur le dernier impact. */
  function autoSlots(a, plies) {
    if (!plies.length) return [];
    const S = [], last = plies.length - 1;
    const D = argmax(plies, 0, plies.length), boss = plies.findIndex((p) => p.boss);
    a.introBeats.filter((t) => t < a.buildUpStart - 0.2).forEach((t) => S.push({ t, kind: "intro" }));
    if (boss >= 0 && boss < D) S.push({ t: a.buildUpStart, kind: "boss", ply: boss });
    S.push({ t: a.mainDropTimestamp, kind: "drop", ply: D });
    const hard = a.hardBeats.filter((t) => t > a.mainDropTimestamp + 0.12);
    hard.forEach((t) => S.push({ t, kind: "hard" }));
    if (D < last) {
      const tEnd = hard.length ? hard[hard.length - 1] : Math.min(a.duration - 0.5, a.mainDropTimestamp + 4);
      if (hard.length) S.pop();                                                       // le dernier impact est réservé au coup final (souvent le mat)
      S.push({ t: tEnd, kind: "end", ply: last });
    }
    return S;
  }

  /** Mode manuel : marks = [{t, type: "drop"|"boss"|"brill"|"beat", ply?}] (ply = numéro de demi-coup 1.., choisi par l'utilisateur). */
  function manualSlots(marks, plies) {
    const M = marks.slice().sort((x, y) => x.t - y.t), S = [], used = new Set();
    const brills = plies.filter((p) => p.key === "brilliant").map((p) => p.i), bosses = plies.filter((p) => p.boss).map((p) => p.i);
    M.forEach((m) => {
      const s = { t: m.t, kind: m.type === "brill" ? "brill" : m.type === "beat" ? "hard" : m.type };
      if (m.ply && plies[m.ply - 1]) s.ply = m.ply - 1;
      else if (m.type === "drop") s.ply = argmax(plies, 0, plies.length);
      else if (m.type === "boss" && bosses.length) s.ply = bosses[0];
      S.push(s);
    });
    S.filter((s) => s.kind === "brill" && s.ply == null).forEach((s) => { const k = brills.find((i) => !S.some((x) => x.ply === i)); if (k != null) s.ply = k; });
    S.forEach((s) => { if (s.ply != null) used.add(s.ply); });
    return S;
  }

  // ---------------------------------------------------------------- 3. attribution + timeline
  function assign(plies, slots) {
    const S = slots.slice().sort((a, b) => a.t - b.t);
    let lastP = -1;
    S.forEach((s) => { if (s.ply != null) { if (s.ply <= lastP) s.ply = null; else lastP = s.ply; } });          // ancres incohérentes avec le temps : libérées
    const res = [];
    let a = -1, run = [];
    const flush = (b) => {                                                                                       // run : emplacements libres entre le coup a et le coup b (exclus)
      if (!run.length) return;
      const cand = []; for (let i = a + 1; i < b; i++) cand.push(i);
      const k = Math.min(run.length, cand.length);
      if (k) {
        const pick = cand.slice().sort((x, y) => plies[y].drama - plies[x].drama || x - y).slice(0, k).sort((x, y) => x - y);
        const at = k === run.length ? run.map((_, i) => i) : pick.map((_, i) => Math.round((i * (run.length - 1)) / Math.max(1, k - 1)));
        pick.forEach((p, j) => res.push({ ...run[at[j]], ply: p }));
      }
      run = [];
    };
    S.forEach((s) => { if (s.ply == null) run.push(s); else { flush(s.ply); res.push(s); a = s.ply; } });
    flush(plies.length);
    return res.sort((x, y) => x.ply - y.ply);
  }

  const toneOf = (p) => (p.key === "brilliant" ? "cyan" : p.key === "great" || p.key === "excellent" ? "blue" : p.key === "best" || p.key === "good" ? "green" : p.mate || p.key === "blunder" || p.loss > 300 ? "red" : p.check ? "blue" : "green");           // ROUGE réservé aux gaffes et au mat
  function fxOf(p, s) {
    if (p.boss || s.kind === "boss") return "BOSS_AWAKENING";
    if (p.promo) return "PROMOTION_CUTSCENE";
    if (p.key === "brilliant") return "BRILLIANT_SHOCKWAVE";
    if (p.mate || p.captured || p.check || s.kind === "drop" || s.kind === "end" || s.kind === "hard") return "SHAKE_HEAVY";
    if (p.key === "blunder" || p.loss > 300) return "BLUNDER_RED";
    return "BEAT";
  }
  const textOf = () => "";                                                                           // plus de textes « QUEEN DOWN » / « IT'S OVER » : seuls les badges parlent
  const shotOf = (p, s) => (p.mate || p.key === "blunder" || p.captured === "q" || p.captured === "r" ? "macro" : s.kind === "drop" || p.promo || p.key === "brilliant" ? "hero" : "");
  const SPCUT = { mk: ["MÉGA CHEVALIER !", "m"], rei: ["R.E.I.N.E !", "e"], barrel: ["BARIL DU FOU !", "g"], army: ["L'ARMÉE !", "s"] };
  function cutOf(p, s, botName) {
    if (p.cheat === "kill") return { text: "ÉCHEC ET MAT !", piece: "q", color: p.color, boss: true };
    if (p.variant && p.special && (p.special === "mk" || p.drop)) return { text: SPCUT[p.special][0], piece: SPCUT[p.special][1], color: p.color, boss: p.special === "mk" };
    if (p.promo === "q") return { text: "LA DAME !", piece: "q", color: p.color };
    if (p.boss || s.kind === "boss") return { text: botName || "LE VRAI VISAGE", piece: "k", color: p.color, boss: true };
    if ((s.kind === "drop" || s.kind === "end") && (p.piece === "r" || p.captured === "r") && (p.key === "brilliant" || p.captured)) return { text: "THE ROOK !", piece: "r", color: p.color };
    return null;
  }

  /** Construit la timeline. slots = autoSlots(...) ou manualSlots(...). Retourne {events, duration}. */
  function build(plies, slots, audio) {
    const A = assign(plies, slots), events = [], vocal = (audio && audio.vocalPeaks) || [], dur = (audio && audio.duration) || 60;
    const botName = (p) => { const l = p.lines.find((x) => x.kind === "transform") || p.lines[0]; return l ? (E.botChat && E.botChat.bots[l.bot] ? E.botChat.bots[l.bot].name : l.bot) : ""; };
    const mk = (p, s, extra) => ({ cheat: p.cheat || "", t: s.t, ply: p.i, n: p.n, san: p.san, uci: p.uci, from: p.from, to: p.to, piece: p.piece, color: p.color, captured: p.captured, promo: p.promo, key: p.key, drama: p.drama, tags: p.tags,
      lines: p.lines, fen: p.fen, kind: s.kind, fx: fxOf(p, s), text: textOf(p), shot: shotOf(p, s), tone: toneOf(p), cut: cutOf(p, s, botName(p) ? "GM " + botName(p).toUpperCase() : ""), ...extra });
    A.forEach((s) => {
      const ev = mk(plies[s.ply], s, {});
      if (ev.cut && ev.cut.text === "THE ROOK !") { const v = vocal.find((x) => x >= s.t - 0.2 && x <= s.t + 1.2); if (v != null) ev.cutT = v; }
      events.push(ev);
    });
    // coups passifs : joués en accéléré dans les creux entre deux coups clés (ou simplement sautés quand il n'y a pas la place)
    const passive = [];
    const fill = (from, to, t0, t1) => {
      const m = to - from - 1;                                                       // coups intermédiaires
      if (m <= 0) return;
      const win = t1 - t0, can = Math.max(0, Math.min(m, Math.floor(win / 0.06)));
      if (can < 1) return;
      const list = []; for (let i = to - can; i < to; i++) list.push(i);               // seuls les derniers sont animés, les premiers sont « sautés »
      const step = win / can, ff = m >= 6 ? "ff" + from : "";
      list.forEach((pi, j) => passive.push({ t: +(t0 + j * step).toFixed(3), ply: pi, n: plies[pi].n, san: plies[pi].san, uci: plies[pi].uci, from: plies[pi].from, to: plies[pi].to, piece: plies[pi].piece, color: plies[pi].color,
        captured: plies[pi].captured, fen: plies[pi].fen, kind: "ff", fx: "FASTFORWARD", tone: "green", ffGroup: ff, lines: [] }));
    };
    let prevT = 0.3, prevPly = -1;
    events.forEach((ev) => { fill(prevPly, ev.ply, prevT, ev.t - 0.1); prevT = ev.t + 0.4; prevPly = ev.ply; });
    if (events.length && prevPly < plies.length - 1) fill(prevPly, plies.length, prevT, Math.min(dur, prevT + 6));
    const all = events.concat(passive).sort((x, y) => x.t - y.t || x.ply - y.ply);
    return { events: all, key: events, duration: dur, plies: plies.length };
  }

  // ---------------------------------------------------------------- géométrie légère (sans règles d'échec) : portées, attaquants, menaces, fiche « Power / Speed / Defense / Trick »
  const PV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const mapOf = (fen) => { const m = {}; fen.split(" ")[0].split("/").forEach((r, y) => { let x = 0; for (const c of r) { if (/\d/.test(c)) x += +c; else m[String.fromCharCode(97 + x++) + (8 - y)] = c; } }); return m; };
  const isW = (c) => c === c.toUpperCase();
  /** cases atteintes depuis sq : {moves: cases atteignables (vides ou ennemies), attacks: cases attaquées (pièces ennemies), protects: pièces amies protégées} */
  function reach(map, sq) {
    const pc = map[sq], out = { moves: [], attacks: [], protects: [] };
    if (!pc) return out;
    const t = pc.toLowerCase(), w = isW(pc), f0 = sq.charCodeAt(0) - 97, r0 = +sq[1] - 1, at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? String.fromCharCode(97 + f) + (r + 1) : null);
    const land = (s2) => { if (!s2) return false; const o = map[s2]; if (!o) { out.moves.push(s2); return true; } if (isW(o) !== w) { out.moves.push(s2); out.attacks.push(s2); } else out.protects.push(s2); return false; };
    const slide = (dirs) => dirs.forEach(([a, b]) => { for (let f = f0 + a, r = r0 + b; ; f += a, r += b) if (!land(at(f, r))) break; });
    if (t === "n") [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(([a, b]) => land(at(f0 + a, r0 + b)));
    else if (t === "k") { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) land(at(f0 + a, r0 + b)); }
    else if (t === "p") { const d = w ? 1 : -1; [-1, 1].forEach((a) => { const s2 = at(f0 + a, r0 + d); if (!s2) return; const o = map[s2]; if (o && isW(o) !== w) { out.attacks.push(s2); out.moves.push(s2); } else if (o) out.protects.push(s2); }); const f1 = at(f0, r0 + d); if (f1 && !map[f1]) { out.moves.push(f1); const f2 = at(f0, r0 + 2 * d); if (f2 && !map[f2] && (w ? r0 === 1 : r0 === 6)) out.moves.push(f2); } }
    else { if (t === "r" || t === "q") slide([[1, 0], [-1, 0], [0, 1], [0, -1]]); if (t === "b" || t === "q") slide([[1, 1], [1, -1], [-1, 1], [-1, -1]]); }
    return out;
  }
  /** pièces de la couleur `white` qui attaquent / protègent la case sq */
  function coverers(map, sq, white) { const o = []; for (const s2 of Object.keys(map)) { const p = map[s2]; if (isW(p) !== white || s2 === sq) continue; const r = reach(map, s2); if (r.attacks.includes(sq) || r.protects.includes(sq)) o.push(s2); } return o; }
  /** menaces créées par la pièce arrivée en `to` : pièces ennemies de valeur ≥ 3 attaquées ET (plus fortes qu'elle, ou sans défenseur) ; le roi attaqué (échec) compte toujours. Au plus 3, les plus grosses d'abord. */
  function threatsFrom(fenAfter, to) {
    const map = mapOf(fenAfter), pc = map[to]; if (!pc) return [];
    const w = isW(pc), me = PV[pc.toLowerCase()], r = reach(map, to), list = [];
    r.attacks.forEach((t) => {
      const tp = map[t], tv = PV[tp.toLowerCase()];
      if (tv === 100) { list.push({ from: to, to: t, v: 100 }); return; }
      if (tv < 3) return;
      if (tv > me || coverers(map, t, !w).length === 0) list.push({ from: to, to: t, v: tv });
    });
    return list.sort((a, b) => b.v - a.v).slice(0, 3).map((x) => ({ from: x.from, to: x.to }));
  }
  const NAME_FR = { p: "Pion", n: "Cavalier", b: "Fou", r: "Tour", q: "Dame", k: "Roi" };
  const MOB = { p: 4, n: 8, b: 13, r: 14, q: 27, k: 8 }, BASE = { p: 15, n: 55, b: 60, r: 75, q: 100, k: 35 };
  const r5 = (x) => Math.max(5, Math.min(100, Math.round(x / 5) * 5));
  /** fiche d'une pièce AVANT son coup : Power (valeur + pièces qu'elle menace), Speed (mobilité), Defense (protecteurs), Trick (cibles / fourchette / sacrifice) */
  function pieceStats(fenBefore, sq, sacrifice) {
    const map = mapOf(fenBefore), pc = map[sq]; if (!pc) return null;
    const t = pc.toLowerCase(), w = isW(pc), r = reach(map, sq), tg = r.attacks.filter((s2) => PV[map[s2].toLowerCase()] >= 3 || PV[map[s2].toLowerCase()] === 100);
    const defenders = coverers(map, sq, w).length;
    const power = BASE[t] + Math.min(35, tg.reduce((a, s2) => a + Math.min(9, PV[map[s2].toLowerCase()]) * 4, 0)), speed = (r.moves.length / MOB[t]) * 100 * 1.25, defense = 25 + defenders * 22, trick = 10 + tg.length * 25 + (tg.length >= 2 ? 25 : 0) + (sacrifice ? 30 : 0);
    return { piece: pc, type: t, color: w ? "w" : "b", sq, name: NAME_FR[t], vals: { power: r5(power), speed: r5(speed), defense: r5(defense), trick: r5(trick) } };
  }

  // ---------------------------------------------------------------- 4. RYTHME « VIRAL » : toute la partie, ouverture fluide, accéléré, ralentis + arrêts sur image sur les moments critiques
  // Badges de coup (typographie Chess.com) : gaffe ❓ rouge, erreur ? orange, inexactitude ⁈ jaune, excellent 👍 vert, brillant ‼ cyan néon
  const BADGES = {
    brilliant: { glyph: "‼", label: "BRILLANT", color: "#00f2fe" }, best: { glyph: "👍", label: "EXCELLENT", color: "#7bd64d" }, excellent: { glyph: "👍", label: "EXCELLENT", color: "#7bd64d" },
    inaccuracy: { glyph: "⁈", label: "INEXACTITUDE", color: "#ffd21f" }, miss: { glyph: "✖", label: "MANQUÉ", color: "#ff6b7d" }, forced: { glyph: "»", label: "FORCÉ", color: "#9aa7bd" }, mistake: { glyph: "?", label: "ERREUR", color: "#ff9a1f" }, blunder: { glyph: "❓", label: "GAFFE", color: "#ff2a44" },
  };
  Object.keys(BADGES).forEach((k) => { BADGES[k].img = ({ brilliant: "brilliant", best: "best", excellent: "excellent", inaccuracy: "inaccuracy", miss: "miss", forced: "next", mistake: "mistake", blunder: "blunder" })[k] || ""; });
  Object.assign(BADGES, { book: { glyph: "📖", label: "THÉORIE", color: "#a8896c", img: "book" }, great: { glyph: "!", label: "GRAND COUP", color: "#1bb3ad", img: "great" }, good: { glyph: "✓", label: "BON", color: "#96bc4b", img: "good" } });
  BADGES.best.img = "best"; BADGES.excellent.img = "excellent";
  const VOICE = { q: "the_queen", r: "the_rook", b: "the_bishop", n: "the_knight" };              // samples vocaux de Levy (audio/levy/*.mp3)
  const ELO_OF = { prime: 9999, penoire: 2500, eto: 3650, enos: 3650, naskolit: 3200, ghorghor: 1400, ghorreal: 3200, naskurieux: 1 };
  /** Niveau d'importance d'un coup : 3 = moment clé (arrêt sur image long), 2 = important (ralenti), 1 = notable, 0 = passif (accéléré). */
  function lvlOf(p) {
    if (p.variant) { if (p.cheat) return p.cheat === "twist" || p.cheat === "kill" || p.cheat === "teleport" || p.cheat === "spawn" ? 3 : 2; if (p.mate || p.key === "brilliant" || p.key === "blunder" || (p.elim && p.elim.length) || (p.smash && p.smash.length >= 2) || p.special === "mk") return 3; if (p.special || (p.smash && p.smash.length) || p.captured || p.key === "miss" || p.key === "mistake") return 2; return p.drop ? 1 : p.drama >= 14 ? 1 : 0; }
    if (p.mate || p.key === "brilliant" || p.boss || p.key === "blunder" || p.loss > 300 || p.promo === "q" || p.captured === "q") return 3;
    if (p.check || p.sacrifice || p.promo || p.key === "mistake" || p.key === "miss" || p.drama >= 45 || (p.captured && VAL[p.captured] >= 5)) return 2;
    if (p.captured || p.key === "inaccuracy" || p.key === "best" || p.key === "excellent") return 1;
    return 0;
  }
  // NOM AFFICHÉ : « Toi » n'est jamais écrit sur une vidéo : c'est le prénom du profil (ou « Joueur »).
  const meName = () => { try { const n = E.ai && E.ai.name && E.ai.name(); if (n && n !== "Toi") return String(n); } catch (e) { /* profil absent */ } return "Joueur"; };
  const dispName = (n) => String(n == null ? "" : n).replace(/\bToi\b/g, meName());
  // ICÔNE ALÉATOIRE (30 icônes pixel-art) pour tout joueur qui n'est pas un bot : tirée de la partie + du nom, donc la même dans l'aperçu et dans l'export ; jamais la même pour 2 joueurs d'une vidéo
  const ICONS = 30, hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const iconFor = (rec, name, used) => { const base = (hashS(String((rec && rec.t) || (rec && rec.title) || "") + "|" + name) % ICONS); let k = base; while (used.has(k) && used.size < ICONS) k = (k + 7) % ICONS; used.add(k); return "img/icons/ic" + String(k + 1).padStart(2, "0") + ".png"; };
  // BOTS : ils gardent leur icône d'origine (tête du personnage ; ETO / E.N.O.S. / Stockfish = leur pastille de couleur). Seuls les JOUEURS (humains) reçoivent une icône aléatoire.
  function botLook(name, talk) {
    const bots = (E.botChat && E.botChat.bots) || {}, id = talk && bots[talk] ? talk : Object.keys(bots).find((k) => bots[k].name === name && !bots[k].variant);          // les phases de Raph (raph2, raph3 « E.N.O.S. ») ne remplacent jamais le vrai personnage
    const pick = (b, i) => ({ id: i || "", img: b.img || "", anim: b.anim || "", ph: b.img ? null : b.ph || [String(b.name || name).slice(0, 3).toUpperCase(), "#8d8d97"], b });
    if (id) return pick(bots[id], id);
    if (/^ETO\b/i.test(name) && bots.eto) return pick(bots.eto, "eto");
    if (/^E\.?N\.?O\.?S/i.test(name) && bots.enos) return pick(bots.enos, "enos");
    if (/^Stockfish/i.test(name)) return { id: "stockfish", img: "img/bots/stockfish.png", anim: "", ph: null, b: { name: "Stockfish", img: "img/bots/stockfish.png" } };               // la morue de Stockfish
    if (/^Bot \d+/i.test(name)) return { id: "", img: "", ph: ["SF", "#8d8d97"], b: null };
    return null;
  }
  // BANQUE DE BRUITAGES D'EDIT (js/edit_sfx_data.js) — rôle de chaque son ; « lead » = durée d'élan d'un PRÉ-SON (sa chute tombe pile sur l'impact du coup qui suit)
  const PRE = { sx_mario: 2.1, sx_nowait: 5.05, sx_reload: 0.6, sx_heaven: 4.2 };
  const POOL = {
    mate: ["sx_knockout", "sx_cupdeath", "sx_nba", "sx_amogus", "sx_finish", "sx_mariodeath"],        // échec et mat (+ le choc « finishing hit » sous les annonces)
    matePre: ["sx_mario", "sx_nowait", "sx_reload"],                                  // juste AVANT le mat
    blunder: ["fahh_slow", "sx_gong", "sx_flashbang"],                                // gaffe (flash bang = vrai flash blanc + image figée)
    miss: ["op_gaffe", "sx_awkward"],                                                 // coup manqué
  };
  /** tirage SANS RÉPÉTITION : le son le moins utilisé de la réserve, départage par un hasard figé (graine = la partie) — même vidéo en aperçu et à l'export */
  function sfxDeck(seed) {
    let x = seed >>> 0 || 1; const rnd = () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const used = {};
    return { rnd, used, pick(pool) { const r = pool.map((id) => [id, (used[id] || 0) * 10 + rnd()]).sort((p, q) => p[1] - q[1])[0][0]; used[r] = (used[r] || 0) + 1; return r; } };
  }
  /** sons d'erreur : IMPRÉCISION → « WTF » One Piece ; ERREUR → FAHH ou One Piece « funny 187 » (un coup sur deux) ; COUP MANQUÉ → One Piece « funny 210 » ou « awkward moment » ; GAFFE → FAHH ralenti, GONG ou FLASH BANG (tirés sans répétition). */
  function errSfx(key, t, n, soft, deck) {
    const out = [], alt = (n | 0) % 2 === 1;
    if (key === "inaccuracy") out.push({ t, id: "op_imp", gain: soft ? 1.0 : 1.35, bus: "hit", level: 0.22, ply: n });
    else if (key === "miss") { const id = deck ? deck.pick(POOL.miss) : "op_gaffe"; out.push({ t, id, gain: id === "sx_awkward" ? 1.5 : 1.6, bus: "hit", level: 0.28, ply: n }, { t, id: "thud", gain: soft ? 0.8 : 1.15, bus: "echo", ply: n }); }
    else if (key === "mistake") { out.push(alt ? { t, id: "op_err", gain: 1.45, bus: "hit", level: 0.3, ply: n } : { t, id: "fahh", gain: 1.55, bus: "hit", level: 0.34, ply: n }); out.push({ t, id: "thud", gain: soft ? 0.8 : 1.15, bus: "echo", ply: n }); }
    else if (key === "blunder") { const id = deck ? deck.pick(POOL.blunder) : "fahh_slow"; out.push({ t, id, gain: id === "fahh_slow" ? 1.7 : id === "sx_gong" ? 1.4 : 1.5, bus: "hit", level: id === "sx_flashbang" ? 0.15 : 0.28, ply: n }, { t, id: "thud", gain: 1.5, bus: "echo", ply: n }, { t, id: "thud", gain: 1.2, bus: "hit", level: 0.3, ply: n }); }
    return out;
  }
  function introInfo(rec) {
    const used = new Set();
    const side = (name, color) => {
      const look = botLook(name), ext = color === "w" ? rec.pwImg : rec.pbImg, xe = color === "w" ? rec.pwElo : rec.pbElo, b = look && look.b;
      const img = ext || (look ? look.img : iconFor(rec, name, used));                                            // photo importée > image du bot > (joueur) icône aléatoire
      return { name: dispName(name), id: look ? look.id : "", img, anim: look ? look.anim || "" : "", ph: !img && look ? look.ph : null, icon: !ext && !look, title: b && b.title ? b.title : "", elo: xe != null ? xe : look && look.id && ELO_OF[look.id] != null ? (E.brain && E.brain.tcElo ? E.brain.tcElo(rec.tc, look.id === "eto" || look.id === "enos" ? look.id : "", ELO_OF[look.id]) : ELO_OF[look.id]) : null, human: !look, color };
    };
    const out = { white: side(rec.pw || "Blancs", "w"), black: side(rec.pb || "Noirs", "b"), title: rec.title || "", result: rec.result || "", seed: hashS(String((rec && (rec.t || rec.title)) || "") + "|scene") };
    if (rec.teams && rec.teams.w && rec.teams.b) {                                                              // ÉQUIPES : chaque membre a son avatar
      const mem = (list, color) => list.map((m) => { const look = m.human ? null : botLook(m.name, m.talk), b = look && look.b; return { name: dispName(m.name), img: look ? look.img : iconFor(rec, "m:" + color + m.name, used), anim: look ? look.anim || "" : "", ph: look && !look.img ? look.ph : null, icon: !look, human: !look, elo: m.elo || null, title: b && b.title ? b.title : "" }; });
      out.teams = { w: mem(rec.teams.w, "w"), b: mem(rec.teams.b, "b") };
      out.white.name = dispName(rec.pw); out.black.name = dispName(rec.pb);
    }
    return out;
  }

  /** bruitages + voix d'une liste d'événements (calés sur l'impact de chaque coup). Variété : chaque rôle a une RÉSERVE de sons tirés sans répétition ; chaque voix de Levy au plus UNE fois par partie. */
  function sfxFor(ev, opts) {
    const sfx = [], deck = sfxDeck(opts.seed != null ? opts.seed : hashS(ev.map((e) => e.san || "").join(" ")));
    const real = (e) => e.kind !== "ff" && !e.soft, illegalOf = (e) => e.illegal || (!!e.cheat && e.cheat !== "double" && e.cheat !== "revive");
    ev.forEach((e) => {
      const id = e.cheat === "twist" ? "mate" : e.mate ? "mate" : e.promo ? "promote" : e.check ? "check" : e.captured ? "capture" : "move";
      // bruitages LOURDS avec écho spatial (delay 140 / 280 ms, feedback 0,38, passe-haut 200 Hz) et +3 dB au-dessus de la musique (gain 1,35) ; couches synthétisées : bois + sub-bass (prise), cristal (échec), explosion grave (mat)
      const g = e.kind === "ff" ? 0.5 : e.soft ? 0.9 : 1.35;
      // HIÉRARCHIE : coup normal / prise = bois MAT et SEC (pas d'écho) ; échec = cristal aigu AVEC écho ; promotion / mat = écho ; brillant / sacrifice = tonnerre ou boom cinéma + voix ; « THIS IS THE WAY » = SEULEMENT l'outro de victoire
      const wet = id === "check" || id === "mate" || id === "promote";
      sfx.push({ t: e.impact, id, gain: wet ? g : Math.min(g, 1.2), bus: wet ? "echo" : "sfx", ply: e.n, duck: wet && !e.soft && e.kind !== "ff" });
      if (real(e)) { if (id === "capture") sfx.push({ t: e.impact, id: "thud", gain: 1.0, bus: "sfx", ply: e.n }); else if (id === "check") sfx.push({ t: e.impact, id: "crystal", gain: 1.1, bus: "echo", ply: e.n }); else if (id === "mate") sfx.push({ t: e.impact, id: "mateboom", gain: 1.35, bus: "echo", ply: e.n }); }
      if (e.mate && real(e) && e.cheat !== "twist" && opts.voices !== false) {                                                    // ÉCHEC ET MAT : un son de la réserve (KO Cuphead, mort Cuphead, klaxon NBA, Among Us, Smash, mort de Mario) ; les annonces ont le choc « finishing hit » dessous
        const m = deck.pick(POOL.mate); e.mateSnd = m;
        sfx.push({ t: +(e.impact + (m === "sx_finish" || m === "sx_cupdeath" ? 0 : 0.12)).toFixed(3), id: m, gain: m === "sx_nba" ? 1.15 : 1.45, bus: "hit", level: 0.25, ply: e.n });
        if (m === "sx_knockout" || m === "sx_nba" || m === "sx_amogus" || m === "sx_mariodeath") sfx.push({ t: e.impact, id: "sx_finish", gain: 1.1, bus: "echo", ply: e.n });
      }
      if (opts.prime && e.kind !== "ff" && illegalOf(e) && e.captured) { sfx.push({ t: e.impact, id: "sx_gunshot", gain: 1.5, bus: "hit", level: 0.3, ply: e.n }); e.gunshot = true; }       // CHATGPT PRIME : prise aberrante = coup de feu
      if (e.key === "brilliant") sfx.push({ t: +(e.impact + 0.02).toFixed(3), id: "brilliant", gain: 0.9, bus: "sfx", ply: e.n });
      if (e.drop && e.special === "mk") { sfx.push({ t: Math.max(0, +(e.impact - 1.9).toFixed(3)), id: "sx_mkevo", gain: 1.3, bus: "hit", level: 0.35, ply: e.n }); sfx.push({ t: Math.max(0, +(e.impact - 0.55).toFixed(3)), id: "sx_mkhuuu", gain: 1.6, bus: "hit", level: 0.3, ply: e.n }); }      // MÉGA CHEVALIER (Élixir / Clash Royale) : évolution, puis « huuu » du saut qui retombe sur l'impact
      if (e.slowKnight) { sfx.push({ t: +(e.impact - e.dur / 1000).toFixed(3), id: "horse", gain: 1.9, bus: "epic", ply: e.n }); sfx.push({ t: e.impact, id: "mateboom", gain: 1.5, bus: "echo", ply: e.n }); sfx.push({ t: e.impact, id: "thud", gain: 1.6, bus: "echo", ply: e.n }); }      // hennissement épique avec beaucoup d'écho pendant le vol, puis GROS impact à l'atterrissage
      if (e.kind !== "ff" && !e.forced) {                                                              // erreurs : FAHH / One Piece / gong / flash bang / awkward ; ça FRAPPE (impact grave) comme les autres bruitages
        errSfx(e.key, e.impact, e.n, e.soft, deck).forEach((x) => { sfx.push(x); if (x.id === "sx_flashbang") e.flashbang = true; });
      }
    });
    { let lastU = -99, nU = 0;                                                                         // EXCELLENT COUP : le « ding » Undertale (au plus 3, espacés de 3 s, jamais sur un coup qui a déjà son gros son)
      ev.forEach((e) => { if (!real(e) || !["great", "excellent", "best"].includes(e.badge ? (e.badge.img || "") : e.key) || e.mate || e.bigMove || nU >= 3 || e.impact - lastU < 3) return; sfx.push({ t: +(e.impact + 0.03).toFixed(3), id: "sx_undertale", gain: 1.25, bus: "sfx", ply: e.n }); lastU = e.impact; nU++; }); }
    ev.forEach((e) => {                                                                              // impact sonore de la fiche de stats : coup grave puis « whoosh » de sortie
      if (e.stats && e.pre > 0) { sfx.push({ t: +e.t.toFixed(3), id: "boom", gain: 1.1, bus: "sfx", ply: e.n }); sfx.push({ t: +(e.t + e.pre - 0.3).toFixed(3), id: "whoosh", gain: 0.7, bus: "sfx", ply: e.n }); }
    });
    if (opts.voices) {                                                                               // VOIX DE LEVY : UNIQUEMENT sur les coups BRILLANTS, une seule par coup, et CHAQUE voix une seule fois par partie (2 tours brillantes = un seul « THE ROOK »)
      const chosen = [], said = new Set();
      ev.filter((e) => e.key === "brilliant" && !e.alien).forEach((e) => { if (chosen.every((x) => Math.abs(x.impact - e.impact) >= 2.4)) chosen.push(e); });
      let lastVoice = null, nB = 0;                                                                  // dernier coup ayant eu une voix / un son de sacrifice
      ev.filter((e) => e.key === "brilliant").forEach((e) => {
        if (e.alien) {                                                                               // ALIEN GAMBIT : le sacrifice du cavalier = l'enregistrement, avec un écho ÉPIQUE
          sfx.push({ t: +(e.impact + 0.02).toFixed(3), id: "rec", gain: 1.5, bus: "epic", ply: e.n }); lastVoice = e.n; return;
        }
        const c = chosen.includes(e), vid = VOICE[e.piece], speak = c && vid && !said.has(vid);
        if (lastVoice != null && e.n - lastVoice >= 3 && !speak) sfx.push({ t: +(e.impact + 0.06).toFixed(3), id: "witty", gain: 1.3, bus: "sfx", ply: e.n });      // voix de sacrifice jouée au moins 3 coups avant : le nouveau brillant a le « witty alien »
        sfx.push({ t: e.impact, id: nB % 2 === 0 || !speak ? "sx_boom" : "mateboom", gain: 1.3, bus: "echo", ply: e.n }); nB++;                                                 // BOOM CINÉMA (collatéral) ou tonnerre grave, en alternance
        if (speak) { said.add(vid); sfx.push({ t: +(e.impact + 0.04).toFixed(3), id: vid, gain: vid === "the_rook" ? 3.2 : 1.3, wet: vid === "the_rook" ? 2.2 : 1, bus: "voice", level: 0.4, ply: e.n }); lastVoice = e.n; }     // voix de la pièce ; musique à −8 dB (sidechain)
      });
    }
    // VOIX D'E.N.O.S. (mind games) sur les moments choquants de SA partie : la phrase réellement dite pendant la partie, ralentie + grande REVERB (bus « voice »)
    if (opts.voices !== false && E.botVoice) {
      const SHOCK = /^(predict|seq_|touch_|hesitate_pair|slow|hanging|haunt|doom|mate_|forced|memory_|h_blunder|bot_brilliant|h_brilliant|winning|resign_win|check)/;
      let lastV = -99, nV = 0;
      ev.forEach((e) => {
        if (nV >= 5 || !e.lines || !e.lines.length || e.impact - lastV < 3) return;
        const l = e.lines.find((x) => x.voice && x.bot === "enos" && SHOCK.test(x.kind || "")); if (!l) return;
        let t = e.impact + 0.35; const busy = sfx.filter((s) => s.bus === "voice" && Math.abs(s.t - t) < 2.2); if (busy.length) t = Math.max(...busy.map((s) => s.t)) + 2.2;
        sfx.push({ t: +t.toFixed(3), id: "bv:" + l.voice, gain: 1.6, wet: 2.4, bus: "voice", level: 0.35, ply: e.n, enos: true }); lastV = t; nV++;
      });
    }
    // PRÉ-SONS (dernier passage : ils ne doivent rien recouvrir) — brillant : « Made in Heaven » sur le coup clé, « reload » sur un autre ; mat : Mario « oh nooo », « no no wait wait » ou « reload »
    if (opts.voices !== false) {
      const busy = (a, b) => sfx.some((x) => x.t > a + 0.05 && x.t < b - 0.08 && (x.bus === "hit" || x.bus === "voice" || x.bus === "epic" || x.pre));
      const tryPre = (e, list) => { for (const id of list) { const st = e.impact - PRE[id]; if (st < (opts.introEnd || 0) + 0.2 || busy(st, e.impact)) continue; sfx.push({ t: +st.toFixed(3), id, gain: id === "sx_reload" ? 1.5 : 1.25, bus: "hit", level: 0.35, pre: true, ply: e.n }); deck.used[id] = (deck.used[id] || 0) + 1; e.preSnd = id; return id; } return ""; };
      const br = ev.filter((e) => e.key === "brilliant" && real(e) && !e.alien && !e.slowKnight), hero = br.slice().sort((a, b) => (b.kind === "drop") - (a.kind === "drop") || (b.drama || 0) - (a.drama || 0))[0];
      if (hero) tryPre(hero, ["sx_heaven", "sx_reload"]);
      for (const e of br.filter((x) => x !== hero && x.kind !== "drop")) if (!deck.used.sx_reload && tryPre(e, ["sx_reload"])) break;                           // « reload » : UNE seule fois sur un autre brillant (jamais en boucle)
      ev.filter((e) => e.mate && real(e) && e.cheat !== "twist").forEach((e) => { const first = deck.pick(POOL.matePre); deck.used[first] = Math.max(0, deck.used[first] - 1); tryPre(e, [first].concat(POOL.matePre.filter((x) => x !== first).sort((a, b) => PRE[a] - PRE[b])).filter((x) => !deck.used[x])); });                // jamais un pré-son déjà entendu dans la vidéo
    }
    if (E.packEdit && opts.pack !== "") {                                                            // 1.177 : pack du skin (Rocket League / League of Legends, privé) : ses sons dans la vidéo
      const pk = opts.pack || E.packEdit.id(); if (pk && E.packEdit.sounds()) E.packEdit.sfx(ev, pk, opts.me).forEach((x) => sfx.push(x));
    }
    sfx.sort((a, b) => a.t - b.t);
    return sfx;
  }

  const primeOf = (rec) => ({ prime: rec.pw === "ChatGPT Prime" || rec.pb === "ChatGPT Prime", primeSide: rec.pw === "ChatGPT Prime" ? "w" : rec.pb === "ChatGPT Prime" ? "b" : "" });
  /** INTRO : « Thank you! » de Cuphead à l'ouverture ; NULLE : Bob l'éponge déçu sur l'écran de fin */
  function bookends(sfx, opts, introEnd, outT, rec, noWinner) {
    if (opts.voices === false) return;
    if (opts.intro && introEnd > 1.2) sfx.push({ t: 0.25, id: "sx_thankyou", gain: 1.2, bus: "hit", level: 0.45, pre: true, ply: -1 });
    if (noWinner && /1\/2|½|nulle|draw|pat/i.test(String((rec && rec.result) || ""))) sfx.push({ t: +(outT + 0.2).toFixed(3), id: "sx_sad", gain: 1.4, bus: "hit", level: 0.3, pre: true, ply: -1, outro: true });
  }
  /** FENÊTRES DE GROOVE : séries de kicks FORTS (force ≥ 0,45) séparés d'au plus 2,6 s, d'au moins 8 s ; [{a, b, count}] (temps de la MUSIQUE) */
  function grooveSegments(audio) {
    const K = (audio.kicks || []).filter((k) => k[1] >= 0.45), seg = []; let cur = null;
    K.forEach((k) => { if (cur && k[0] - cur.b <= 2.6) { cur.b = k[0]; cur.count++; } else { if (cur) seg.push(cur); cur = { a: k[0], b: k[0], count: 1 }; } });
    if (cur) seg.push(cur);
    return seg.filter((q) => q.b - q.a >= 8 && q.count >= 8);
  }
  /**
   * SYNCHRO SUR L'ÉNERGIE DE LA MUSIQUE (remplace les coups « posés au hasard dans le calme »).
   *  1. On choisit la plus longue fenêtre de GROOVE de la musique (pas de plage morte, pas de break de 12 s) et on y fait démarrer la musique (musicStart > 0) : la carte d'intro VS couvre la montée,
   *     le 1er coup tombe sur le 1er vrai kick.
   *  2. Un coup ne tombe QUE sur un vrai pic de basse (force ≥ 0,5 ; ≥ 0,35 si aucun fort à moins de 1,2 s) — jamais dans un passage calme.
   *  3. L'espacement suit l'énergie : intense = coups resserrés (~0,6 s), plus calme = coups qui respirent (jusqu'à 1,85 s) ; coups brillants / gaffes = pause (hero moment).
   *  4. TOUS les coups brillants / sacrifices sont montrés (avec leur cutscene), plus les gaffes, le mat et le début ; le reste est rempli par ordre d'importance tant que ça tient, les coups sautés passent en
   *     « avance rapide » juste avant le kick suivant.
   */
  function buildSyncEnergy(plies, rec, audio, opts, L) {
    const n = plies.length, INTRO = opts.intro ? 3.8 : 0, segs = grooveSegments(audio); if (!segs.length || !n) return null;
    const seg = segs.reduce((b, q) => ((q.b - q.a) >= (b.b - b.a) ? q : b), segs[0]);
    const ms = Math.max(0, +(seg.a - (INTRO + 0.35)).toFixed(3)), V = (t) => +(t - ms).toFixed(3);
    const K = (audio.kicks || []).filter((k) => k[0] >= seg.a - 0.05 && k[0] <= seg.b + 0.4).map((k) => [V(k[0]), k[1]]), SK = K.filter((k) => k[1] >= 0.5), MK = K.filter((k) => k[1] >= 0.35);
    const audioLen = (audio.duration || seg.b + 3) - ms, tLast = Math.min(V(seg.b) + 0.5, audioLen - 2.3), tFirst = Math.max(INTRO + 0.3, V(seg.a)); if (!SK.length || tLast <= tFirst + 2) return null;
    const en = (v) => { const a = audio.energy; if (!a || !a.v || !a.v.length) return 0.7; return a.v[Math.max(0, Math.min(a.v.length - 1, Math.floor((v + ms) / a.hop)))]; };
    const gapAt = (v) => Math.max(0.5, Math.min(1.85, 1.85 - 1.35 * Math.min(1, en(v))));
    const kickAfter = (tMin) => { const a = SK.find((k) => k[0] >= tMin), b = MK.find((k) => k[0] >= tMin); return a && (!b || a[0] <= b[0] + 1.2) ? a : b || a || null; };
    const isHero = (i) => plies[i].key === "brilliant" || (L[i] >= 3 && !!plies[i].sacrifice), isBl = (i) => plies[i].key === "blunder" && !isHero(i), KN_S = 1.15, isKn = (i) => plies[i].key === "brilliant" && plies[i].piece === "n";
    const score = (i) => plies[i].drama + (L[i] >= 3 ? 40 : L[i] >= 2 ? 15 : 0) + (i === n - 1 ? 60 : 0), dtOf = (m) => Math.max(0.06, Math.min(0.14, 3.5 / Math.max(1, m)));
    const ANN = 1.0, isCheat = (i) => !!plies[i].cheat && plies[i].cheat !== "double" && plies[i].cheat !== "twist";              // CHATGPT PRIME : coup aberrant = flèche annoncée 1 s AVANT, puis le coup, puis 1,6 s pour lire
    const holdOf = (i, t) => (isHero(i) ? (plies[i].piece === "r" ? 1.8 : 1.6) : isBl(i) ? 1.7 : isCheat(i) ? 1.6 : gapAt(t));
    const layout = (set) => {
      const out = []; let prevT = -9, prevI = -1;
      for (const i of set) {
        const m = i - prevI - 1, burst = m > 0 ? m * dtOf(m) : 0; let need = prevI < 0 ? tFirst + (m > 0 ? burst + 0.4 : 0) : prevT + holdOf(prevI, prevT) + (m > 0 ? burst + 0.4 : 0);
        if (prevI >= 0 && isKn(i)) need = Math.max(need, prevT + KN_S + 0.25);
        if (isCheat(i)) need += ANN;
        const k = kickAfter(need); if (!k || k[0] > tLast + (i === n - 1 ? 0.3 : 0)) return null;
        out.push({ i, t: k[0], m, burst, p: k[1] }); prevT = k[0]; prevI = i;
      }
      return out;
    };
    const tryset = (idxs) => { const s = Array.from(new Set(idxs)).sort((a, b) => a - b); return layout(s) ? s : null; };
    const mand = []; for (let i = 0; i < n; i++) if (isHero(i) || isBl(i) || isCheat(i)) mand.push(i); mand.push(n - 1);
    const openN = Math.min(n, 6), open = Array.from({ length: openN }, (_, i) => i);
    let set = tryset(mand.concat(open)) || tryset(mand.concat(open.slice(0, 3))) || tryset(mand) || tryset(mand.filter(isHero).concat([n - 1])) || tryset([n - 1]); if (!set) return null;
    const rest = []; for (let i = 0; i < n; i++) if (!set.includes(i)) rest.push(i); rest.sort((a, b) => score(b) - score(a));
    for (const i of rest) { const cand = tryset(set.concat(i)); if (cand) set = cand; }
    const lay = layout(set), heroes = set.filter(isHero), dropI = heroes.length ? heroes.reduce((b, i) => (plies[i].drama > plies[b].drama ? i : b), heroes[0]) : set.reduce((b, i) => (score(i) > score(b) ? i : b), set[0]), sched = [];
    lay.forEach((q) => {
      if (q.m > 0) { const dd = dtOf(q.m), st = q.t - 0.4 - q.burst - (isCheat(q.i) ? ANN : 0); for (let j = 0; j < q.m; j++) sched.push({ i: q.i - q.m + j, t: +(st + (j + 1) * dd).toFixed(3), dur: Math.round(Math.min(140, dd * 950)), kind: "ff", soft: true }); }
      const room = sched.length ? q.t - sched[sched.length - 1].t : 9;                                                                  // DÉPLACEMENT VISIBLE : 300 ms (coup clé) / 200 ms, jamais plus que la moitié de l'écart avec le coup précédent
      sched.push({ i: q.i, t: +q.t.toFixed(3), dur: isKn(q.i) ? Math.round(KN_S * 1000) : isCheat(q.i) ? 380 : q.i < openN && !isHero(q.i) ? 240 : Math.round(Math.max(90, Math.min(isHero(q.i) ? 300 : 200, room * 450))), kind: q.i === dropI ? "drop" : "crit", soft: q.i < openN && !isHero(q.i) && q.i !== dropI, kn: isKn(q.i) });
    });
    sched.sort((a, b) => a.i - b.i);
    const bots = (E.botChat && E.botChat.bots) || {}, botLine = (i) => { for (let k = i; k >= Math.max(0, i - 6); k--) { const l = plies[k].lines.find((x) => x.bot && bots[x.bot]); if (l) return l; } return null; };
    const D = lay.find((q) => q.i === dropI).t, r = assembleSync(plies, rec, opts, L, sched, { D, INTRO, h: dropI, botLine, beatsAll: K.map((k) => k[0]), musicStart: ms });
    r.energy = { musicStart: ms, window: [seg.a, seg.b], shown: set.length, heroes: heroes.length, kicks: lay.map((q) => [q.i, q.t, q.p]) }; return r;
  }
  /**
   * HARD-SYNC : le montage est CALÉ sur les impacts de basse de la musique (fenêtres de 10 ms). Le coup clé (brillant / sacrifice) tombe EXACTEMENT sur le drop ; avant lui les coups importants tombent sur les temps de l'intro
   * (≥ 450 ms d'écart), les autres sont SAUTÉS (le plateau saute à la bonne position) ou joués en 60 ms sur les hi-hats ; après lui chaque kick (≥ 220 ms) reçoit un coup. Un coup dure 70 ms ; l'impact (zoom + rotateZ,
   * flou, flash, secousse) part à la milliseconde du kick. Aucun « ×8 », aucun glissement lent.
   */
  function buildSync(plies, rec, audio, opts, L) {
    const n = plies.length, D = audio.dropTime || audio.mainDropTimestamp || 0, beatsAll = (audio.introBeats || []).concat(audio.hardBeats || []).sort((a, b) => a - b);
    const INTRO = opts.intro ? 3.8 : 0, t00 = INTRO + 0.05, rawIntro = (audio.introBeats || []).filter((b) => b >= t00 && b < D - 0.4), post = (audio.hardBeats || []).filter((b) => b > D + 0.12), hats = (audio.hats || []).filter((b) => b >= t00);
    const botLine = (i) => { for (let k = i; k >= Math.max(0, i - 6); k--) { const l = plies[k].lines.find((x) => x.bot && E.botChat && E.botChat.bots[x.bot]); if (l) return l; } return null; };
    const score = (i) => plies[i].drama + (L[i] >= 3 ? 40 : L[i] >= 2 ? 15 : 0) + (i === n - 1 ? 60 : 0);
    const pick = (idxs, k) => (idxs.length <= k ? idxs.slice() : idxs.map((i) => ({ i, s: score(i) })).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.i).sort((a, b) => a - b));
    const spread = (list, k) => (k >= list.length ? list.slice() : k <= 0 ? [] : Array.from({ length: k }, (_, j) => list[Math.round((j * (list.length - 1)) / Math.max(1, k - 1))]));       // k temps répartis du 1er au dernier (le dernier tombe juste avant le drop)
    // ---- LOI DE DISTRIBUTION (continuité) : INTRO calme (1,1–1,6 s / coup, glissement 240 ms) → MONTAGE ACCÉLÉRÉ LISIBLE des coups intermédiaires (toutes les ≤140 ms, caméra fixe à plat, zéro effet) → pause → DROP = 1er tournant → coups INTENSES sur les vrais temps forts (0,65–0,90 s), avec un « HERO MOMENT » de 1,6–1,8 s après chaque coup brillant / THE ROOK
    let h = 0; const sched = [], clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), real = !!(audio.duration && !audio.synthetic), E0 = real ? audio.duration - 2.0 : 0;
    // LONGUE MUSIQUE : la partie remplit toute la musique. 2 drops (≥ 5 s d'écart) : 1er drop = tournant sur un coup NORMAL (ouverture calme avant), 2e drop = drop principal (final : sacrifice + mat)
    const dropsAll = (audio.drops || []).filter((x) => x > t00 + 4 && x < D - 5), D1 = dropsAll.length ? dropsAll[dropsAll.length - 1] : 0, twoD = D1 > 0;
    const minTail = Math.min(12, Math.max(1, n - 1)), tpre = D - 0.6 - t00, stretch = real && E0 - D > 6 && tpre > 12;       // musique longue : on étire le rythme AVANT le drop (jamais de plateau figé > 3 s) et on garde 0,65–0,90 s / coup après
    const tailMax = real ? clampN(Math.min(Math.floor((E0 - D) / 0.8), stretch ? n - Math.ceil(tpre / 2.0) : 34), minTail, 34) : 22, tailLen = Math.max(minTail, Math.min(tailMax, n - Math.min(4, n - 1)));
    const lo = Math.max(Math.min(4, n - 1), n - tailMax), hi = Math.max(lo, n - minTail); let start = n - tailLen; for (let i = lo; i <= hi; i++) if (score(i) > score(start)) start = i;       // meilleur tournant / sacrifice / coup illégal parmi les départs possibles
    const KN_S = 1.15, isKn = (i) => plies[i].key === "brilliant" && plies[i].piece === "n", kd0 = isKn(start) ? KN_S : 0, DP = D - kd0;     // SACRIFICE DE CAVALIER BRILLANT : saut net (1,15 s : élan, bond, atterrissage) sur le « horse sound », impact à l'atterrissage
    const avail = Math.max(2, DP - 0.6 - t00), ffDt = (M) => clampN(3.5 / Math.max(1, M), 0.06, 0.14);
    let calmN = Math.min(twoD ? 10 : 8, start);
    if (twoD) calmN = clampN(Math.floor((D1 - 1.3 - t00) / 1.3) + 1, Math.min(2, start), Math.min(10, start)); 
    else for (; calmN > Math.min(2, start); calmN--) { const M = start - calmN, need = (calmN - 1) * 1.1 + (M ? M * ffDt(M) + 1.3 : 0) + 0.3; if (need <= avail) break; }
    const R0 = start - calmN, SPC = stretch ? 2.4 : 1.6, calmSp = twoD ? clampN((D1 - 1.3 - t00) / Math.max(1, calmN - 1), 1.1, SPC) : clampN(calmN > 1 ? (avail - (R0 ? ffDt(R0) * R0 + 1.6 : 0)) / (calmN - 1) : 1.3, 1.1, SPC);
    let prevT = -9, lastCalm = t00; for (let k = 0; k < calmN; k++) { const ideal = t00 + k * calmSp, nb = rawIntro.filter((x) => Math.abs(x - ideal) < 0.2 && x - prevT >= 1.1 && x - prevT <= SPC).sort((p, q) => Math.abs(p - ideal) - Math.abs(q - ideal))[0], tk = k === 0 ? ideal : nb != null ? nb : Math.min(prevT + SPC, Math.max(ideal, prevT + 1.1)); sched.push({ i: k, t: +tk.toFixed(3), dur: 240, kind: "crit", soft: true }); prevT = tk; lastCalm = tk; }
    // PHASE NORMALE (coups à rythme normal, 1,1–1,5 s) entre l'ouverture calme et le montage accéléré ; avec 2 drops, elle commence EXACTEMENT sur le 1er drop
    const midStart = twoD ? D1 : lastCalm + 1.3, ffD = (M) => M * ffDt(M);
    let Mid = 0; for (let m = R0; m >= 1; m--) { const M = R0 - m, need = (m - 1) * 1.1 + (M ? ffD(M) + 1.3 : 0) + 0.9; if (need <= DP - midStart) { Mid = m; break; } }
    if (!real && !twoD) Mid = 0;                                                                                  // sans musique réelle : comportement d'origine (le montage accéléré couvre tout)
    const M = R0 - Mid, dt = ffDt(M), ffDur = M * dt;
    let lastMid = lastCalm; if (Mid > 0) { const midSp = clampN(((DP - 0.9 - midStart) - (M ? ffDur + 1.3 : 0)) / Math.max(1, Mid - 1), 1.1, stretch ? 2.9 : 1.5); let pm = -9; for (let k = 0; k < Mid; k++) { const ideal = midStart + k * midSp, nb = beatsAll.filter((x) => Math.abs(x - ideal) < 0.2 && x - pm >= 1.0).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0], tk = k === 0 ? midStart : nb != null ? nb : Math.max(ideal, pm + 1.0); sched.push({ i: calmN + k, t: +tk.toFixed(3), dur: 200, kind: k === 0 && twoD ? "drop1" : "mid" }); pm = tk; lastMid = tk; } }
    if (M > 0) { const ffStart = Math.max(lastMid + 1.3, DP - 0.7 - ffDur), dd = Math.min(dt, Math.max(0.06, (DP - 0.5 - ffStart) / M)); for (let j = 0; j < M; j++) sched.push({ i: calmN + Mid + j, t: +(ffStart + (j + 1) * dd).toFixed(3), dur: Math.round(Math.min(140, dd * 950)), kind: "ff", soft: true }); }   // montage accéléré lisible
    const isHero = (i) => plies[i].key === "brilliant" || (L[i] >= 3 && !!plies[i].sacrifice), isBl = (i) => plies[i].key === "blunder" && !isHero(i), heroCount = plies.slice(start).filter((p, k) => isHero(start + k) || isBl(start + k)).length;
    let tt = D || (post[0] || 2); const ts = audio.duration && !audio.synthetic ? clampN((audio.duration - 2.0 - tt - heroCount * 1.7) / Math.max(1, tailLen - heroCount), 0.65, 0.9) : 0.75;
    let lastT = -9;
    for (let i = start; i < n; i++) {
      if (isKn(i) && i !== start) tt = Math.max(tt, lastT + KN_S + 0.25);
      sched.push({ i, t: +tt.toFixed(3), dur: isKn(i) ? Math.round(KN_S * 1000) : 90, kind: i === start ? "drop" : "crit", kn: isKn(i) }); lastT = tt;
      if (isBl(i) && i < n - 1) tt += 1.7;                                                                                                            // GAFFE : PAUSE — le plateau reste figé, le FAHH ralenti sonne en entier avant la réponse
      else if (isHero(i) && i < n - 1) { const gap = plies[i].piece === "r" ? 1.8 : 1.6; tt += gap; }                                                                      // HERO MOMENT : le plateau reste verrouillé, le coup de réponse ne tombe qu'une fois le cri terminé
      else { const nb = post.filter((x) => x >= tt + 0.65 && x <= tt + 0.9).sort((p, q) => Math.abs(p - tt - ts) - Math.abs(q - tt - ts))[0]; tt = nb != null ? nb : tt + ts; }
    }
    h = start;
    sched.sort((a, b) => a.i - b.i);
    return assembleSync(plies, rec, opts, L, sched, { D, INTRO, h, botLine, beatsAll });
  }

  /** assemble les événements à partir d'un planning [{i, t(impact), dur, kind, cam?, vfx?, badge?}] (auto ou script Gemini) : badges, effets, cutscenes, sons, outro (2,0 s après le dernier coup) */
  function assembleSync(plies, rec, opts, L, sched, c) {
    const { D, INTRO, h, botLine, beatsAll } = c, n = plies.length, script = c.script || null;
    const botName = (p) => { const l = p.lines.find((x) => x.kind === "transform") || p.lines[0]; return l ? (E.botChat && E.botChat.bots[l.bot] ? E.botChat.bots[l.bot].name : l.bot) : ""; };
    const ev = [], bots = (E.botChat && E.botChat.bots) || {}; let lastShown = -1;
    const primeSide = rec.mode === "prime" ? (rec.pw === "ChatGPT Prime" ? "w" : rec.pb === "ChatGPT Prime" ? "b" : "") : "";
    sched.forEach((q) => {
      const p = plies[q.i], key = p.key, lvl = L[q.i], big = q.kind === "drop", sl = { kind: q.kind }, soft0 = !!q.soft, prevP = q.i ? plies[q.i - 1] : null;
      const forced = !soft0 && q.kind !== "ff" && !!prevP && (key === "forced" || (p.piece === "k" && !!prevP.check && p.color !== prevP.color)), soft = soft0 || forced, qdur = forced ? 240 : q.dur;                       // coup de réponse FORCÉ du perdant (le roi qui fuit) : aucun effet, aucun badge
      const boss = !soft && !!(p.from && !p.drop && q.kind !== "ff" && p.mate && q.i === n - 1), bigMove = !soft && q.kind !== "ff" && (key === "brilliant" || (!!p.sacrifice && L[q.i] >= 3)), blunderHold = !soft && q.kind !== "ff" && key === "blunder" && !bigMove, lead = boss ? 0.25 : bigMove ? 0.12 : 0;                         // coup brillant / sacrifice : 120 ms d'ANTICIPATION avant l'impact
      let dk = key; if (key === "good" || key === "book" || !BADGES[key]) dk = p.captured && ["q", "r", "b", "n"].includes(p.captured) ? "best" : p.check || p.mate ? "great" : p.captured ? "excellent" : "";             // palette complète : ★ ! !! ?! ? ?? — jamais le ✓ vert sur tout
      if (q.badge) dk = q.badge === "NONE" ? "" : ({ BOOK: "book", BRILLIANT: "brilliant", GREAT: "great", BEST: "best", EXCELLENT: "excellent", GOOD: "good", INACCURACY: "inaccuracy", MISTAKE: "mistake", BLUNDER: "blunder", MISS: "miss", FORCED: "forced" })[String(q.badge).toUpperCase()] || dk;
      if (forced) dk = "";
      if (bigMove && !q.badge) dk = "brilliant";                                                                                  // sacrifice = badge « !! » cyan officiel
      let bd = null; if (dk && BADGES[dk] && q.kind !== "ff") bd = BADGES[dk];
      const bl = p.lines.find((x) => x.bot && bots[x.bot] && bots[x.bot].img) || null, cheat = p.cheat || "", illegal = !!cheat && cheat !== "double" && cheat !== "revive";
      const e = { cheat, alien: !!p.alien, t: +(q.t - qdur / 1000 - lead).toFixed(3), ply: p.i, n: p.n, pid: p.pid, san: p.san, uci: p.uci, from: p.from, to: p.to, piece: p.piece, color: p.color, captured: p.captured, promo: p.promo, key, drama: p.drama, tags: p.tags,
        by: p.by || "", loss: p.loss | 0, lines: lvl >= 2 || cheat ? p.lines : [], fen: p.fen, fenBefore: p.fenBefore, drop: !!p.drop, special: p.special || "", smash: p.smash || [], filled: p.filled || [], elim: p.elim || [], dropPiece: p.dropPiece || "", kind: q.kind, phase: q.kind === "ff" ? "ff" : "hero", lvl: q.kind === "ff" ? 0 : Math.max(lvl, big ? 3 : 1),
        dur: qdur, soft, forced, bigMove, blunderHold, slowKnight: !!q.kn && bigMove, pre: lead, freeze: big ? 0.35 : 0, impact: +q.t.toFixed(3), ev: p.ev, threats: [], stats: null, badge: bd, sacrifice: p.sacrifice, ffRun: false, check: p.check, mate: p.mate,
        fx: q.kind === "ff" ? "FASTFORWARD" : fxOf(p, sl), text: "", shot: "", tone: q.kind === "ff" ? "green" : toneOf(p), cut: q.kind === "ff" ? null : cutOf(p, sl, botName(p) ? "GM " + botName(p).toUpperCase() : ""), invert: key === "brilliant",
        snap: q.i !== lastShown + 1 ? p.fenBefore : "", boss, redPath: false, arrow: false,
        conv: p.conv || "", illegal, aiImg: primeSide && p.color === primeSide && bots.prime && q.kind !== "ff" ? bots.prime.img : (illegal && bl ? bots[bl.bot].img : ""), glasses: false, kingEdge: false };
      lastShown = q.i; if (bigMove) e.tone = "cyan";
      e.minor = !soft && !bigMove && !blunderHold && q.kind !== "drop" && q.kind !== "drop1" && !p.check && !p.mate && !(p.captured && ["q", "r", "b", "n"].includes(p.captured)) && !illegal;                  // coup ordinaire de la phase intense : effets sobres
      if (q.cam) e.cam = q.cam;
      (soft ? [] : (q.vfx || [])).forEach((v) => {                                                                                // effets demandés par le script Gemini (ignorés pendant l'intro calme)
        const V = String(v).toUpperCase();
        if (V === "CYAN_HALF_BOARD_GLOW") e.glow = true; else if (V === "SHOCKWAVE_DOUBLE") e.shock2 = true; else if (V === "RGB_FLASH" || V === "STROBE") e.strobe = true; else if (V === "RED_PATH") e.redPath = !!p.from && key === "blunder"; else if (V === "YELLOW_ARROW") e._arrow = !!p.from;
        else if (V === "SPEED_LINES") e.speed = true; else if (V === "RED_TINT") e.tintRed = key === "blunder"; else if (V === "SPIN") e.spin = true; else if (V === "GLASSES") e.glasses = false; else if (V === "BOSS_PIECE" && p.from && !p.drop) { e.boss = true; e.pre = 0.25; e.t = +(e.t - 0.25).toFixed(3); }
        else if (V === "CHECK_BEAM") { e.check = true; const m = mapOf(p.fen), want = p.color === "w" ? "k" : "K"; e.kingSq = Object.keys(m).find((z) => m[z] === want) || ""; } else if (V === "CUTSCENE_BADASS_ROOK") e._cutrook = true; else if (V === "CUTSCENE_PAWN_EVOLUTION") e._cutevo = true; else if (V === "PROMPT_STREAM") e._prompt = true;
      });
      if (p.check || p.mate) { const kq = (() => { const m = mapOf(p.fen), want = p.color === "w" ? "k" : "K"; return Object.keys(m).find((z) => m[z] === want) || ""; })(); e.kingEdge = !!kq && (/^[ah]/.test(kq) || /[18]$/.test(kq)); e.kingSq = kq; }
      ev.push(e);
    });
    ev.sort((a, b) => a.impact - b.impact);
    ev.forEach((e, k) => {                                                                           // ANNONCE d'un coup aberrant de Prime : la flèche (ou la case visée) apparaît, ChatGPT explique fièrement son « bon coup », la flèche s'efface, PUIS le coup est joué
      if (!e.illegal || e.cheat === "twist" || e.kind === "ff" || e.soft) return; const prev = k ? ev[k - 1].impact : 0, room = e.t - Math.max(prev + 0.12, opts.intro ? INTRO + 0.1 : 0);
      e.announce = room >= 0.45 ? +Math.min(1.0, room).toFixed(3) : 0;
    });
    const primeLoses = !!(rec.v && rec.v.beaten && !ev.some((e) => e.cheat === "twist"));
    {                                                                                                  // FLÈCHE JAUNE : UN SEUL coup dans toute la vidéo — le dernier coup illégal / téléportation (ou le mat final quand Prime perd)
      const cand = primeLoses ? ev.filter((e) => e.from && e.mate).concat(ev.filter((e) => e.from).slice(-1)) : ev.filter((e) => e.illegal && e.from && !e.soft);
      const want = script ? ev.filter((e) => e._arrow && e.from) : [];
      const one = (want.length ? want : cand).slice(-1)[0]; if (one && !one.announce) one.arrow = true;
    }
    if (primeLoses) {                                                                                  // les 3 derniers coups : ChatGPT Prime panique (texte rouge tremblant, excuses d'erreur serveur)
      const EXC = ["Erreur 500 : le serveur est surchargé.", "404 : Elo introuvable (9999 ELO NOT FOUND).", "Je n'ai pas perdu : c'est une hallucination du plateau.", "Veuillez réessayer plus tard… ou jamais."];
      ev.filter((e) => e.from && e.kind !== "ff").slice(-3).forEach((e, k) => { e.panic = true; e.lines = [{ bot: "prime", text: EXC[(e.n + k) % EXC.length], kind: "panic", panic: true }]; });
    }
    const kicks = ev.filter((e) => e.kind !== "ff" && !e.minor && !e.soft && e.impact >= (D || 0) - 0.01 && e.impact <= (D || 0) + 40).sort((a, b) => b.drama - a.drama).slice(0, 2); kicks.forEach((e) => { e.strobe = true; });          // les 3-4 kicks les plus violents du drop
    const heroEv = ev.find((e) => e.kind === "drop"), extra = [];
    if (heroEv && !script) {                                                                                      // 0,6 s avant le drop : cutscene « prompt & streaming » (si le bot parle) sinon mini-cutscene des deux pièces
      const bl = botLine(h), hp = plies[h];
      if (bl && bl.bot === "prime") extra.push({ t: +Math.max(0.05, heroEv.impact - 0.62).toFixed(3), kind: "prompt", dur: 0.6, text: bl.text, q: "Quel est ton prochain coup après " + (h ? plies[h - 1].san : "e4") + " ?", piece: hp.piece, fx: "PROMPT", ply: -1, ref: heroEv });
      // (plus de mini-cutscene « cut3 » juste avant le coup clé : elle montrait le coup AVANT qu'il soit joué, la pièce semblait aller, revenir puis repartir)
    }
    const taken = (t0, t1, self) => ev.some((e) => e !== self && e.kind !== "ff" && e.impact > t0 - 0.02 && e.impact < t1 - 0.02) || extra.some((x) => x.t < t1 && x.t + x.dur > t0);
    const addCut = (kind, e, want, piece) => { const t1 = e.impact - 0.05; let d = want; while (d >= 0.45 && taken(t1 - d, t1, e)) d -= 0.1; if (d < 0.45) return false; const bl = botLine(e.ply); extra.push({ t: +(t1 - d).toFixed(3), kind, dur: +d.toFixed(3), ref: e, piece, text: bl ? bl.text : "", q: "Quel est ton prochain coup après " + (e.ply ? plies[e.ply - 1].san : "e4") + " ?", fx: kind.toUpperCase(), ply: -1 }); return true; };
    ev.filter((e) => e._cutevo || (e.promo && !script)).slice(0, 2).forEach((e) => { addCut("cutevo", e, 1.25, e.promo || "q"); });                    // PAWN EVOLUTION (promotion)
    const primeIn = rec.pw === "ChatGPT Prime" || rec.pb === "ChatGPT Prime";
    if (primeIn && !extra.some((x) => x.kind === "prompt")) ev.filter((e) => e._cutrook || (!script && e.kind !== "ff" && ((e.piece === "r" && (e.sacrifice || e.key === "brilliant")) || e.boss))).sort((a, b) => b.drama - a.drama).slice(0, 1).forEach((e) => { addCut("cutrook", e, 0.9, e.piece || "r"); });          // overlay « Quel est ton prochain coup » : Prime uniquement, UNE fois par edit   // BADASS ROOK (sacrifice / coup de boss)
    ev.filter((e) => e._prompt && !extra.some((x) => x.kind === "prompt" || x.kind === "cutrook")).slice(0, 1).forEach((e) => { const bl = botLine(e.ply); if (bl && bl.bot === "prime") extra.push({ t: +Math.max(0.05, e.impact - 0.62).toFixed(3), kind: "prompt", dur: 0.6, text: bl.text, q: "Quel est ton prochain coup après " + (e.ply ? plies[e.ply - 1].san : "e4") + " ?", piece: e.piece, fx: "PROMPT", ply: -1, ref: e }); });
    const sfx = sfxFor(ev, Object.assign({ seed: hashS(String(rec.t || rec.title || "") + "|sfx|" + n) }, opts, { introEnd: opts.intro ? INTRO : 0 }, primeOf(rec))), all = [];
    sfx.forEach((x) => { if (x.id === "the_rook" || x.id === "the_knight") { const e = ev.find((y) => y.n === x.ply); if (e) e.voiceTag = x.id === "the_rook" ? "THE ROOK !" : "THE KNIGHT !"; } });
    if (ev.length) all.push({ t: 0, kind: "setup", dur: 0, fen: ev[0].snap || ev[0].fenBefore || START_FEN, fx: "SETUP", ply: -1 });
    if (opts.intro && INTRO > 0) all.push({ t: 0, kind: "intro", dur: INTRO, intro: introInfo(rec), fx: "INTRO", ply: -1 });
    ev.forEach((e) => all.push(e)); extra.forEach((e) => all.push(e)); all.sort((a, b) => a.t - b.t || (a.kind === "setup" ? -1 : 0));
    const last = ev[ev.length - 1], twistEnd = !!(last && last.cheat === "twist"), end = +(((last ? last.impact : 1) + (twistEnd ? 4.2 : 0.2))).toFixed(3), finalLine = (() => { for (let k = n - 1; k >= 0; k--) { const l = plies[k].lines.find((x) => x.bot && bots[x.bot]); if (l) return l; } return null; })();
    const winnerName = last && (last.mate || last.cheat === "twist") ? (last.color === "w" ? rec.pw : rec.pb) : "", flip3d = !!(script && script.outro && /FLIP/i.test(script.outro.type || "") && primeIn), outT = flip3d && script.outro.timestamp > 0 ? Math.max(end - 0.2, script.outro.timestamp) : end;
    bookends(sfx, opts, opts.intro ? INTRO : 0, outT, rec, !winnerName);
    if (opts.voices !== false && winnerName && !flip3d) sfx.push({ t: +(outT + 0.25).toFixed(3), id: "this_is_the_way", gain: 1.5, bus: "voice", level: 0.4, ply: n, outro: true });          // « THIS IS THE WAY » : UNIQUEMENT quand l'écran de victoire / mat s'affiche (jamais en cours de partie)
    sfx.sort((a, b) => a.t - b.t);
    all.push({ t: outT, kind: "outro", dur: 1.8, result: rec.result || "", intro: introInfo(rec), fx: "OUTRO", ply: n, flip3d, winner: winnerName ? { name: rec.teams ? (last.color === "w" ? "Équipe Blancs" : "Équipe Noirs") : dispName(winnerName), team: !!rec.teams, color: last.color, king: last.mate ? last.kingSq || "" : "", mate: !!last.mate } : null, defeat: primeLoses ? { color: last && last.color } : null, final: finalLine ? { bot: finalLine.bot, text: finalLine.text } : null });
    const dur = +(outT + 1.8 + (flip3d ? 1.8 : 0)).toFixed(3), key = ev.filter((e) => e.lvl >= 2);
    return { viral: true, sync: true, primeLoses, events: all, key, duration: dur, plies: n, musicStart: c.musicStart || 0, sfx, align: null, stats: { open: 0, ff: ev.filter((e) => e.kind === "ff").length, crit: key.length, hero: heroEv ? heroEv.n : 0, freeze: 0, idle: 0, heroT: heroEv ? heroEv.impact : 0, drop: D, skipped: n - ev.length, beats: beatsAll.length } };
  }
  /** sans musique : grille de beats synthétique (intro 3,8 s + un coup toutes les 0,5 s, drop au coup clé, kicks toutes les 0,25 s) */
  function synthAudio(plies, L) {
    let h = -1; plies.forEach((p, i) => { if (L[i] >= 3 && (h < 0 || p.drama > plies[h].drama)) h = i; }); if (h < 0) h = Math.max(0, plies.length - 1);
    const t0 = 3.9, introBeats = Array.from({ length: 24 }, (_, k) => +(t0 + 0.67 * k).toFixed(3)), D = +(t0 + 1.35 * Math.min(7, Math.max(3, h - 1)) + 0.9).toFixed(3), hardBeats = Array.from({ length: Math.max(8, plies.length - h) + 2 }, (_, k) => +(D + 0.3 + 0.25 * k).toFixed(3));
    return { duration: +(D + 0.3 + 0.25 * hardBeats.length + 3).toFixed(3), mainDropTimestamp: D, dropTime: D, introBeats, hardBeats, hats: [], vocalPeaks: [], synthetic: true };
  }
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  // ---------------------------------------------------------------- MODE CO-PILOTE GEMINI (sans API : échange de JSON copié / collé)
  const GEM_BADGES = "BOOK BRILLIANT GREAT BEST EXCELLENT GOOD INACCURACY MISTAKE BLUNDER MISS FORCED NONE".split(" ");
  const GEM_VFX = "NONE CYAN_HALF_BOARD_GLOW SHOCKWAVE_DOUBLE RGB_FLASH RED_PATH YELLOW_ARROW CHECK_BEAM BOSS_PIECE SPEED_LINES RED_TINT SPIN GLASSES PROMPT_STREAM CUTSCENE_BADASS_ROOK CUTSCENE_PAWN_EVOLUTION".split(" ");
  /** prompt à coller dans Gemini (avec la musique en pièce jointe) : coups numérotés + schéma exact de la réponse attendue */
  function geminiPrompt(rec, plies, audioDur) {
    const tagOf = (p) => [p.key && p.key !== "good" ? p.key.toUpperCase() : "", p.mate ? "MATE" : p.check ? "CHECK" : "", p.captured ? "CAPTURE" : "", p.sacrifice ? "SACRIFICE" : "", p.promo ? "PROMOTION" : "", p.cheat && p.cheat !== "double" ? "ILLEGAL" : "", p.cheat === "twist" ? "TWIST" : ""].filter(Boolean).join("+") || "-";
    const rows = plies.map((p, i) => `${i}|${p.san}|${p.from || "@"}|${p.to}|${p.fen}|${p.ev == null ? "?" : p.ev}|${tagOf(p)}|${(p.lines[0] ? p.lines[0].bot + ': ' + String(p.lines[0].text).replace(/\s+/g, " ").slice(0, 90) : "-")}`);
    return `Tu es monteur vidéo expert de chess edits viraux (YouTube Shorts / TikTok, style @ZaveeCHESS / @Queens_ambit_1). Je t'envoie une MUSIQUE en pièce jointe. ÉCOUTE-LA et place chaque coup d'une partie d'échecs au MILLIÈME de seconde sur les temps forts (kicks de basse), le coup clé exactement sur le DROP.

PARTIE : ${rec.pw || "Blancs"} (Blancs) contre ${rec.pb || "Noirs"} (Noirs) — ${rec.result || ""}
DURÉE EXACTE DE L'AUDIO : ${audioDur ? audioDur.toFixed(2) + " s" : "(inconnue : utilise la durée du fichier joint)"}
COUPS (index|san|départ|arrivée|fen après le coup|évaluation cp|tag|réplique du bot) :
${rows.join("\n")}

RÈGLES :
- Intro VS de 0.0 s à 3.8 s ; le coup d'index 0 tombe à ~3.85 s ; ensuite un coup toutes les 0.45–0.6 s tant que la musique est douce (jamais de plateau figé).
- Avant le drop : impacts espacés d'au moins 0.45 s ; après le drop : un coup sur CHAQUE kick, espacés d'au moins 0.22 s.
- Le coup le plus spectaculaire (brillant / sacrifice / mat) tombe EXACTEMENT sur le drop. Tu peux SAUTER des coups sans intérêt (ils seront joués instantanément) mais garde l'ordre des moveIndex.
- La vidéo se termine 2.0 s après le dernier coup. outro.type : "MATE_ZOOM" (par défaut : zoom sur le roi maté, couronne verte du vainqueur, badge # rouge) ; "3D_BOARD_FLIP_CHECKMATE" UNIQUEMENT si ChatGPT Prime joue dans cette partie (sinon ignoré).
- ROUGE (#FF2020) réservé aux gaffes (BLUNDER) et au roi maté ; RED_PATH / RED_TINT uniquement sur une GAFFE. Bons coups : vert / bleu ; brillants et sacrifices : cyan + blanc.
- PROMPT_STREAM / CUTSCENE_* : au plus UNE fois dans tout l'edit, uniquement si ChatGPT Prime parle ; YELLOW_ARROW : une seule fois (dernier coup illégal / mat final).
- camera.zoom entre 1.25 et 1.60 ; camera.tiltDeg entre -12 et 15 ; camera.shake entre 0 et 1.
- badge ∈ [${GEM_BADGES.join(", ")}].
- vfx (liste) ⊂ [${GEM_VFX.join(", ")}] ; CUTSCENE_* au plus 2 fois dans tout l'edit.
RÉPONDS UNIQUEMENT PAR UN BLOC JSON (aucun texte autour), exactement ce schéma :
{
  "totalDuration": 28.0,
  "intro": { "start": 0.0, "end": 3.8, "style": "SPLIT_VS_OR_CHESS_TUNNEL" },
  "events": [
    { "moveIndex": 0, "timestamp": 3.85, "badge": "BOOK", "camera": { "zoom": 1.35, "tiltDeg": -5, "shake": 0.3 }, "vfx": ["NONE"] },
    { "moveIndex": 14, "timestamp": 18.20, "badge": "BRILLIANT", "camera": { "zoom": 1.55, "tiltDeg": 12, "shake": 1.0 }, "vfx": ["CYAN_HALF_BOARD_GLOW", "SHOCKWAVE_DOUBLE", "RGB_FLASH", "CUTSCENE_BADASS_ROOK"] }
  ],
  "outro": { "timestamp": 25.5, "type": "MATE_ZOOM" }
}`;
  }
  /** texte collé -> script validé {script} ou {error} (tolère ```json … ``` et du texte autour) */
  function parseScript(text, nPlies) {
    let t = String(text || "").trim(); const f = t.match(/```(?:json)?\s*([\s\S]*?)```/i); if (f) t = f[1]; const i = t.indexOf("{"), j = t.lastIndexOf("}"); if (i < 0 || j < i) return { error: "Aucun JSON trouvé." }; t = t.slice(i, j + 1);
    let o; try { o = JSON.parse(t); } catch (e) { return { error: "JSON invalide : " + e.message }; }
    if (!Array.isArray(o.events) || !o.events.length) return { error: "« events » manquant ou vide." };
    const ev = o.events.filter((e) => e && Number.isInteger(e.moveIndex) && e.moveIndex >= 0 && e.moveIndex < nPlies && Number.isFinite(+e.timestamp));
    if (!ev.length) return { error: "Aucun événement valide (moveIndex entre 0 et " + (nPlies - 1) + ", timestamp en secondes)." };
    const seen = new Set(), clean = []; ev.sort((a, b) => a.moveIndex - b.moveIndex).forEach((e) => { if (seen.has(e.moveIndex)) return; seen.add(e.moveIndex); clean.push({ moveIndex: e.moveIndex, timestamp: +e.timestamp, badge: e.badge ? String(e.badge).toUpperCase() : "", camera: e.camera && typeof e.camera === "object" ? { zoom: clamp01(e.camera.zoom, 1.0, 1.6), tiltDeg: e.camera.tiltDeg == null ? null : Math.max(-20, Math.min(20, +e.camera.tiltDeg)), shake: e.camera.shake == null ? 1 : Math.max(0, Math.min(1.5, +e.camera.shake)) } : null, vfx: Array.isArray(e.vfx) ? e.vfx.map((v) => String(v).toUpperCase()) : [] }); });
    for (let k = 1; k < clean.length; k++) if (clean[k].timestamp < clean[k - 1].timestamp + 0.05) clean[k].timestamp = +(clean[k - 1].timestamp + 0.1).toFixed(3);
    return { script: { totalDuration: +o.totalDuration || 0, intro: o.intro || null, events: clean, outro: o.outro || null } };
  }
  const clamp01 = (v, a, b) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : null);
  function buildFromScript(plies, rec, script, opts) {
    const L = plies.map(lvlOf), n = plies.length, evs = script.events, introEnd = script.intro && +script.intro.end > 0 ? +script.intro.end : opts.intro === false ? 0 : 3.8, bots = (E.botChat && E.botChat.bots) || {};
    let dropI = evs.findIndex((e) => e.badge === "BRILLIANT"); if (dropI < 0) dropI = evs.reduce((m, e, k) => (plies[e.moveIndex].drama > plies[evs[m].moveIndex].drama ? k : m), 0);
    const sched = evs.map((e, k) => ({ i: e.moveIndex, t: e.timestamp, dur: 90, kind: k === dropI ? "drop" : "crit", cam: e.camera ? { zoom: e.camera.zoom, tilt: e.camera.tiltDeg, shake: e.camera.shake } : null, vfx: e.vfx, badge: e.badge }));
    const botLine = (i) => { for (let k = i; k >= Math.max(0, i - 6); k--) { const l = plies[k].lines.find((x) => x.bot && bots[x.bot]); if (l) return l; } return null; };
    return assembleSync(plies, rec, Object.assign({ voices: true }, opts, { intro: introEnd > 0 }), L, sched, { D: sched[dropI].t, INTRO: introEnd, h: evs[dropI].moveIndex, botLine, beatsAll: [], script });
  }

  /** Timeline « edit viral ». opts : {intro, introDur, outroDur, maxLen, voices, syncDrop}. Les temps sont ceux de la VIDÉO ; la musique démarre TOUJOURS à t = 0 (musicStart = 0) et c'est le montage qui s'adapte à elle :
   *  le moment clé choisi (le plus dramatique qu'on peut caler) tombe sur le DROP de la musique, en allongeant ou resserrant un peu les temps morts avant lui et, si la partie est « trop tôt », en ajoutant un
   *  plan d'ambiance (kind "idle") avant le premier coup. Rythme POSÉ : on ne cherche pas à aller vite, chaque chose a son temps. */
  function buildViral(plies, rec, audio, opts) {
    opts = Object.assign({ intro: true, introDur: 5.2, outroDur: 3.2, voices: true, syncDrop: true }, opts || {});
    if (rec && rec.v && rec.v.beaten && !opts.keepTwist) plies = plies.filter((p) => p.cheat !== "twist");                       // partie où le joueur a BATTU Prime : on montre sa défaite (sans le plot twist)
    if (!audio && opts.synth && opts.hardSync !== false) audio = synthAudio(plies, plies.map(lvlOf));
    if (audio && !audio.synthetic && audio.kicks && audio.kicks.length > 30 && opts.energy !== false && opts.hardSync !== false) { const Le = plies.map(lvlOf), re = buildSyncEnergy(plies, rec, audio, Object.assign({}, opts, { outroDur: Math.min(opts.outroDur, 2.8) }), Le); if (re) return re; }      // synchro sur l'énergie réelle des kicks (repli : l'ancien montage)
    if (audio && (opts.syncDrop || opts.synth) && opts.hardSync !== false && (audio.introBeats || audio.hardBeats) && (audio.mainDropTimestamp || audio.dropTime) > 1.5) { const Ls = plies.map(lvlOf); return buildSync(plies, rec, audio, Object.assign({}, opts, { outroDur: Math.min(opts.outroDur, 2.8) }), Ls); }
    if (opts.maxLen == null) opts.maxLen = audio && audio.duration ? Math.max(40, audio.duration - 1.5) : 170;
    const n = plies.length, L = plies.map(lvlOf), plan = [], ev = [], statSeen = new Set();
    const firstCrit = L.findIndex((l, i) => i >= 6 && l >= 2), nOpen = Math.min(n, Math.max(8, Math.min(14, firstCrit < 0 ? 14 : firstCrit)));
    plies.forEach((p, i) => {
      const l = L[i];
      let pl;
      if (l >= 3) pl = { phase: "hero", anim: p.mate ? 1700 : 1500, freeze: p.mate ? 2.6 : p.key === "brilliant" ? 2.4 : p.key === "blunder" || p.loss > 300 ? 1.9 : 1.7, gap: 0.5, pre: p.key === "brilliant" || p.sacrifice || p.boss ? 2.2 : 0 };
      else if (l === 2) pl = { phase: "crit", anim: 1100, freeze: p.check ? 1.2 : 1.5, gap: 0.4, pre: p.sacrifice ? 2.4 : 0 };
      else if (i < nOpen) pl = { phase: "open", anim: 520, freeze: 0, gap: 0.6 - 0.2 * (i / Math.max(1, nOpen - 1)) };
      else if (l === 1) pl = { phase: "mid", anim: 520, freeze: 0, gap: 0.45 };
      else pl = { phase: "ff", anim: 260, freeze: 0, gap: 0.18 };
      if (p.drop) pl.anim = p.special === "barrel" ? 1600 : p.special === "army" ? 1300 : p.special === "mk" ? 1200 : Math.max(pl.anim, 800);                 // le baril décolle et tournoie (1,15 s) avant d'atterrir
      pl.pre = pl.pre || 0;
      pl.base = { gap: pl.gap };
      plan.push(pl);
    });
    {                                                                                                 // fiches Power/Speed/Defense/Trick : DEUX au maximum par edit (les plus dramatiques), jamais deux fois la même pièce
      const cand = plan.map((pl, i) => ({ i, pl, d: plies[i].drama })).filter((x) => x.pl.pre > 0).sort((a, b) => b.d - a.d), keep = new Set(), seen = new Set();
      cand.forEach((c) => { if (keep.size >= 2 || seen.has(plies[c.i].pid)) return; seen.add(plies[c.i].pid); keep.add(c.i); });
      plan.forEach((pl, i) => { if (pl.pre > 0 && !keep.has(i)) pl.pre = 0; });
    }
    plan.forEach((pl, i) => { if (pl.phase !== "hero" && pl.phase !== "crit" && i + 1 < n && L[i + 1] >= 3 && i >= nOpen) { pl.phase = "tension"; pl.anim = 760; pl.gap = 0.55; pl.base.gap = 0.55; } });   // le calme avant le coup clé
    const dt = (q) => q.pre + q.anim / 1000 + q.freeze + q.gap, t0 = opts.intro ? opts.introDur : 0.4, fixed = () => t0 + (opts.idle || 0) + opts.outroDur;
    const total = () => fixed() + plan.reduce((a, q) => a + dt(q), 0);
    // budget de durée : on resserre d'abord les coups passifs, puis les notables, puis l'ouverture (jamais au point d'aller vite : plancher 55 % du rythme posé)
    for (const phase of ["ff", "mid", "open"]) {
      if (total() <= opts.maxLen) break;
      const sum = plan.filter((q) => q.phase === phase).reduce((a, q) => a + dt(q), 0), over = total() - opts.maxLen;
      if (sum > 0) { const k = Math.max(0.55, (sum - over) / sum); plan.forEach((q) => { if (q.phase === phase) { q.anim *= k; q.gap *= k; } }); }
    }
    if (total() > opts.maxLen) { const hs = plan.filter((q) => q.freeze).reduce((a, q) => a + q.freeze, 0), over = total() - opts.maxLen, k = Math.max(0.6, (hs - over) / Math.max(hs, 0.001)); plan.forEach((q) => { q.freeze *= k; }); }
    const heroIdx0 = (() => { let b = -1; plies.forEach((p, i) => { if (L[i] >= 3 && (b < 0 || p.drama > plies[b].drama)) b = i; }); return b < 0 ? plies.reduce((m, p, i) => (p.drama > plies[m].drama ? i : m), 0) : b; })();
    // ---- adaptation à la musique : quel moment tombe sur le DROP ?
    const impactOf = (i) => t0 + (opts.idle || 0) + plan.slice(0, i).reduce((a, q) => a + dt(q), 0) + plan[i].pre + (plan[i].anim / 1000) * 0.82;
    let heroIdx = heroIdx0, idle = 0, align = null;
    if (audio && opts.syncDrop && audio.mainDropTimestamp > 2) {
      const drop = audio.mainDropTimestamp, cands = plies.map((p, i) => i).filter((i) => L[i] >= 3);
      const list = cands.length ? cands : plies.map((p, i) => i).filter((i) => L[i] >= 2);
      let best = null;
      list.forEach((i) => {
        const T = impactOf(i), gapsBefore = plan.slice(0, i).reduce((a, q) => a + q.gap, 0);
        // feasible : trop tôt -> plan d'ambiance (jusqu'à 28 s) ; trop tard -> on resserre les temps morts (jusqu'à -45 %)
        let how = null, cost = 0;
        if (T <= drop) { const pad = drop - T; if (pad <= 28) { how = { pad }; cost = pad * 0.5; } }
        else { const can = gapsBefore * 0.45; if (T - drop <= can) { how = { shrink: 1 - (T - drop) / Math.max(gapsBefore, 0.001) }; cost = (T - drop) * 1.5; } }
        if (!how) return;
        const score = plies[i].drama - cost + (plies[i].key === "brilliant" ? 30 : 0);
        if (!best || score > best.score) best = { i, how, score };
      });
      if (best) { heroIdx = best.i; align = best.how; if (align.pad) idle = +align.pad.toFixed(3); else plan.slice(0, heroIdx).forEach((q) => { q.gap = Math.max(0.08, q.gap * align.shrink); }); }
    }
    opts.idle = idle;
    // événements
    const botName = (p) => { const l = p.lines.find((x) => x.kind === "transform") || p.lines[0]; return l ? (E.botChat && E.botChat.bots[l.bot] ? E.botChat.bots[l.bot].name : l.bot) : ""; };
    let t = t0 + idle, ffRun = 0, lastThumb = -99;
    plies.forEach((p, i) => {
      const pl = plan[i], kind = i === heroIdx ? "drop" : pl.phase === "hero" || pl.phase === "crit" ? "crit" : pl.phase === "ff" ? "ff" : pl.phase === "tension" ? "mid" : pl.phase;
      ffRun = pl.phase === "ff" ? ffRun + 1 : 0;
      const slot = { kind }, key = p.key;
      // logos seulement, pas de texte ; 👍 rare (un « meilleur coup » toutes les 8 coups au plus), le reste = logos d'alerte et brillant
      let bd = null;
      if (BADGES[key] && key !== "excellent") { if (key !== "best" || (L[i] >= 1 && i - lastThumb >= 8)) { bd = BADGES[key]; if (key === "best") lastThumb = i; } }
      const impact = +(t + pl.pre + (pl.anim / 1000) * 0.82).toFixed(3);
      const th = kind === "ff" ? [] : threatsFrom(p.fen, p.to), stats = pl.pre > 0 && p.from ? pieceStats(p.fenBefore, p.from, p.sacrifice) : null;
      const e = { cheat: p.cheat || "", alien: !!p.alien, t: +t.toFixed(3), ply: p.i, n: p.n, pid: p.pid, san: p.san, uci: p.uci, from: p.from, to: p.to, piece: p.piece, color: p.color, captured: p.captured, promo: p.promo, key, drama: p.drama, tags: p.tags,
        lines: L[i] >= 2 ? p.lines : [], fen: p.fen, drop: !!p.drop, special: p.special || "", smash: p.smash || [], filled: p.filled || [], elim: p.elim || [], dropPiece: p.dropPiece || "", kind, phase: pl.phase, lvl: L[i], dur: Math.round(pl.anim), pre: pl.pre, freeze: +pl.freeze.toFixed(3), impact, ev: p.ev, threats: pl.phase === "ff" || pl.phase === "open" ? [] : th, stats, badge: bd, sacrifice: p.sacrifice, ffRun: kind === "ff" && ffRun >= 6, check: p.check, mate: p.mate,
        fx: kind === "ff" ? "FASTFORWARD" : fxOf(p, slot), text: kind === "ff" ? "" : textOf(p), shot: kind === "ff" ? "" : shotOf(p, slot), tone: kind === "ff" ? "green" : toneOf(p),
        cut: kind === "ff" ? null : cutOf(p, slot, botName(p) ? "GM " + botName(p).toUpperCase() : ""), invert: (key === "brilliant" || (p.sacrifice && L[i] >= 2 && key !== "blunder")) };
      ev.push(e); t += dt(pl);
    });
    const end = +(t + 0.2).toFixed(3);
    // son : les bruits de base calés à la frame sur l'impact de chaque coup, les voix de Levy sur le SACRIFICE d'une pièce (jamais deux voix à moins de 2,4 s)
    const sfx = sfxFor(ev, Object.assign({ seed: hashS(String(rec.t || rec.title || "") + "|sfx|" + n) }, opts, { introEnd: opts.intro ? opts.introDur || 0 : 0 }, primeOf(rec)));
    const all = [];
    if (opts.intro) all.push({ t: 0, kind: "intro", dur: opts.introDur, intro: introInfo(rec), fx: "INTRO", ply: -1 });
    if (idle > 0.5) all.push({ t: t0, kind: "idle", dur: idle, fx: "IDLE", ply: -1 });
    ev.forEach((e) => all.push(e));
    const firstOpen = ev.find((e) => e.phase === "open");
    if (opts.opening && firstOpen) all.push({ t: +(firstOpen.t + 0.4).toFixed(3), kind: "title", dur: 4.5, text: opts.opening, fx: "TITLE", ply: -1 });
    all.sort((a, b) => a.t - b.t);
    { const lastE = ev[ev.length - 1]; bookends(sfx, opts, opts.intro ? opts.introDur || 0 : 0, end, rec, !(lastE && (lastE.mate || lastE.cheat === "twist"))); sfx.sort((a, b) => a.t - b.t); if (opts.voices !== false && lastE && lastE.mate && lastE.cheat !== "twist") { sfx.push({ t: +(end + 0.25).toFixed(3), id: "this_is_the_way", gain: 1.5, bus: "voice", level: 0.4, ply: n, outro: true }); sfx.sort((a, b) => a.t - b.t); } }          // « THIS IS THE WAY » : seulement à l'outro de victoire
    all.push({ t: end, kind: "outro", dur: opts.outroDur, result: rec.result || "", intro: introInfo(rec), fx: "OUTRO", ply: n });
    const dur = +(end + opts.outroDur).toFixed(3), key = ev.filter((e) => e.lvl >= 2), hero = ev[heroIdx];
    return { viral: true, events: all, key, duration: dur, plies: n, musicStart: 0, sfx, align, stats: { open: nOpen, ff: ev.filter((e) => e.kind === "ff").length, crit: key.length, hero: hero ? hero.n : 0, freeze: +ev.reduce((a, e) => a + e.freeze, 0).toFixed(1), idle,
      heroT: hero ? hero.impact : 0, drop: audio && audio.mainDropTimestamp ? audio.mainDropTimestamp : 0 } };
  }

  // ---------------------------------------------------------------- manifeste JSON (pont Godot)
  function manifest(rec, tl, audio, opts) {
    opts = opts || {};
    return {
      version: tl.viral ? 2 : 1, variant: !!rec.variant, generator: "E.N.O.S. Chess Edit Studio",
      audio: { path: opts.audioPath || "", name: opts.audioName || "", duration: audio ? audio.duration : tl.duration, mainDrop: audio ? audio.mainDropTimestamp : null, buildUpStart: audio ? audio.buildUpStart : null,
        preDropSilence: audio ? audio.preDropSilence : null, hardBeats: audio ? audio.hardBeats : [], introBeats: audio ? audio.introBeats : [], vocalPeaks: audio ? audio.vocalPeaks : [], start_offset: tl.musicStart || 0 },
      pacing: tl.viral ? { mode: "viral", opening: (tl.events.find((e) => e.kind === "title") || {}).text || "", duration: tl.duration, stats: tl.stats || {}, outro_t: (tl.events.find((e) => e.kind === "outro") || {}).t || tl.duration } : { mode: "music" },
      sfx: tl.viral ? tl.sfx : [],
      intro: tl.viral ? (tl.events.find((e) => e.kind === "intro") || {}).intro || null : null,
      game: { title: rec.title || "", white: rec.pw || "Blancs", black: rec.pb || "Noirs", result: rec.result || "", pgn: rec.pgn || "", plies: tl.plies, flip: rec.me === "b" },
      events: tl.events.filter((e) => e.from || e.drop).map((e) => ({
        t: +e.t.toFixed(3), ply: e.n, san: e.san, uci: e.uci, color: e.color, piece: e.piece, captured: e.captured, promotion: e.promo, from: e.from, to: e.to, from_xy: sqXY(e.from || e.to), to_xy: sqXY(e.to), drop: !!e.drop, special: e.special || "", smash: e.smash || [],
        effect: e.fx, tone: e.tone, kind: e.kind, quality: e.key || "", drama: e.drama || 0, tags: e.tags || [], cutscene: e.cut ? { text: e.cut.text, piece: e.cut.piece, t: +((e.cutT != null ? e.cutT : e.t)).toFixed(3), duration: 0.8 } : null,
        overlay_text: e.text || "", shot: e.shot || "", dur: e.dur != null ? +(e.dur / 1000).toFixed(3) : 0.3, freeze: e.freeze || 0, impact: e.impact != null ? e.impact : e.t, badge: e.badge ? { glyph: e.badge.glyph, label: e.badge.label, color: e.badge.color } : null, level: e.lvl != null ? e.lvl : 0, phase: e.phase || "", pre: e.pre || 0, eval_cp: e.ev == null ? null : e.ev, threats: e.threats || [], stats: e.stats ? { piece: e.stats.name, color: e.stats.color, square: e.stats.sq, ...e.stats.vals } : null, texts: (e.lines || []).map((l) => ({ bot: l.bot, text: l.text, kind: l.kind })), fast_forward: e.kind === "ff", fen_after: e.fen || "",
      })),
    };
  }

  E.editMap = { geminiPrompt, parseScript, buildFromScript, GEM_BADGES, GEM_VFX, synthAudio, gamePlies, autoSlots, manualSlots, assign, build, buildViral, manifest, sqXY, BADGES, lvlOf, introInfo, errSfx, buildSyncEnergy, grooveSegments, reach, threatsFrom, pieceStats, mapOf };
})();
