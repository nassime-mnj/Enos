"use strict";
// MOTEUR DE PERSONNALITÉ du roster principal (G.R.I.N., T.I.T.A.N., E.C.H.O. ; D.E.C.O.Y., N.E.X.U.S., V.E.X., A.R.C.H., S.I.L.E.X., K.R.O.N. à venir).
// Documentation complète : android/BOTS.md. Logique PURE (aucun DOM) : testée sous Node (android/tests/node/persona_engine.test.js) et mesurée par android/tools/persona_lab.js.
//
// Principe : UN SEUL moteur (Stockfish, fonction `analyse` injectée : E.chessLocal.analyse dans l'appli, Stockfish 19 lite en ligne de commande dans persona_lab.js)
// propose 5 à 8 coups candidats (MultiPV) à profondeur fixe. Chaque personnage les note avec SES poids (mobilité, sécurité des rois, structure de pions, initiative,
// tactique, sacrifice vérifié, appât, territoire, finales, prévention du contre-jeu, ouverture) SANS JAMAIS sortir de sa limite de perte (cp, selon la phase de jeu).
// La force est réglée par un limiteur explicite (profondeur + limite de perte), calibré par des séries de parties contre Stockfish bridé (UCI_Elo).
// Sacrifices et mats annoncés : recherche de vérification plus profonde avant d'être choisis (sacrifice) ou annoncés (mat).
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const P = (E.persona = E.persona || {});
  const Ch = () => window.Chess;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PIECE_FR = { p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi" };
  const asMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
  const uciOf = (m) => m.from + m.to + (m.promotion || "");
  const other = (c) => (c === "w" ? "b" : "w");
  /** score d'une ligne (point de vue du camp au trait) ; mat = ±(10000 - n) */
  const scoreOf = (l) => (!l ? -99999 : l.mate != null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp || 0);
  P.scoreOf = scoreOf;
  P.PIECE_FR = PIECE_FR;

  // ------------------------------------------------------------------ plateau : tableau 64 cases (a1 = 0), attaques, structure
  function arr64(ch) { const a = new Array(64).fill(null); ch.board().forEach((row, r) => row.forEach((p, f) => { if (p) a[(7 - r) * 8 + f] = p; })); return a; }
  const sqName = (i) => "abcdefgh"[i & 7] + ((i >> 3) + 1);
  const sqIdx = (s) => s.charCodeAt(0) - 97 + (s.charCodeAt(1) - 49) * 8;
  const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const DI = [[1, 1], [1, -1], [-1, 1], [-1, -1]], OR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  /** cases attaquées par `col` (les pièces de son camp comptent : attaquer sa propre case = la défendre) : n = nombre d'attaquants, min = valeur du plus petit */
  function attacks(a, col) {
    const n = new Int8Array(64), min = new Int8Array(64).fill(99);
    const hit = (i, v) => { n[i]++; if (v < min[i]) min[i] = v; };
    for (let i = 0; i < 64; i++) {
      const p = a[i];
      if (!p || p.color !== col) continue;
      const f = i & 7, r = i >> 3, v = p.type === "k" ? 50 : VAL[p.type];
      const at = (df, dr) => { const F = f + df, R = r + dr; return F >= 0 && F < 8 && R >= 0 && R < 8 ? R * 8 + F : -1; };
      if (p.type === "p") { const d = col === "w" ? 1 : -1; for (const df of [-1, 1]) { const j = at(df, d); if (j >= 0) hit(j, v); } }
      else if (p.type === "n" || p.type === "k") { for (const [df, dr] of p.type === "n" ? KN : KG) { const j = at(df, dr); if (j >= 0) hit(j, v); } }
      else {
        for (const [df, dr] of p.type === "b" ? DI : p.type === "r" ? OR : DI.concat(OR)) {
          let F = f + df, R = r + dr;
          while (F >= 0 && F < 8 && R >= 0 && R < 8) { const j = R * 8 + F; hit(j, v); if (a[j]) break; F += df; R += dr; }
        }
      }
    }
    return { n, min };
  }
  P._attacks = attacks; P._arr64 = arr64;
  /** structure de pions d'un camp : pions doublés et isolés pénalisés, pions passés récompensés (plus ils sont avancés) */
  function pawnScore(a, col) {
    const mine = Array.from({ length: 8 }, () => []), theirs = Array.from({ length: 8 }, () => []);
    a.forEach((p, i) => { if (p && p.type === "p") (p.color === col ? mine : theirs)[i & 7].push(i >> 3); });
    let s = 0, passed = 0;
    for (let f = 0; f < 8; f++) {
      const here = mine[f];
      if (here.length > 1) s -= 0.5 * (here.length - 1);
      if (here.length && !(mine[f - 1] || []).length && !(mine[f + 1] || []).length) s -= 0.4 * here.length;
      for (const r of here) {
        const ahead = (rr) => (col === "w" ? rr > r : rr < r);
        if (![f - 1, f, f + 1].some((ff) => (theirs[ff] || []).some(ahead))) { passed++; s += 0.5 + (col === "w" ? r - 1 : 6 - r) / 6; }
      }
    }
    return { s, passed };
  }
  const kingSq = (a, col) => a.findIndex((p) => p && p.type === "k" && p.color === col);
  function zone(k) {
    const z = [];
    if (k < 0) return z;
    const f = k & 7, r = k >> 3;
    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) { const F = f + df, R = r + dr; if (F >= 0 && F < 8 && R >= 0 && R < 8) z.push(R * 8 + F); }
    return z;
  }
  function shield(a, col, k) {
    if (k < 0) return 0;
    const f = k & 7, r = k >> 3, d = col === "w" ? 1 : -1;
    let s = 0;
    for (let df = -1; df <= 1; df++) for (const dr of [d, 2 * d]) {
      const F = f + df, R = r + dr;
      if (F < 0 || F > 7 || R < 0 || R > 7) continue;
      const p = a[R * 8 + F];
      if (p && p.type === "p" && p.color === col) s += dr === d ? 1 : 0.5;
    }
    return s;
  }
  const material = (a, col) => a.reduce((s, p) => s + (p && p.color === col ? VAL[p.type] : 0), 0);
  const npm = (a) => a.reduce((s, p) => s + (p && p.type !== "p" && p.type !== "k" ? VAL[p.type] : 0), 0);
  /** phase de jeu : "open" (10 premiers coups, presque tout le matériel), "end" (≤ 26 points de pièces, pions et rois exclus, pour les deux camps), sinon "mid" */
  P.phaseOf = (fen) => { const a = arr64(new (Ch())(fen)), m = npm(a), full = +String(fen).split(" ")[5] || 1; return m <= 26 ? "end" : full <= 10 && m >= 54 ? "open" : "mid"; };
  P.material = (fen) => { const a = arr64(new (Ch())(fen)); return { w: material(a, "w"), b: material(a, "b"), npm: npm(a) }; };
  /** nombre de coups légaux du camp `col` (même s'il n'a pas le trait) */
  function mobilityOf(fen, col) {
    const f = fen.split(" ");
    if (f[1] === col) return new (Ch())(fen).moves().length;
    f[1] = col; f[3] = "-";
    try { return new (Ch())(f.join(" ")).moves().length; } catch (e) { return 0; }
  }
  P.mobilityOf = mobilityOf;

  // ------------------------------------------------------------------ caractéristiques d'un coup candidat
  /** Caractéristiques BRUTES du coup `line` ({uci, pv, cp|mate}) joué dans `fen`, vues du camp qui le joue. null si le coup est illégal. */
  P.features = (fen, line) => {
    const C = Ch(), ch = new C(fen), me = ch.turn(), op = other(me), a0 = arr64(ch);
    const capsBefore = ch.moves({ verbose: true }).some((m) => m.captured);
    const m = ch.move(asMove(line.uci));
    if (!m) return null;
    const a = arr64(ch), fenA = ch.fen(), aMe = attacks(a, me), aOp = attacks(a, op);
    const oppMoves = ch.moves({ verbose: true }), oppActive = oppMoves.filter((x) => x.captured || /[+#]/.test(x.san)).length;
    let territory = 0;
    for (let i = 0; i < 64; i++) if ((me === "w" ? i >= 32 : i < 32) && aMe.n[i]) territory++;
    const kMe = kingSq(a, me), kOp = kingSq(a, op);
    const kingSafety = shield(a, me, kMe) - 0.35 * zone(kMe).reduce((s, i) => s + aOp.n[i], 0);
    const kingAttack = zone(kOp).reduce((s, i) => s + aMe.n[i], 0) + (ch.in_check() ? 2 : 0);
    let threats = 0;
    for (let i = 0; i < 64; i++) {
      const p = a[i];
      if (p && p.type !== "k" && p.color === op && aMe.n[i] && (!aOp.n[i] || aMe.min[i] < VAL[p.type])) threats += VAL[p.type] >= 3 ? 1 : 0.4;
    }
    let blocked = 0;
    for (let i = 0; i < 56; i++) { const p = a[i], q = a[i + 8]; if (p && q && p.type === "p" && q.type === "p" && p.color === "w" && q.color === "b") blocked++; }
    const ps = pawnScore(a, me), po = pawnScore(a, op);
    // la ligne principale : coups forçants, prises, sacrifice (matériel rendu au 2e demi-coup et pas récupéré au 3e), matériel échangé
    const pv = line.pv && line.pv.length ? line.pv : [line.uci], c2 = new C(fen), base = material(a0, me) - material(a0, op), tot0 = material(a0, me) + material(a0, op);
    let forcing = 0, caps = 0, d2 = 0, d3 = 0, traded = 0, sacPiece = "";
    // restriction DURABLE : coups légaux adverses après notre coup et après notre coup suivant de la ligne, en écartant les positions où il est en échec
    // (un échec réduit ses coups pour un demi-coup seulement : T.I.T.A.N. ne doit pas « restreindre » en donnant des échecs)
    const mobs = [];
    let swapMob = null;
    for (let k = 0; k < Math.min(6, pv.length); k++) {
      const x = c2.move(asMove(pv[k]));
      if (!x) break;
      if ((k === 0 || k === 2) && !c2.in_check()) mobs.push(c2.moves().length);
      if (k === 1 && swapMob == null) swapMob = mobilityOf(c2.fen(), op);
      if (k % 2 === 0 && (x.captured || /[+#]/.test(x.san))) forcing++;
      if (x.captured) caps++;
      const b2 = arr64(c2), net = material(b2, me) - material(b2, op);
      if (k === 1) { d2 = base - net; if (x.captured && !x.flags.includes("e")) sacPiece = x.captured; }
      if (k === 2) d3 = base - net;
      if (k === 3) traded = tot0 - (material(b2, me) + material(b2, op));
    }
    if (pv.length < 3) d3 = d2;
    const holdMob = mobs.length ? mobs.reduce((t, x) => t + x, 0) / mobs.length : swapMob != null ? swapMob : oppMoves.length;
    const ti = sqIdx(m.to), tp = a[ti];
    const movedHang = tp && aOp.n[ti] && (!aMe.n[ti] || aOp.min[ti] < VAL[tp.type]) ? (aMe.n[ti] ? VAL[tp.type] - aOp.min[ti] : VAL[tp.type]) : 0;
    // appât : l'adversaire peut « gagner » du matériel en apparence (prise naïve) alors que le moteur garde ce coup dans la fenêtre : la prise est empoisonnée
    let bait = null;
    for (const x of oppMoves) {
      if (!x.captured) continue;
      const i = sqIdx(x.to), gain = aMe.n[i] ? VAL[x.captured] - VAL[x.piece] : VAL[x.captured];
      if (gain >= 2 && (!bait || gain > bait.gain)) bait = { uci: uciOf(x), san: x.san, gain, piece: x.captured, sq: x.to };
    }
    const quiet = !m.captured && !/[+#]/.test(m.san);
    return {
      uci: line.uci, san: m.san, piece: m.piece, captured: m.captured || "", check: /[+#]/.test(m.san), promotion: m.promotion || "",
      oppMob: oppMoves.length, holdMob, oppActive, myMob: mobilityOf(fenA, me), territory, kingSafety, kingAttack, threats, blocked, pawns: ps.s - po.s, passed: ps.passed,
      forcing, caps, sac: d2 >= 2 && d3 >= 1 && sacPiece && sacPiece !== "p" ? d2 : 0, sacPiece, traded,
      retreat: m.piece !== "p" && m.piece !== "k" && (me === "w" ? m.to[1] < m.from[1] : m.to[1] > m.from[1]),
      quiet, quietWhenCaptures: quiet && capsBefore, movedHang, bait, fenAfter: fenA,
    };
  };

  // caractéristiques RELATIVES (ramenées entre 0 et 1 parmi les candidats) et ABSOLUES (déjà entre 0 et 1,5)
  const REL = ["mobility", "restrict", "territory", "kingSafety", "kingAttack", "pawns", "closed", "initiative", "tactical", "prophylaxis", "simplify"];
  const relOf = (f, adv) => ({
    mobility: f.myMob, restrict: -(f.holdMob != null ? f.holdMob : f.oppMob), territory: f.territory, kingSafety: f.kingSafety, kingAttack: f.kingAttack, pawns: f.pawns, closed: f.blocked,
    initiative: f.forcing + 0.5 * f.threats + (f.check ? 0.5 : 0), tactical: f.threats + 0.5 * f.caps + 0.2 * f.kingAttack, prophylaxis: -f.oppActive, simplify: f.traded * adv,
  });
  P.REL = REL;

  // ------------------------------------------------------------------ les personnages : poids et limiteur de force
  // w : poids des caractéristiques (eval = poids de la perte en cp, ramenée à la limite de perte) ; depth : profondeur des candidats ; multipv : nombre de candidats ;
  // maxLoss : perte maximale admise (cp) selon la phase ; verifyDepth : profondeur de vérification des sacrifices et des mats ; sacLoss : un sacrifice est « correct » s'il reste
  // à moins de sacLoss cp du meilleur coup à la profondeur de vérification (et ne perd pas) ; temp : petit bruit pour varier les parties (jamais au-delà de la limite de perte).
  // Les profondeurs sont celles mesurées par persona_lab.js (voir android/BOTS.md) : changer un poids = refaire la mesure.
  P.STYLES = {
    grin: { id: "grin", elo: 3000, depth: 8, multipv: 6, verifyDepth: 14, sacLoss: 35, maxLoss: { open: 20, mid: 40, end: 20 }, hardCap: 70, mateSlack: 2, temp: 0.08,
      w: { eval: 1, sacrifice: 0.95, paradox: 0.55, bait: 0.25, initiative: 0.45, tactical: 0.4, kingAttack: 0.35, mobility: 0.1, closed: -0.25, simplify: -0.2, opening: 0.4 },
      book: { "": ["e2e4"], "e2e4 e7e5": ["g1f3"], "e2e4 e7e5 g1f3 b8c6": ["f1c4"], "e2e4": ["e7e5", "c7c5"], "d2d4": ["g8f6"], "c2c4": ["e7e5"], "g1f3": ["c7c5"] } },
    titan: { id: "titan", elo: 2600, depth: 5, multipv: 6, verifyDepth: 14, sacLoss: 30, maxLoss: { open: 25, mid: 45, end: 20 }, hardCap: 80, mateSlack: 0, temp: 0.04,
      w: { eval: 1, restrict: 1, territory: 0.45, closed: 0.35, prophylaxis: 0.45, kingSafety: 0.35, pawns: 0.3, sacrifice: -0.6, simplify: 0.1, opening: 0.4 },
      book: { "": ["d2d4"], "d2d4 d7d5": ["c2c4"], "d2d4 g8f6": ["c2c4"], "e2e4": ["c7c6", "e7e6"], "d2d4": ["d7d5"], "c2c4": ["e7e6"], "g1f3": ["d7d5"] } },
    echo: { id: "echo", elo: 0, depth: 9, multipv: 6, verifyDepth: 12, sacLoss: 40, maxLoss: { open: 30, mid: 50, end: 30 }, hardCap: 120, mateSlack: 0, temp: 0.05,
      w: { eval: 1, mobility: 0.15, tactical: 0.15, kingSafety: 0.15, opening: 0.6 }, book: {} },
    // GLORIUS (1.165) : le commandant. PAS de limiteur de force : recherche au TEMPS (profondeur plafond 40, plafond de temps donné par persona_play.js : 2,5 fois celui
    // d'E.N.O.S.), limite de perte quasi nulle (10 cp au milieu, 0 en finale). Son arme : la PRESSION PRATIQUE. Entre des coups de même valeur, il prend celui qui laisse
    // le MOINS de bonnes réponses à l'adversaire (« narrow » : réponses à moins de `margin` cp de la meilleure, comptées par une recherche dans chaque position), puis
    // celui qui retire des coups, attaque le roi et garde l'initiative ; en avance, il échange (simplify). Mat : toujours le plus court. Elo 3910 = cible, pas une mesure.
    glorius: { id: "glorius", elo: 3910, depth: 40, multipv: 4, verifyDepth: 30, sacLoss: 12, maxLoss: { open: 6, mid: 10, end: 0 }, hardCap: 12, mateSlack: 0, temp: 0.01,
      narrow: { n: 3, depth: 16, ms: 380, margin: 70 },
      w: { eval: 1, narrow: 0.9, restrict: 0.4, kingAttack: 0.35, initiative: 0.3, territory: 0.2, sacrifice: 0.3, simplify: 0.25, opening: 0.5 },
      book: { "": ["e2e4"], "e2e4 e7e5": ["g1f3"], "e2e4 e7e5 g1f3 b8c6": ["f1b5"], "e2e4 c7c5": ["g1f3"], "e2e4 e7e6": ["d2d4"], "e2e4 c7c6": ["d2d4"],
        "e2e4": ["c7c5"], "e2e4 c7c5 g1f3": ["d7d6"], "d2d4": ["g8f6"], "d2d4 g8f6 c2c4": ["g7g6"], "c2c4": ["e7e5"], "g1f3": ["g8f6"] } },
  };
  /** neutre : mêmes candidats, aucun goût (sert de témoin dans les mesures) */
  P.STYLES.neutral = { id: "neutral", depth: 9, multipv: 6, verifyDepth: 0, maxLoss: { open: 0, mid: 0, end: 0 }, hardCap: 0, temp: 0, w: { eval: 1 }, book: {} };

  /** coups d'ouverture préférés du personnage dans la position atteinte par `path` (liste d'uci depuis la position initiale) */
  P.bookFor = (S, path) => (S.book && S.book[(path || []).join(" ")]) || [];

  // ------------------------------------------------------------------ choix du coup
  /**
   * o : {style, analyse(fen, {multipv, depth, movetime, searchmoves}) → Promise<{lines:[{uci, pv, cp|mate}]}>, path (uci joués depuis le départ), movetime (plafond par recherche),
   *      lossScale (E.C.H.O. : élargit/resserre la limite de perte), rng}
   * Retour : {uci, cp, mate, phase, loss, tags:{sac, mate, bait, paradox, book}, best:{uci, cp, mate}, cands:[{uci, san, loss, score}], feat}
   */
  P.choose = async (fen, o) => {
    const S = o.style, C = Ch(), ch = new C(fen), legal = ch.moves({ verbose: true }).map(uciOf), rng = o.rng || Math.random;
    if (!legal.length) return null;
    const A = (opts) => o.analyse(fen, o.movetime ? { movetime: o.movetime, ...opts } : opts), phase = P.phaseOf(fen);
    const r = await A({ multipv: Math.max(1, Math.min(S.multipv || 6, legal.length)), depth: S.depth });
    const lines = ((r && r.lines) || []).filter((l) => l && l.uci && legal.includes(l.uci));
    if (!lines.length) { const u = r && r.best && legal.includes(r.best) ? r.best : legal[0]; return { uci: u, cp: null, mate: null, phase, loss: 0, tags: {}, best: { uci: u }, cands: [] }; }
    const top = lines[0], best = { uci: top.uci, cp: top.cp, mate: top.mate };
    // MAT POUR NOUS : jamais lâché. G.R.I.N. préfère le mat spectaculaire (sacrifice, pièce laissée en prise) s'il n'est pas plus long que mateSlack ; tout mat annoncé est vérifié plus profond.
    if (top.mate > 0) {
      const pool = lines.filter((l) => l.mate > 0 && l.mate <= top.mate + (S.mateSlack || 0));
      let pick = top;
      if ((S.w.sacrifice || 0) > 0 || (S.w.paradox || 0) > 0) {
        const spec = pool.map((l) => ({ l, f: P.features(fen, l) })).filter((x) => x.f && (x.f.sac || x.f.movedHang >= 3 || (x.f.quiet && x.f.sacPiece)));
        spec.sort((a, b) => (b.f.sac || b.f.movedHang) - (a.f.sac || a.f.movedHang) || a.l.mate - b.l.mate);
        if (spec.length) pick = spec[0].l;
      }
      const tags = {};
      if (S.verifyDepth) {
        const v = await A({ multipv: 1, depth: S.verifyDepth, searchmoves: [pick.uci] }), vl = v && v.lines && v.lines[0];
        if (vl && vl.mate > 0) tags.mate = { n: vl.mate, spectacular: pick !== top };
        else if (pick !== top) { pick = top; const v2 = await A({ multipv: 1, depth: S.verifyDepth, searchmoves: [top.uci] }), w2 = v2 && v2.lines && v2.lines[0]; if (w2 && w2.mate > 0) tags.mate = { n: w2.mate, spectacular: false }; }
      }
      return { uci: pick.uci, cp: null, mate: pick.mate, phase, loss: 0, tags, best, cands: pool.map((l) => ({ uci: l.uci, loss: 0 })), feat: null };
    }
    if (top.mate < 0 || !S.hardCap) return { uci: top.uci, cp: top.cp, mate: top.mate, phase, loss: 0, tags: {}, best, cands: [{ uci: top.uci, loss: 0 }], feat: null };
    const maxL = Math.min(S.hardCap * Math.max(1, o.lossScale || 1), (S.maxLoss[phase] != null ? S.maxLoss[phase] : 50) * (o.lossScale || 1)), t = scoreOf(top), adv = t >= 120 ? 1 : t <= -120 ? -1 : 0;
    const F = lines.filter((l) => !(l.mate < 0) && t - scoreOf(l) <= maxL).map((l) => ({ l, f: P.features(fen, l) })).filter((x) => x.f);
    // SACRIFICES : seulement s'ils tiennent à une recherche plus profonde (sinon ils ne sont pas récompensés ; s'ils perdent trop, ils sont écartés)
    if ((S.w.sacrifice || 0) > 0 && S.verifyDepth) {
      let deep = null;
      for (const x of F.filter((y) => y.f.sac)) {
        if (!deep) { const d = await A({ multipv: 1, depth: S.verifyDepth }); deep = d && d.lines && d.lines[0]; if (!deep) break; }
        const d2 = await A({ multipv: 1, depth: S.verifyDepth, searchmoves: [x.l.uci] }), dl = d2 && d2.lines && d2.lines[0];
        x.sacOk = !!dl && scoreOf(dl) >= scoreOf(deep) - (S.sacLoss || 40) && scoreOf(dl) >= -30;
        x.deep = dl;
        if (dl && scoreOf(deep) - scoreOf(dl) > maxL) x.drop = true;
      }
    }
    const live = F.filter((x) => !x.drop);
    if (!live.length) return { uci: top.uci, cp: top.cp, mate: top.mate, phase, loss: 0, tags: {}, best, cands: [], feat: null };
    // PRESSION PRATIQUE (GLORIUS) : pour les meilleurs candidats, combien de bonnes réponses reste-t-il à l'adversaire ? (recherche MultiPV dans la position après le coup)
    if (S.narrow && (S.w.narrow || 0) > 0 && live.length > 1) {
      const N = S.narrow;
      for (const x of live.slice().sort((a, b) => scoreOf(b.l) - scoreOf(a.l)).slice(0, N.n || 3)) {
        const c2 = new C(fen); if (!c2.move(asMove(x.l.uci)) || c2.game_over()) continue;
        const nl = c2.moves().length;
        if (nl <= 1) { x.good = nl; x.replies = nl; continue; }                                      // un seul coup légal : forcé, mais pas un « choix » à trouver
        const r2 = await o.analyse(c2.fen(), { multipv: Math.min(5, nl), depth: N.depth || 16, movetime: N.ms || 380 });
        const ls = ((r2 && r2.lines) || []).filter((l) => l && l.uci);
        if (!ls.length) continue;
        const b0 = scoreOf(ls[0]);
        x.good = ls.filter((l) => b0 - scoreOf(l) <= (N.margin || 70)).length; x.replies = Math.min(5, nl); x.oppBest = b0;
      }
    }
    const raw = live.map((x) => relOf(x.f, adv)), norm = {};
    REL.forEach((k) => { const vs = raw.map((v) => v[k]), lo = Math.min(...vs), hi = Math.max(...vs); norm[k] = vs.map((v) => (hi > lo ? (v - lo) / (hi - lo) : 0)); });
    const book = P.bookFor(S, o.path), w = S.w;
    live.forEach((x, i) => {
      const f = x.f, loss = t - scoreOf(x.l);
      x.ab = {
        sacrifice: f.sac ? ((w.sacrifice || 0) > 0 ? (x.sacOk ? Math.min(1.5, 0.5 + f.sac / 6) : 0) : 1) : 0,
        paradox: Math.min(1.5, (f.movedHang >= 2 ? 1 : 0) + (f.promotion && f.promotion !== "q" ? 1 : 0) + (f.retreat && f.quietWhenCaptures ? 0.5 : 0)),
        bait: f.bait ? Math.min(1, f.bait.gain / 5) : 0,
        opening: book.includes(x.l.uci) ? 1 : 0,
        narrow: x.good != null && x.replies >= 2 ? (5 - Math.min(5, x.good)) / 4 : 0,
      };
      let s = -(w.eval || 1) * loss / Math.max(10, maxL);
      REL.forEach((k) => { if (w[k]) s += w[k] * norm[k][i]; });
      Object.keys(x.ab).forEach((k) => { if (w[k]) s += w[k] * x.ab[k]; });
      x.score = s + (S.temp || 0) * rng(); x.loss = loss;
    });
    // répertoire : un coup du répertoire qui tient dans la limite de perte passe avant tout le reste (le personnage a SES ouvertures)
    live.sort((a, b) => (b.ab.opening - a.ab.opening) || (b.score - a.score));
    const pick = live[0], f = pick.f, tags = {};
    if (f.sac && pick.sacOk) tags.sac = { deficit: f.sac, piece: f.sacPiece, cp: scoreOf(pick.deep) };
    if (pick.ab.paradox >= 1) tags.paradox = { hang: f.movedHang, under: !!(f.promotion && f.promotion !== "q") };
    if (f.bait) tags.bait = f.bait;
    if (pick.ab.opening) tags.book = true;
    // « un seul coup te garde en vie » : vrai seulement si UNE réponse tient (les autres perdent plus de `margin` cp) ET que l'adversaire n'est pas déjà perdu
    if (pick.good === 1 && pick.replies >= 2 && pick.oppBest >= -150) tags.narrow = { good: 1, of: pick.replies };
    if (f.promotion) tags.promo = f.promotion;
    return { uci: pick.l.uci, cp: pick.l.cp, mate: pick.l.mate, phase, loss: pick.loss, tags, best, cands: live.map((x) => ({ uci: x.l.uci, san: x.f.san, loss: x.loss, score: Math.round(x.score * 1000) / 1000 })), feat: f };
  };

  // ------------------------------------------------------------------ E.C.H.O. : profil du joueur (UNIQUEMENT ses parties enregistrées) et adaptation
  const PH0 = () => ({ n: 0, loss: 0, bl: 0 });
  const eloOfAcpl = (acpl) => Math.max(100, Math.min(3200, Math.round(3100 * Math.exp(-0.01 * acpl) / 10) * 10));     // même formule que le bilan de la partie (js/game_review.js)
  P.eloOfAcpl = eloOfAcpl;
  /**
   * Profil à partir des parties enregistrées (E.settings "defi.hist" : coups uci/san, jugement, perte). o : {since (horodatage de la dernière réinitialisation), botId}.
   * Tout ce qui est renvoyé est COMPTÉ, jamais supposé : nombre de parties, premiers coups, réponses, perte moyenne par phase, gaffes, roques, niveau estimé (si assez de coups).
   */
  P.profile = (recs, o) => {
    o = o || {};
    const C = Ch(), since = o.since || 0;
    const games = (recs || []).filter((r) => r && (r.me === "w" || r.me === "b") && Array.isArray(r.mv) && r.mv.length >= 4 && (r.t || 0) > since);
    const out = { games: games.length, vsBot: 0, botRes: { w: 0, d: 0, l: 0 }, first: {}, reply: {}, ph: { open: PH0(), mid: PH0(), end: PH0() }, castle: { k: 0, q: 0, none: 0 }, bl: 0, capBl: 0, moves: 0, perGame: [] };
    for (const r of games) {
      const ch = new C();
      let castled = "", n = 0, loss = 0;
      if (o.botId && r.id === o.botId) {
        out.vsBot++;
        const win = /Blancs gagnent/.test(r.result || "") ? "w" : /Noirs gagnent/.test(r.result || "") ? "b" : "";
        out.botRes[!win ? "d" : win === r.me ? "w" : "l"]++;
      }
      for (let i = 0; i < r.mv.length; i++) {
        const m = r.mv[i], col = i % 2 ? "b" : "w", fenB = ch.fen();
        if (col === r.me) {
          const san = m[1] || "", key = m[2] || "", l = Math.min(1000, Math.max(0, +m[3] || 0));
          if (i === 0) out.first[san] = (out.first[san] || 0) + 1;
          if (i === 1 && r.mv[0]) { const k = r.mv[0][1]; out.reply[k] = out.reply[k] || {}; out.reply[k][san] = (out.reply[k][san] || 0) + 1; }
          if (/^O-O-O/.test(san)) castled = castled || "q"; else if (/^O-O/.test(san)) castled = castled || "k";
          if (key !== "book") {
            const ph = out.ph[P.phaseOf(fenB)];
            ph.n++; ph.loss += l; n++; loss += l; out.moves++;
            if (key === "blunder") { ph.bl++; out.bl++; if (/x/.test(san)) out.capBl++; }
          }
        }
        if (!ch.move(asMove(m[0]))) break;
      }
      out.castle[castled || "none"]++;
      if (n >= 10) out.perGame.push({ t: r.t || 0, elo: eloOfAcpl(loss / n), n });
    }
    Object.values(out.ph).forEach((p) => { p.avg = p.n ? Math.round(p.loss / p.n) : null; });
    const recent = out.perGame.slice(-10).map((x) => x.elo).sort((a, b) => a - b);
    out.elo = recent.length >= 3 ? recent[Math.floor(recent.length / 2)] : null;                 // médiane des 10 dernières parties (au moins 3)
    const ranked = Object.entries(out.ph).filter(([, p]) => p.n >= 20).sort((a, b) => b[1].avg - a[1].avg);
    out.weak = ranked.length >= 2 && ranked[0][1].avg >= ranked[1][1].avg + 10 ? ranked[0][0] : "";   // phase nettement la plus coûteuse
    out.greedy = out.bl >= 4 && out.capBl / out.bl >= 0.5;                                           // la moitié de ses gaffes au moins sont des prises
    out.target = out.elo ? Math.max(1300, Math.min(2900, out.elo + 100)) : 1800;
    const top = (o2) => Object.entries(o2 || {}).sort((a, b) => b[1] - a[1])[0];
    const f = top(out.first);
    out.fav = f ? { san: f[0], n: f[1], of: Object.values(out.first).reduce((a, b) => a + b, 0) } : null;
    return out;
  };
  /** Niveaux d'E.C.H.O. : profondeur et limite de perte pour un Elo visé. Elo mesurés par persona_lab.js (référence Stockfish UCI_Elo) : voir android/BOTS.md. */
  // NIVEAUX MESURÉS (android/tools/persona_lab.js, 05/12/2026) : 40 parties chacun contre Stockfish 19 lite bridé (150 ms par coup), Elo de performance et
  // intervalle à 95 % (échelle de Stockfish). Plancher connu : même à profondeur 1 et perte admise ×8, il joue vers 1580 ; plus faible, il faudrait des erreurs
  // délibérées, ce que la direction n'autorise pas hors d'un limiteur calibré. Un joueur sous 1500 affronte donc un E.C.H.O. plus fort que « son niveau + 100 ».
  P.ECHO_LEVELS = [
    { elo: 1570, lo: 1450, hi: 1687, games: 40, depth: 1, multipv: 8, lossScale: 5 },
    { elo: 1670, lo: 1531, hi: 1807, games: 40, depth: 1, multipv: 8, lossScale: 3 },
    { elo: 1850, lo: 1732, hi: 1963, games: 40, depth: 2, multipv: 8, lossScale: 2 },
    { elo: 2050, lo: 1945, hi: 2160, games: 40, depth: 2, multipv: 7, lossScale: 1.2 },
    { elo: 2350, lo: 2245, hi: 2460, games: 40, depth: 3, multipv: 6, lossScale: 1 },
    { elo: 2620, lo: 2511, hi: 2724, games: 40, depth: 5, multipv: 6, lossScale: 1 },
    { elo: 3010, lo: 2897, hi: 3119, games: 40, depth: 8, multipv: 5, lossScale: 0.7 },
  ];
  P.echoLevel = (target) => { const L = P.ECHO_LEVELS; let best = L[0]; for (const x of L) if (Math.abs(x.elo - target) < Math.abs(best.elo - target)) best = x; return best; };
  /**
   * Style d'E.C.H.O. calculé à partir du profil : son niveau suit le tien (Elo estimé + 100), son ouverture est TON ouverture, et il pousse la partie
   * vers ce qui te coûte le plus (finales -> simplifier ; gaffes en prenant -> appâts ; ouverture -> initiative tôt). Retour : {style, lossScale, why:[...]}
   */
  P.echoStyle = (prof, path, color) => {
    const base = P.STYLES.echo, lv = P.echoLevel(prof ? prof.target : 1800), w = { ...base.w }, why = [];
    if (prof && prof.weak === "end") { w.simplify = 0.6; why.push("end"); }
    if (prof && prof.weak === "mid") { w.tactical = 0.4; w.kingAttack = 0.25; why.push("mid"); }
    if (prof && prof.weak === "open") { w.initiative = 0.35; why.push("open"); }
    if (prof && prof.greedy) { w.bait = 0.5; why.push("greedy"); }
    const book = {};
    if (prof && prof.fav && color === "w") { const u = sanToUci(new (Ch())(), prof.fav.san); if (u) book[""] = [u]; }
    if (prof && color === "b" && path && path.length === 1) {
      const ch = new (Ch())(), m = ch.move(asMove(path[0])), rep = m && prof.reply[m.san];
      const fav = rep && Object.entries(rep).sort((a, b) => b[1] - a[1])[0];
      if (fav) { const u = sanToUci(ch, fav[0]); if (u) book[path[0]] = [u]; }
    }
    return { style: { ...base, depth: lv.depth, multipv: lv.multipv, w, book }, lossScale: lv.lossScale, level: lv, why };
  };
  function sanToUci(ch, san) { const m = ch.move(san); if (!m) return ""; ch.undo(); return uciOf(m); }
  P.sanToUci = sanToUci;
})();
