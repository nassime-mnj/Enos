"use strict";
// NASKO PRIME (2850 Elo) : il veut le PAT. N'importe lequel : celui qu'il TE donne (ton roi n'a plus une case) ou celui que tu lui donnes.
// Dans ses parties, les deux réveillent le boss E.N.O.S. (js/enos_boss.js, branché dans m_defis.js). Contrairement à Drawfish, une répétition ou
// une nulle ordinaire ne l'intéressent pas : il veut le pat, et il domine assez (2850) pour l'imposer.
//
// E.staleBot.move(fen, { seen, mem, ply, ms, lines, analyse })  →  { uci, mode, why }
//   mem = objet gardé toute la partie (étape du plan) ; seen = positions déjà vues (clé FEN sans compteurs → nombre) ; ply = demi-coups joués ;
//   lines(fen, n, ms) = E.chessLocal.lines (MultiPV pleine force) ; analyse = E.chessLocal.analyse (coups imposés, pour noter tous les coups).
//
// LE PLAN (logique pure ici ; Stockfish ne sert qu'à noter les coups) :
//   0. à chaque coup : un coup qui te met pat → joué ; un coup après lequel toutes tes réponses le mettent pat → joué.
//   1. « jeu »      : il joue fort (MultiPV, coups à 20 cp du meilleur) jusqu'à avoir un gros avantage (≥ +5).
//   2. « chasse »   : il te prend tes pièces et tes pions, sans jamais te mater.
//   3. « étau »     : ton roi a de moins en moins de cases (sans échec), jusqu'au coup qui ne t'en laisse plus aucune : pat.
//   4. « offrande » : si la partie est perdue (évaluation < -8), une pièce posée de sorte que la prendre le mette pat ; s'il perd seulement la main, il rejoue à pleine force.
//   Jamais de mat donné, jamais de triple répétition.
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const S = {};
  const uciOf = (m) => m.from + m.to + (m.promotion || "");
  const keyOf = (fen) => fen.split(" ").slice(0, 4).join(" ");
  const nullFen = (fen) => { const p = fen.split(" "); p[1] = p[1] === "w" ? "b" : "w"; p[3] = "-"; return p.join(" "); };
  const sqName = (f, r) => "abcdefgh"[f] + (8 - r);

  /** Cases attaquées par le camp `c` (tableau 8×8 de booléens, [r][f], r = 0 pour la 8e rangée) : règles d'attaque simples, sans clouage. */
  S.attacks = (board, c) => {
    const A = Array.from({ length: 8 }, () => Array(8).fill(false)), on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
    const ray = (f, r, df, dr) => { let x = f + df, y = r + dr; while (on(x, y)) { A[y][x] = true; if (board[y][x]) break; x += df; y += dr; } };
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const p = board[r][f]; if (!p || p.color !== c) continue;
      if (p.type === "p") { const d = c === "w" ? -1 : 1; [-1, 1].forEach((x) => { if (on(f + x, r + d)) A[r + d][f + x] = true; }); }
      else if (p.type === "n") [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([x, y]) => { if (on(f + x, r + y)) A[r + y][f + x] = true; });
      else if (p.type === "k") { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) if ((x || y) && on(f + x, r + y)) A[r + y][f + x] = true; }
      else {
        if (p.type !== "r") [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, y]) => ray(f, r, x, y));
        if (p.type !== "b") [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([x, y]) => ray(f, r, x, y));
      }
    }
    return A;
  };

  /** Où en est la cage du camp `c` dans la position `fen` (peu importe qui est au trait) :
   *  free = cases autour du roi qui resteraient libres même sans ses pièces (ni bord, ni pion à lui, ni case attaquée par l'adversaire) ;
   *  pawn = coups de pions possibles ; pcs = pièces (hors roi et pions) ; mat = matériel ; corner = distance du roi au bord le plus proche dans les deux sens. */
  S.cage = (fen, c) => {
    const ch = new Chess(fen), B = ch.board(), opp = c === "w" ? "b" : "w", A = S.attacks(B, opp);
    let kf = 0, kr = 0, pcs = 0, mat = 0, pcsOpp = 0;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = B[r][f]; if (!p) continue; if (p.color === c) { mat += VAL[p.type]; if (p.type === "k") { kf = f; kr = r; } else if (p.type !== "p") pcs++; } else if (p.type !== "k" && p.type !== "p") pcsOpp++; }
    let free = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
      if (!x && !y) continue; const f = kf + x, r = kr + y; if (f < 0 || f > 7 || r < 0 || r > 7) continue;
      const p = B[r][f]; if (p && p.color === c && p.type === "p") continue; if (A[r][f]) continue; free++;
    }
    let pawn = 0; try { pawn = new Chess(ch.turn() === c ? fen : nullFen(fen)).moves({ verbose: true }).filter((m) => m.piece === "p").length; } catch (e) { pawn = 9; }
    const corner = Math.max(Math.min(kf, 7 - kf), Math.min(kr, 7 - kr));
    return { free, pawn, pcs, mat, pcsOpp, corner, king: sqName(kf, kr) };
  };

  /** Toutes tes réponses après le coup du bot (position `ch`, toi au trait) : combien le mettent pat, combien le matent, combien de prises qui patent. */
  S.replies = (ch) => {
    const rs = ch.moves({ verbose: true }); let st = 0, mt = 0, stCap = 0, stBig = 0;
    for (const r of rs) {
      ch.move(r);
      if (ch.in_stalemate()) { st++; if (r.captured) { stCap++; stBig = Math.max(stBig, VAL[r.captured]); } } else if (ch.in_checkmate()) mt++;
      ch.undo();
    }
    return { n: rs.length, st, mt, stCap, stBig };
  };

  /** Ce qu'un coup du bot te laisse (sans Stockfish). */
  S.facts = (fen, m, seen) => {
    const ch = new Chess(fen), me = ch.turn();
    ch.move(m);
    const after = ch.fen(), f = { uci: uciOf(m), m, fen: after, mate: ch.in_checkmate(), patOpp: ch.in_stalemate(), dead: ch.insufficient_material(), check: ch.in_check(), rep: (seen && seen[keyOf(after)]) || 0 };
    if (f.mate || f.patOpp) return f;
    f.rep3 = f.rep >= 2;
    Object.assign(f, S.replies(ch));
    f.forced = f.n > 0 && f.st === f.n;
    f.cg = S.cage(after, me);
    // la pièce offerte : la case d'arrivée est-elle attaquée par toi ?
    const A = S.attacks(ch.board(), me === "w" ? "b" : "w"), tf = "abcdefgh".indexOf(m.to[0]), tr = 8 - +m.to[1];
    f.hang = A[tr][tf] && m.piece !== "k" ? VAL[m.promotion || m.piece] : 0;
    // ce que tu peux PRENDRE GRATUITEMENT (pièce non défendue, ou qui vaut plus que celle qui prend) : tant qu'il y a à prendre, tu prends au lieu d'attaquer
    const D = S.attacks(ch.board(), me); let gain = 0, gainSt = 0, lost = 0;
    for (const r of ch.moves({ verbose: true })) {
      if (!r.captured) continue; const xf = "abcdefgh".indexOf(r.to[0]), xr = 8 - +r.to[1], g2 = D[xr][xf] ? VAL[r.captured] - VAL[r.piece] : VAL[r.captured];
      if (g2 > 0 && g2 >= gain) { gain = g2; lost = VAL[r.captured]; ch.move(r); if (ch.in_stalemate()) gainSt = Math.max(gainSt, g2); ch.undo(); }
    }
    f.gain = gain; f.gainSt = gainSt;
    f.left = f.cg.pcs - (lost >= 3 ? 1 : 0);                           // pièces qui lui RESTENT une fois ta prise gratuite jouée
    return f;
  };

  /** Notes Stockfish de TOUS les coups (paquets de 10 coups imposés), point de vue du bot ; mat = ±(10000 - n). */
  async function scoreAll(fen, ucis, analyse, ms) {
    const sc = {}, packs = Math.ceil(ucis.length / 10);
    for (let k = 0; k < packs; k++) {
      const part = ucis.slice(k * 10, k * 10 + 10);
      try {
        const r = await analyse(fen, { multipv: part.length, movetime: Math.max(150, Math.round(ms / packs)), searchmoves: part });
        (r.lines || []).forEach((l) => { sc[l.uci] = l.mate != null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp || 0; });
      } catch (e) { /* paquet suivant */ }
    }
    return sc;
  }

  S.WIN_AT = 500;           // « jeu » → « chasse » quand il a +5
  S.NEAR = 20;              // « jeu » : coups à 20 cp du meilleur (≈ 2850)
  S.HUNT_MAX = 60;          // coups de chasse au plus avant l'étau

  const lockScore = (f) => -f.cg.free * 260 - f.cg.pawn * 220 - f.cg.corner * 260 - f.cg.pcs * 60;
  /** matériel de l'adversaire : pièces (hors roi et pions, en points) et pions */
  const oppMat = (fen, c) => { let pcs = 0, pw = 0; new Chess(fen).board().forEach((r) => r.forEach((p) => { if (p && p.color !== c) { if (p.type === "p") pw++; else if (p.type !== "k") pcs += VAL[p.type]; } })); return { pcs, pw }; };
  /** distance entre les deux rois (en coups de roi) : son roi vient t'enfermer */
  const kingDist = (fen) => { const k = {}; new Chess(fen).board().forEach((r, y) => r.forEach((p, x) => { if (p && p.type === "k") k[p.color] = [x, y]; })); return Math.max(Math.abs(k.w[0] - k.b[0]), Math.abs(k.w[1] - k.b[1])); };
  /** après le coup `f` (toi au trait) : pour quelle part de tes réponses a-t-il ensuite un coup qui TE met pat ? */
  const patNext = (f) => {
    const c = new Chess(f.fen), rs = c.moves({ verbose: true }); if (!rs.length) return 0;
    let k = 0;
    for (const r of rs) { c.move(r); if (!c.game_over()) { for (const x of c.moves({ verbose: true })) { c.move(x); const p = c.in_stalemate(); c.undo(); if (p) { k++; break; } } } c.undo(); }
    return k / rs.length;
  };

  S.move = async (fen, o) => {
    o = o || {};
    const ch = new Chess(fen), all = ch.moves({ verbose: true }), seen = o.seen || {}, mem = o.mem || {}, ply = o.ply || 0, half = +(fen.split(" ")[4] || 0), ms = o.ms || 900, me = ch.turn();
    const lines = o.lines || ((f2, n, t) => E.chessLocal.lines(f2, n, t)), analyse = o.analyse || ((f2, op) => E.chessLocal.analyse(f2, op));
    if (!all.length) return { uci: "", mode: "none" };
    const F = all.filter((m) => !m.promotion || m.promotion === "q" || m.promotion === "n" || m.promotion === "r" || m.promotion === "b").map((m) => S.facts(fen, m, seen));
    // 0. LE PAT, tout de suite : un coup qui TE met pat, ou un coup après lequel toutes tes réponses LE mettent pat
    const pat = F.find((f) => f.patOpp);
    if (pat) return { uci: pat.uci, mode: "pat", why: "plus un seul coup pour toi" };
    const forced = F.filter((f) => f.forced && !f.rep3);
    if (forced.length) return { uci: forced[0].uci, mode: "forced", why: "toutes tes réponses le mettent pat" };
    const keep = (f) => !f.mate && !f.rep3 && !f.dead;

    // 1. JEU : pleine force tant qu'il ne domine pas
    if (!mem.stage) {
      const L5 = await lines(fen, 5, ms);
      const top = L5.length ? L5[0].cp : 0;
      if (top >= S.WIN_AT) { mem.stage = "chasse"; mem.at = ply; }
      else {
        const byUci = Object.fromEntries(F.map((f) => [f.uci, f]));
        let best = null;
        for (const l of L5) {
          const f = byUci[l.uci]; if (!f || !keep(f)) continue;
          if (l.cp < top - S.NEAR && !(f.st && l.cp > top - 120)) continue;
          const v = l.cp + (f.st ? 30 + 80 * f.st / f.n : 0);
          if (!best || v > best.v) best = { v, f };
        }
        if (best) return { uci: best.f.uci, mode: "jeu" };
        const any = F.find((f) => keep(f) && L5.some((l) => l.uci === f.uci)) || F.find(keep) || F[0];
        return { uci: any.uci, mode: "jeu" };
      }
    }

    const sc = await scoreAll(fen, F.map((f) => f.uci), analyse, ms);
    const ok = F.filter((f) => sc[f.uci] !== undefined && keep(f));
    if (!ok.length) { const any = F.find((f) => !f.mate) || F[0]; return { uci: any.uci, mode: "fallback" }; }
    const top = Math.max(...ok.map((f) => sc[f.uci]));
    const om = oppMat(fen, me);
    if (mem.stage === "chasse" && ((om.pcs === 0 && om.pw === 0) || ply - mem.at >= S.HUNT_MAX * 2)) { mem.stage = "etau"; mem.at = ply; }
    if (mem.stage !== "offrande" && top < -800) mem.stage = "offrande";          // partie perdue : dernier plan, le piège de la prise
    else if ((mem.stage === "chasse" || mem.stage === "etau") && top < -100) delete mem.stage;   // il a perdu la main (ou une évaluation trop rapide l'a trompé) : il rejoue à pleine force

    let best = null;
    // 2. CHASSE : il te prend tout (jamais de mat) ; ton roi seul, il pourra l'enfermer
    if (mem.stage === "chasse") {
      for (const f of ok) {
        const s = sc[f.uci], m2 = oppMat(f.fen, me);
        if (s < top - 80 && !(f.m.captured && s >= top - 150)) continue;          // il garde la main : rien n'est rendu
        const v = Math.min(3000, s) * 0.3 - (m2.pcs * 260 + m2.pw * 200) - (f.rep ? 2500 : 0) - (f.check ? 60 : 0);
        if (!best || v > best.v) best = { v, f };
      }
    }
    // 3. ÉTAU : ton roi a de moins en moins de cases (sans échec, sans mat), jusqu'au coup qui ne t'en laisse plus aucune
    else if (mem.stage === "etau") {
      const pre = ok.filter((f) => sc[f.uci] >= Math.min(top - 150, 600) || f.st).map((f) => ({ f, s: sc[f.uci] })).sort((a, b) => a.f.n - b.f.n).slice(0, 12);
      for (const { f, s } of pre) {
        const m2 = oppMat(f.fen, me), pn = patNext(f), kd = kingDist(f.fen);
        if (pn < 0.5 && sc[f.uci] < top - 150) continue;                            // il garde la main, sauf si le pat est tout près
        let v = pn * 5000 - f.n * 200 - kd * 150 - (f.check ? 900 : 0) - (f.rep ? 3000 : 0) - (m2.pcs * 300 + m2.pw * 250) - f.gain * 700;   // rien de gratuit pour toi
        v += Math.max(-1500, Math.min(1500, s)) * 0.1;
        if (half >= 70 && (f.m.piece === "p" || f.m.captured)) v += 2500;           // règle des 50 coups : un pion ou une prise remet le compteur à zéro
        if (!best || v > best.v) best = { v, f };
      }
    }
    // 4. OFFRANDE (il ne domine plus) : la pièce dont la prise le met pat
    else {
      for (const f of ok) {
        const s = sc[f.uci], matedSoon = s <= -9990;
        let v = f.st ? 4000 + 20000 * f.st / f.n + 2500 * Math.min(2, f.stCap) + 300 * f.stBig : 0;
        v -= f.mt ? 12000 + 2000 * f.mt : 0;
        v -= matedSoon ? 15000 - (10000 + s) * 600 : 0;
        v += lockScore(f) * 0.7 + (f.gainSt ? 30000 + 1000 * f.gainSt : 0);
        if (f.left <= 0 && !f.gainSt && !f.st) v -= 20000;
        else { if (f.gain) v += 1800 + 60 * Math.min(f.gain, 5); else v -= 1200; v -= (f.left - 1) * 300; }
        v -= f.cg.pawn * 600 + (f.check && !f.st ? 250 : 0) + f.rep * 500;
        v += Math.max(-500, Math.min(500, s)) * 0.3;
        if (!best || v > best.v) best = { v, f };
      }
    }
    if (!best) best = { f: ok.slice().sort((a, b) => sc[b.uci] - sc[a.uci])[0] };
    return { uci: best.f.uci, mode: mem.stage, why: best.f.st ? best.f.st + " de tes " + best.f.n + " réponses le mettent pat" : "" };
  };

  E.staleBot = S;
})();
