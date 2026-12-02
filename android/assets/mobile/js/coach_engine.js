"use strict";
// ETO COACH — LE MOTEUR (aucune interface ici ; testé seul sous Node : android/tests/node/coach_engine.test.js).
//   1. scan(rec)        : relit une partie enregistrée (format defi.hist : mv = [uci, san, jugement, perte, éval Blancs, meilleur coup]) du point de vue du joueur
//                         et en sort ses FAUTES : position, coup joué, coup qu'il fallait, perte, phase de jeu et MOTIF (pièce en prise, prise manquée, mat manqué…).
//   2. profile(recs)    : le DIAGNOSTIC — précision, Elo de jeu, précision par phase, et les « fuites d'Elo » classées par ce qu'elles coûtent
//                         (avec une estimation du gain si la fuite est corrigée, calculée sur la perte moyenne par coup).
//   3. deck / session / grade : les fautes deviennent des EXERCICES (retrouver le bon coup dans SA propre partie), révisés en répétition espacée (boîtes de Leitner).
//   4. plan             : l'objectif « +100 Elo en 30 jours » — jour du plan, série de jours, Elo de départ et Elo actuel (10 dernières parties).
(() => {
  const E = (typeof window !== "undefined" ? window : globalThis).ENOS;
  const C = (E.coachLib = {});
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, MAT = 10000, CAP = 1000, DAY = 86400000;
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-2000, Math.min(2000, cp)))) - 1);
  const moveAcc = (wb, wa) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, wb - wa)) - 3.1669));   // même formule que le bilan de partie
  const eloOf = (acpl) => Math.max(100, Math.min(3200, Math.round(3100 * Math.exp(-0.01 * acpl) / 10) * 10));
  const play = (ch, uci) => ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  C.winPct = winPct; C.eloOf = eloOf; C.today = () => Math.floor(Date.now() / DAY);

  C.MOTIFS = {
    en_prise: { n: "Pièces laissées en prise", t: "Tu poses ou tu oublies une pièce sur une case attaquée : l'adversaire la prend gratuitement.", fix: "Avant de lâcher ta pièce : « est-ce qu'il peut la prendre ? »" },
    prise_ratee: { n: "Prises gagnantes manquées", t: "Une pièce adverse était à prendre et tu as joué autre chose.", fix: "À chaque coup, regarde d'abord toutes les prises possibles." },
    mat_rate: { n: "Mats manqués", t: "Le mat était sur l'échiquier et tu ne l'as pas joué.", fix: "Quand le roi adverse est exposé, cherche tous les échecs avant tout le reste." },
    mat_subi: { n: "Mats non vus", t: "Ton coup laisse un mat à l'adversaire.", fix: "Avant de jouer, regarde les échecs que l'adversaire aura au coup suivant." },
    tactique: { n: "Coups tactiques manqués", t: "Un échec, une fourchette ou une promotion gagnait du matériel et tu es passé à côté.", fix: "Cherche dans l'ordre : échecs, prises, menaces." },
    plan: { n: "Erreurs de plan", t: "Pas de pièce perdue tout de suite, mais un coup qui abîme ta position (roi exposé, pièce mal placée, pion faible).", fix: "Demande-toi quelle est ta pire pièce et améliore-la." },
    gachis: { n: "Parties gagnantes gâchées", t: "Tu avais un avantage décisif et tu l'as rendu.", fix: "Quand tu gagnes : échange les pièces, garde ton roi à l'abri, ne cherche pas le coup brillant." },
    ouverture: { n: "Ouvertures mal négociées", t: "Tu perds du terrain dès les dix premiers coups.", fix: "Centre, cavaliers, fous, roque : dans cet ordre, sans rejouer la même pièce." },
    finale: { n: "Finales mal jouées", t: "Quand il reste peu de pièces, tes coups coûtent cher.", fix: "En finale, le roi est une pièce d'attaque : amène-le au centre." },
  };
  C.PHASES = { ouverture: "Ouverture", milieu: "Milieu de partie", finale: "Finale" };
  const PRIMARY = ["en_prise", "prise_ratee", "mat_rate", "mat_subi", "tactique", "plan"];

  const material = (ch) => { let s = 0; ch.board().forEach((r) => r.forEach((p) => { if (p && p.type !== "p" && p.type !== "k") s += VAL[p.type]; })); return s; };
  const phaseOf = (ply, ch) => (ply < 20 ? "ouverture" : material(ch) <= 14 ? "finale" : "milieu");

  /** échange sur une case : ce que gagne le camp au trait en y prenant (attaquant le moins cher d'abord, l'autre camp reprend s'il y gagne) */
  const ORD = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  function see(ch, sq, depth) {
    const caps = ch.moves({ verbose: true }).filter((m) => m.to === sq && m.captured); if (!caps.length || depth > 8) return 0;
    const m = caps.sort((x, y) => ORD[x.piece] - ORD[y.piece])[0], c = new Chess(ch.fen()); c.move(m);
    return Math.max(0, VAL[m.captured] + (m.promotion ? 8 : 0) - see(c, sq, (depth || 0) + 1));
  }
  /** après le coup du joueur : la prise la plus rentable de l'adversaire (au moins 2 points nets) -> {sq, piece, net, moved} ou null */
  function hanging(after, movedTo) {
    let worst = null; const seen = new Set();
    for (const m of after.moves({ verbose: true })) {
      if (!m.captured || m.flags.includes("e") || VAL[m.captured] < 3 || seen.has(m.to)) continue; seen.add(m.to);
      const net = see(after, m.to, 0);
      if (net >= 2 && (!worst || net > worst.net)) worst = { sq: m.to, piece: m.captured, net, moved: m.to === movedTo };
    }
    return worst;
  }
  C.hanging = hanging;                                                 // aussi utilisé par E.N.O.S. quand il vient regarder une gaffe (m_defis.js)
  const matesInOne = (ch) => ch.moves({ verbose: true }).some((m) => { const c = new Chess(ch.fen()); c.move(m); return c.in_checkmate(); });

  C.matesInOne = matesInOne;
  /**
   * Relit une partie. rec : enregistrement defi.hist (mv, me, t, pw, pb, result, fen de départ facultative) ; me : camp du joueur (défaut rec.me).
   * -> { ok, me, moves (coups du joueur), loss (somme des pertes, plafonnées), acc (précision), elo, phases:{ouverture:{n,loss,acc}…}, fautes:[…], adv, won (avantages décisifs), thrown }
   */
  C.scan = (rec, me) => {
    me = me || rec.me; const mv = rec.mv || [];
    const out = { ok: false, me, moves: 0, loss: 0, accSum: 0, phases: {}, fautes: [], won: 0, thrown: 0, t: rec.t || 0, id: rec.id || hash((rec.pgn || "") + mv.map((m) => m[0]).join("")) };
    if ((me !== "w" && me !== "b") || mv.length < 16) return out;
    let ch; try { ch = rec.fen ? new Chess(rec.fen) : new Chess(); } catch (e) { return out; }
    const s = me === "w" ? 1 : -1, vs = me === "w" ? rec.pb : rec.pw;
    Object.keys(C.PHASES).forEach((p) => (out.phases[p] = { n: 0, loss: 0, acc: 0 }));
    let prev = 20, hadWin = false, threw = false;
    for (let i = 0; i < mv.length; i++) {
      const [uci, san, key, lossRaw, ew, best] = mv[i], turn = ch.turn(), before = ch.fen();
      const evAfter = ew == null ? prev : ew;
      if (turn !== me) { if (!play(ch, uci)) break; prev = evAfter; continue; }
      const myB = prev * s, myA = evAfter * s, loss = Math.min(CAP, Math.max(0, lossRaw | 0)), ph = phaseOf(i, ch);
      const acc = moveAcc(winPct(myB), winPct(myA)), drop = Math.max(0, winPct(myB) - winPct(myA));
      out.moves++; out.loss += loss; out.accSum += acc; const P = out.phases[ph]; P.n++; P.loss += loss; P.acc += acc;
      if (myB >= 300) hadWin = true;
      const bad = (key === "blunder" || key === "mistake" || key === "miss" || loss >= 150) && loss >= 90 && best && best !== san && myB > -700 && !(myA > 700 && myB < MAT - 200);
      let bestMove = null;
      if (bad) { try { const c = new Chess(before); bestMove = c.move(best, { sloppy: true }); } catch (e) { bestMove = null; } }
      const m = play(ch, uci); if (!m) break;
      if (bad && bestMove) {
        let motif = "plan", detail = null;
        if (myB >= MAT - 200 && myA < MAT - 200) motif = "mat_rate";
        else if ((myA <= -(MAT - 200) && myB > -(MAT - 200)) || matesInOne(ch)) motif = "mat_subi";
        else {
          const h = hanging(ch, m.to);
          if (h && loss >= 150) { motif = "en_prise"; detail = h; }
          else if (bestMove.captured && VAL[bestMove.captured] >= 3 && !(m.captured && m.to === bestMove.to)) motif = "prise_ratee";
          else if (/[+#=]/.test(bestMove.san) || loss >= 300) motif = "tactique";
        }
        const thrown = myB >= 300 && myA <= 100;
        if (thrown) threw = true;
        out.fautes.push({ id: hash(before + uci), fen: before, uci, san, best: bestMove.san, bestUci: bestMove.from + bestMove.to + (bestMove.promotion || ""), loss, drop: Math.round(drop * 10) / 10, motif, phase: ph, thrown,
          n: Math.floor(i / 2) + 1, me, vs: vs || "", t: rec.t || 0, detail: detail ? { sq: detail.sq, piece: detail.piece, moved: detail.moved } : null });
      }
      prev = evAfter;
    }
    out.ok = out.moves >= 8; out.acc = out.moves ? Math.round(out.accSum / out.moves * 10) / 10 : null; out.elo = out.moves ? eloOf(out.loss / out.moves) : null;
    out.won = hadWin ? 1 : 0; out.thrown = hadWin && threw ? 1 : 0;
    const r = String(rec.result || ""), w = /Blancs gagnent|^1-0/.test(r) ? "w" : /Noirs gagnent|^0-1/.test(r) ? "b" : /nulle|1\/2/i.test(r) ? "d" : "";
    out.res = !w ? "" : w === "d" ? "d" : w === me ? "v" : "n";
    return out;
  };

  /** le diagnostic sur une liste de parties relues (scan) */
  C.profile = (scans) => {
    const S = scans.filter((x) => x && x.ok), moves = S.reduce((a, x) => a + x.moves, 0), loss = S.reduce((a, x) => a + x.loss, 0);
    const P = { games: S.length, moves, acc: null, elo: null, phases: {}, leaks: [], fautes: [], won: 0, thrown: 0, res: { v: 0, n: 0, d: 0 }, white: null, black: null };
    if (!moves) return P;
    P.acc = Math.round(S.reduce((a, x) => a + x.accSum, 0) / moves * 10) / 10; P.acpl = Math.round(loss / moves * 10) / 10; P.elo = eloOf(loss / moves);
    for (const p of Object.keys(C.PHASES)) { const n = S.reduce((a, x) => a + x.phases[p].n, 0); P.phases[p] = { n, acc: n ? Math.round(S.reduce((a, x) => a + x.phases[p].acc, 0) / n * 10) / 10 : null, acpl: n ? Math.round(S.reduce((a, x) => a + x.phases[p].loss, 0) / n) : null }; }
    for (const c of ["w", "b"]) { const g = S.filter((x) => x.me === c), n = g.reduce((a, x) => a + x.moves, 0); P[c === "w" ? "white" : "black"] = n ? { games: g.length, acc: Math.round(g.reduce((a, x) => a + x.accSum, 0) / n * 10) / 10 } : null; }
    S.forEach((x) => { P.won += x.won; P.thrown += x.thrown; if (x.res) P.res[x.res]++; P.fautes.push(...x.fautes); });
    const total = P.fautes.reduce((a, f) => a + f.drop, 0) || 1;
    const leak = (id, list) => { if (list.length < 2) return; const cost = list.reduce((a, f) => a + f.drop, 0), cp = list.reduce((a, f) => a + f.loss, 0);
      // gain estimé : on suppose que l'entraînement efface la MOITIÉ de cette fuite (prudent), puis on relit l'Elo sur la perte moyenne par coup ; plafonné
      const gain = Math.min(250, Math.max(10, eloOf((loss - cp * 0.5) / moves) - P.elo));
      P.leaks.push({ id, ...C.MOTIFS[id], count: list.length, share: Math.round(cost / total * 100), gain: Math.round(gain / 5) * 5, cross: !PRIMARY.includes(id), ex: list.slice().sort((a, b) => b.loss - a.loss)[0] }); };
    PRIMARY.forEach((id) => leak(id, P.fautes.filter((f) => f.motif === id)));
    leak("gachis", P.fautes.filter((f) => f.thrown)); leak("ouverture", P.fautes.filter((f) => f.phase === "ouverture")); leak("finale", P.fautes.filter((f) => f.phase === "finale"));
    P.leaks.sort((a, b) => b.share - a.share || b.count - a.count);
    // les trois fuites mises en avant : des MOTIFS (ce qui se travaille) ; les phases de jeu se lisent dans leurs propres barres. « Parties gâchées » n'est gardée
    // que si elle ne redit pas une fuite déjà retenue (plus des deux tiers de fautes en commun).
    const top = [];
    for (const l of P.leaks) { if (top.length >= 3) break; if (l.id === "ouverture" || l.id === "finale") continue; const mine = C.inLeak(P.fautes, l.id); if (top.some((t) => { const o = C.inLeak(P.fautes, t.id), both = mine.filter((f) => o.includes(f)).length; return both / Math.min(mine.length, o.length) > 0.66; })) continue; top.push(l); }
    P.top = top;
    return P;
  };
  C.inLeak = (fautes, id) => fautes.filter((f) => (id === "gachis" ? f.thrown : id === "ouverture" || id === "finale" ? f.phase === id : f.motif === id));

  // ------------------------------------------------------------------ exercices : répétition espacée
  const GAPS = [1, 2, 4, 8, 16, 30];                                   // jours avant la prochaine révision, par boîte
  C.MASTER = 3;                                                        // boîte à partir de laquelle une erreur est « éliminée » (3 réussites d'affilée, espacées)
  /** ajoute les fautes au paquet (sans doublon), garde au plus `cap` cartes : les non maîtrisées et les plus coûteuses d'abord */
  C.merge = (deck, fautes, day, cap) => {
    const by = new Map((deck || []).map((c) => [c.id, c]));
    for (const f of fautes) if (!by.has(f.id)) by.set(f.id, { ...f, box: 0, due: day, seen: 0, ok: 0, ko: 0 });
    return [...by.values()].sort((a, b) => (a.box >= C.MASTER) - (b.box >= C.MASTER) || b.t - a.t || b.loss - a.loss).slice(0, cap || 300);
  };
  /** la séance : cartes dues (jamais vues et ratées d'abord, les plus coûteuses en tête), `focus` = identifiant de fuite pour une séance ciblée */
  C.session = (deck, day, n, focus) => {
    let pool = (deck || []).filter((c) => c.due <= day && c.box < GAPS.length);
    if (focus) pool = C.inLeak(deck || [], focus).filter((c) => c.box < C.MASTER || c.due <= day);
    return pool.sort((a, b) => a.box - b.box || b.loss - a.loss).slice(0, n || 8);
  };
  /** note une carte : réussie du premier coup -> boîte suivante ; ratée -> retour à la première boîte, à revoir demain */
  C.grade = (card, ok, day) => {
    card.seen = (card.seen || 0) + 1;
    if (ok) { card.ok = (card.ok || 0) + 1; card.box = Math.min(GAPS.length, (card.box || 0) + 1); card.due = day + GAPS[Math.min(GAPS.length - 1, card.box - 1)]; }
    else { card.ko = (card.ko || 0) + 1; card.box = 0; card.due = day + 1; }
    return card;
  };
  C.mastered = (deck) => (deck || []).filter((c) => c.box >= C.MASTER).length;

  // ------------------------------------------------------------------ le plan « +100 Elo en 30 jours »
  /** log : [{d (jour), n (exercices), ok}] ; start : {d, elo} -> {day (1..30), left, streak, doneToday, elo0, goal, days:[30 × 0|1|2]} */
  C.plan = (start, log, day) => {
    if (!start) return null;
    const done = new Map((log || []).map((l) => [l.d, l]));
    let streak = 0; for (let d = done.has(day) ? day : day - 1; done.has(d); d--) streak++;
    const n = Math.min(30, day - start.d + 1), days = Array.from({ length: 30 }, (_, i) => { const d = start.d + i; return done.has(d) ? 2 : d < day ? 1 : 0; });   // 2 fait, 1 manqué, 0 à venir
    return { day: Math.max(1, n), left: Math.max(0, 30 - n), over: day - start.d >= 30, streak, doneToday: done.has(day), elo0: start.elo, goal: start.elo + 100, days, sessions: (log || []).filter((l) => l.d >= start.d).length };
  };
  /** Elo de jeu actuel : les 10 dernières parties jouées depuis le début du plan (sinon null) */
  C.eloNow = (scans, since) => {
    const S = scans.filter((x) => x && x.ok && x.t >= since).sort((a, b) => a.t - b.t).slice(-10), moves = S.reduce((a, x) => a + x.moves, 0);
    return S.length >= 2 && moves ? { elo: eloOf(S.reduce((a, x) => a + x.loss, 0) / moves), games: S.length } : null;
  };

  // ------------------------------------------------------------------ import de parties (PGN multiples)
  /** découpe un texte contenant plusieurs parties PGN */
  C.splitPgn = (text) => {
    const t = String(text || "").replace(/\r\n?/g, "\n").trim(); if (!t) return [];
    const parts = t.split(/\n\s*\n(?=\[Event |\[Site |\[White )/).map((x) => x.trim()).filter((x) => x.length > 20);
    return parts.length ? parts : [t];
  };
  /** camp d'un joueur dans un PGN d'après son pseudo */
  C.sideOf = (pgn, user) => {
    const u = String(user || "").trim().toLowerCase(); if (!u) return "";
    const w = (/\[White "([^"]*)"/.exec(pgn) || [])[1] || "", b = (/\[Black "([^"]*)"/.exec(pgn) || [])[1] || "";
    return w.toLowerCase() === u ? "w" : b.toLowerCase() === u ? "b" : "";
  };
  C.hash = hash;
})();
