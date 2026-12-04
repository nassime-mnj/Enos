"use strict";
// BOT « VINYMO & NASKO » (3320 Elo) — E.duo : ils réfléchissent À VOIX HAUTE avant de jouer. Répertoire : js/duo_lines.js ; voix : js/duo_voice.js + audio/voice/duo/.
// À chaque coup (environ une fois sur deux), une DISCUSSION vraie pour la position :
//   A. la GAFFE : l'un propose un coup naturel qui perd (le moteur le vérifie), l'autre le reprend avec la VRAIE réfutation (mat, échec à la découverte,
//      fourchette, pièce en l'air, clouage, pion qui attaque…), ce que ça coûte, puis le coup qu'il conseille et pourquoi ; le premier s'incline.
//   B. « oe c'est bien, mais tema ce coup » : l'un propose un bon coup (2ᵉ ou 3ᵉ ligne du moteur), l'autre trouve mieux (le brillant s'il existe).
//   C. ils sont d'accord ; D. ils bavardent pendant la réflexion.
// Les rôles (qui propose, qui reprend) s'inversent toutes les 2, 3 ou 4 discussions. Chaque réplique est assemblée à partir de morceaux enregistrés,
// enchaînés à l'oreille (Web Audio) ; tous les morceaux sont tirés SANS REMISE, sacs mémorisés d'une partie à l'autre (aucune répétition avant épuisement).
(() => {
  const E = window.ENOS, D = window.ENOS_DUO_LINES;
  if (!E || !D) return;
  const X = D.expand(), VOX = () => window.ENOS_DUO_VOICE || { leo: {}, nasko: {} };
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const CFG = { p: null, roll: null };                                                       // tests : forcer la discussion (p) et son type (roll : < 0,5 gaffe, < 0,85 « mais tema », sinon d'accord)
  const other = (v) => (v === "leo" ? "nasko" : "leo");
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const score = (l) => (l.mate != null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp || 0);       // point de vue du camp au trait

  // ---------------------------------------------------------------- tirage sans remise, mémorisé (E.store : pas d'événement « settings » à chaque réplique)
  let BAGS = null;
  const bags = () => BAGS || (BAGS = E.store.get("duo.bags", {}) || {});
  function draw(key, n, ok) {
    const B = bags();
    let bag = (B[key] || []).filter((i) => i < n);
    if (!bag.length) { bag = [...Array(n).keys()]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    let at = ok ? bag.findIndex(ok) : 0;
    if (at < 0) { if (!ok) return -1; const all = [...Array(n).keys()].filter(ok); if (!all.length) return -1; return all[Math.floor(Math.random() * all.length)]; }
    const i = bag.splice(at, 1)[0];
    B[key] = bag; E.store.set("duo.bags", B);
    return i;
  }
  /** morceau d'un emplacement (« p_open », « t_hang.n »…) pour une voix : un indice tiré sans remise, le même pour les deux voix */
  const piece = (v, slot) => { const arr = X[v][slot]; if (!arr || !arr.length) return null; const i = draw(slot, arr.length); return { t: arr[i], v }; };
  const mvPart = (v, key) => ({ t: X[v].mv[key], v, mv: true });

  // ---------------------------------------------------------------- coups
  /** clé d'un coup (« nc4 », « pe4 », « OO ») et le coup détaillé */
  function mvKey(fen, uci) {
    const c = new Chess(fen), m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    if (!m) return null;
    const key = m.flags.includes("k") ? "OO" : m.flags.includes("q") ? "OOO" : m.piece + m.to;
    return { key, m, c };
  }
  /** clé d'un coup écrit en notation (« Nxe5+ », « O-O ») */
  function sanKey(san) {
    if (!san) return null;
    if (/^O-O-O/.test(san)) return "OOO";
    if (/^O-O/.test(san)) return "OO";
    const sq = san.match(/[a-h][1-8]/g); if (!sq) return null;
    return ("KQRBN".includes(san[0]) ? san[0].toLowerCase() : "p") + sq[sq.length - 1];
  }
  const FL = "abcdefgh", sqXY = (s) => [FL.indexOf(s[0]), +s[1] - 1], xySq = (x, y) => FL[x] + (y + 1);
  /** la pièce en `from` (type t, couleur col) attaque-t-elle `to` ? (rayons bloqués) */
  function attacks(c, from, to) {
    const p = c.get(from); if (!p) return false;
    const [x0, y0] = sqXY(from), [x1, y1] = sqXY(to), dx = x1 - x0, dy = y1 - y0, ax = Math.abs(dx), ay = Math.abs(dy);
    if (!ax && !ay) return false;
    if (p.type === "p") return ax === 1 && dy === (p.color === "w" ? 1 : -1);
    if (p.type === "n") return (ax === 1 && ay === 2) || (ax === 2 && ay === 1);
    if (p.type === "k") return ax <= 1 && ay <= 1;
    const diag = ax === ay, line = !ax || !ay;
    if ((p.type === "b" && !diag) || (p.type === "r" && !line) || (p.type === "q" && !diag && !line)) return false;
    const sx = Math.sign(dx), sy = Math.sign(dy);
    for (let k = 1; k < Math.max(ax, ay); k++) if (c.get(xySq(x0 + sx * k, y0 + sy * k))) return false;
    return true;
  }
  const kingSq = (c, col) => { let s = null; c.board().forEach((r, i) => r.forEach((q, j) => { if (q && q.type === "k" && q.color === col) s = FL[j] + (8 - i); })); return s; };
  const piecesOf = (c, col) => { const out = []; c.board().forEach((r, i) => r.forEach((q, j) => { if (q && q.color === col) out.push({ sq: FL[j] + (8 - i), type: q.type }); })); return out; };

  /** matériel échangé sur la ligne (jusqu'à 8 demi-coups) : pièces perdues par `me` et prises à l'adversaire */
  function material(fen, pv, me) {
    const c = new Chess(fen), lost = [], won = [];
    for (const u of (pv || []).slice(0, 8)) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
      if (!m) break;
      if (m.captured) (m.color === me ? won : lost).push(m.captured);
    }
    const sum = (a) => a.reduce((s, t) => s + (t === "k" ? 0 : VAL[t]), 0);
    return { lost, won, net: sum(lost) - sum(won) };
  }
  const top = (arr) => arr.filter((t) => t !== "k" && t !== "p").sort((a, b) => VAL[b] - VAL[a])[0] || null;
  /** ce que coûte la gaffe : « et tu perds ton cavalier », « et tu perds la qualité », « et tu perds un pion » */
  function cost(mat) {
    const big = top(mat.lost);
    if (mat.net >= 1.5 && mat.net < 2.5 && mat.lost.includes("r") && (mat.won.includes("n") || mat.won.includes("b"))) return { slot: "c_exch" };
    if (mat.net >= 1.5 && big) return { slot: "c_lose." + big, piece: big };                // une pièce contre un pion : c'est la pièce qu'on perd
    if (mat.net >= 0.8) return { slot: "c_lose.p", piece: "p" };
    return null;
  }

  /**
   * Pourquoi la gaffe perd, d'après la VRAIE suite du moteur (line.pv[0] = la gaffe, pv[1] = la réponse) -> morceaux du correcteur, ou null si ça ne s'explique pas simplement.
   * Chaque morceau dit un fait vrai de la position.
   */
  function explain(fen, line, me) {
    if (line.mate != null && line.mate < 0) return [{ slot: line.mate === -1 ? "t_mate1" : "t_mateN" }];
    const pv = line.pv || []; if (pv.length < 2) return null;
    const a = mvKey(fen, pv[0]); if (!a) return null;
    const fen1 = a.c.fen(), b = mvKey(fen1, pv[1]); if (!b) return null;
    const c2 = b.c, r = b.m, opp = r.color, mat = material(fen, pv, me), cs = cost(mat);
    if (!cs) return null;
    const out = (head) => [head, cs];
    // 1) il prend tout de suite la pièce qui coûte : « ton cavalier est en l'air, il le prend gratos » (le morceau dit déjà la perte)
    if (r.captured && cs.piece && r.captured === cs.piece && cs.piece !== "p") return [{ slot: "t_hang." + cs.piece }];
    // 2) échec : à la découverte (la pièce qui bouge ne donne pas l'échec) ou direct (avec fourchette si elle attaque aussi une grosse pièce)
    if (c2.in_check()) {
      const ks = kingSq(c2, me), direct = ks && attacks(c2, r.to, ks);
      if (!direct) return out({ slot: "t_disc." + r.piece });
      const hit = piecesOf(c2, me).filter((q) => q.type !== "k" && VAL[q.type] >= 3 && VAL[q.type] > VAL[r.piece] && attacks(c2, r.to, q.sq));
      if (hit.length) return out({ slot: "t_fork." + r.piece });
      return out({ slot: "t_check" });
    }
    // 3) fourchette : la pièce qui vient d'arriver attaque deux pièces qui valent plus qu'elle
    const hit = piecesOf(c2, me).filter((q) => (q.type === "k" || (VAL[q.type] >= 3 && VAL[q.type] > VAL[r.piece])) && attacks(c2, r.to, q.sq));
    if (hit.length >= 2) return out({ slot: "t_fork." + r.piece });
    // 4) clouage : une pièce longue vise une de tes pièces, avec derrière ton roi ou une pièce plus grosse
    if ("brq".includes(r.piece)) {
      const [x0, y0] = sqXY(r.to);
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if ((r.piece === "b" && (!sx || !sy)) || (r.piece === "r" && sx && sy)) continue;
        let first = null;
        for (let k = 1; k < 8; k++) {
          const x = x0 + sx * k, y = y0 + sy * k; if (x < 0 || x > 7 || y < 0 || y > 7) break;
          const q = c2.get(xySq(x, y)); if (!q) continue;
          if (q.color !== me) break;
          if (!first) { if (q.type === "k" || q.type === "p") break; first = q; continue; }
          if (q.type === "k" || VAL[q.type] > VAL[first.type]) return out({ slot: "t_pin." + first.type });
          break;
        }
      }
    }
    // 5) un pion avance et attaque une pièce
    if (r.piece === "p" && !r.captured) {
      const t = piecesOf(c2, me).filter((q) => "nbrq".includes(q.type) && attacks(c2, r.to, q.sq)).sort((x, y) => VAL[y.type] - VAL[x.type])[0];
      if (t) return out({ slot: "t_pawn." + t.type });
    }
    // 6) sinon : « il répond fou b5, et tu perds ton cavalier »
    return [{ slot: "t_reply" }, { mv: b.key }, cs];
  }

  /** pourquoi le coup conseillé est bon (d'après le coup et sa suite) */
  function reason(fen, line, me, nMoves) {
    if (line.mate != null && line.mate > 0) return "rs_mate";
    const a = mvKey(fen, line.uci || line.pv[0]); if (!a) return "rs_gen";
    const m = a.m, mat = material(fen, line.pv || [line.uci], me), big = top(mat.won);
    if (m.promotion) return "rs_promo";
    if (mat.net <= -2.5 && big) return "rs_win." + big;
    if (m.flags.includes("k") || m.flags.includes("q")) return "rs_castle";
    if (a.c.in_check()) return "rs_check";
    if (m.captured) return mat.net <= -0.8 ? "rs_capture" : "rs_trade";
    if ((m.piece === "n" || m.piece === "b") && m.from[1] === (me === "w" ? "1" : "8") && nMoves < 30) return "rs_dev";
    if (m.piece === "p") return ["d4", "e4", "d5", "e5", "c4", "c5"].includes(m.to) ? "rs_center" : "rs_space";
    const ek = kingSq(a.c, me === "w" ? "b" : "w");
    if (ek) { const [x, y] = sqXY(ek), [u, w] = sqXY(m.to); if (Math.max(Math.abs(x - u), Math.abs(y - w)) <= 2) return "rs_attack"; }
    return ["rs_active", "rs_safe", "rs_gen"][Math.floor(Math.random() * 3)];
  }

  /** coups « naturels » qu'un joueur pourrait proposer (développement, prises, échecs, centre) : les candidats à la gaffe */
  function natural(fen, avoid) {
    const c = new Chess(fen), me = c.turn(), back = me === "w" ? "1" : "8";
    return c.moves({ verbose: true }).filter((m) => !avoid.has(m.from + m.to + (m.promotion || "")) && (!m.promotion || m.promotion === "q")).map((m) => {
      let s = Math.random() * 2;
      if (m.captured) s += 3;
      if (m.san.includes("+")) s += 2;
      if ((m.piece === "n" || m.piece === "b") && m.from[1] === back) s += 2.5;
      if (["d4", "e4", "d5", "e5", "c4", "c5", "f4", "f5", "c3", "f3", "c6", "f6"].includes(m.to)) s += 1;
      if (m.piece === "k" && !m.flags.includes("k") && !m.flags.includes("q")) s -= 4;
      if (m.piece === "q" && c.history().length < 16) s -= 1;
      if ("ah".includes(m.to[0]) && m.piece === "n") s -= 1;
      return { uci: m.from + m.to + (m.promotion || ""), s };
    }).sort((a, b) => b.s - a.s);
  }

  // ---------------------------------------------------------------- voix : morceaux décodés une fois, enchaînés sur une même horloge
  const loading = {}, decoded = {};
  const load = (name) => loading[name] || (loading[name] = new Promise((res, rej) => {
    if (window.ENOS_VB && window.ENOS_VB[name]) return res();
    const s = document.createElement("script"); s.src = (E.assetBase || "") + "audio/voice/duo/" + name + ".js";
    s.onload = () => res(); s.onerror = () => { delete loading[name]; rej(new Error("voix " + name)); }; document.head.appendChild(s);
  }));
  let ctx = null;
  const ac = () => ctx || (ctx = E.chessSound && E.chessSound.ac ? E.chessSound.ac() : new (window.AudioContext || window.webkitAudioContext)());
  async function buffer(name) {
    if (decoded[name]) return decoded[name];
    await load(name);
    const raw = atob(window.ENOS_VB[name]), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    return (decoded[name] = await ac().decodeAudioData(u8.buffer));
  }
  const voiceOn = () => E.settings.get("chess.botvoice", true);
  let live = [];
  function hush() { live.forEach((s) => { try { s.stop(); } catch (e) { /* déjà fini */ } }); live = []; }
  /** dit les morceaux d'une réplique, enchaînés : petit souffle dans la phrase, plus long après une virgule, encore plus après un point. Résout à la fin. */
  async function play(parts) {
    const names = parts.map((p) => (VOX()[p.v] || {})[p.t] || null);
    if (!voiceOn() || !names.some(Boolean)) return false;
    let bufs;
    try { bufs = await Promise.all(names.map((n) => (n ? buffer(n).catch(() => null) : null))); } catch (e) { return false; }
    if (!bufs.some(Boolean)) return false;
    const C = ac(); if (C.state === "suspended") { try { await Promise.race([C.resume(), sleep(400)]); } catch (e) { /* le son reste coupé */ } }
    if (C.state !== "running") return false;                                                   // pas de son possible (pas encore de geste de l'utilisateur) : le texte reste affiché le temps de le lire
    let t = C.currentTime + 0.05;
    bufs.forEach((b, i) => {
      if (!b) return;
      const s = C.createBufferSource(); s.buffer = b; s.connect(C.destination); s.start(t); live.push(s); s.onended = () => { live = live.filter((x) => x !== s); };
      const txt = parts[i].t.trim();
      t += b.duration + (/[.!?…]$/.test(txt) ? 0.26 : /[,:;]$/.test(txt) ? 0.15 : 0.06);
    });
    await sleep(Math.max(0, (t - C.currentTime) * 1000));
    return true;
  }
  /** texte affiché : morceaux joints (espace après une ponctuation ou devant un coup, virgule sinon), indications de jeu retirées, majuscule au début */
  function text(parts) {
    let s = "";
    parts.forEach((p, i) => {
      const t = p.t.replace(/\[[^\]]*\]\s*/g, "").trim(); if (!t) return;
      if (!i || !s) s = t;
      else if (/[.!?]$/.test(s)) s += " " + t[0].toUpperCase() + t.slice(1);          // nouvelle phrase : majuscule (« … je vois un truc. Fou a3, … »)
      else s += (/[…:,;]$/.test(s) || p.mv ? " " : ", ") + t;
    });
    return s ? s[0].toUpperCase() + s.slice(1) : s;
  }

  // ---------------------------------------------------------------- état par partie (instance de la chat box)
  const state = (I) => I.duo || (I.duo = { prop: Math.random() < 0.5 ? "leo" : "nasko", left: rnd(2, 4), q: Promise.resolve(), talked: -9, ply: 0, moves: 0 });
  /** joue une liste de répliques [{v, parts}] dans la bulle, une par une, avec la voix ; tout passe par la file de l'instance (rien ne se chevauche) */
  function say(I, turns, kind) {
    const st = state(I);
    st.q = st.q.then(async () => {
      for (let k = 0; k < turns.length; k++) {
        if (!I.alive) return;
        const tu = turns[k], tx = text(tu.parts);
        if (!tx) continue;
        if (E.botChat.duoTyping) E.botChat.duoTyping(I, tu.v, D.NAME[tu.v]);
        await sleep(k ? 260 : 380);
        if (!I.alive) return;
        E.botChat.duoLine(I, tu.v, D.NAME[tu.v], tx, kind);
        const voiced = await play(tu.parts);
        if (!I.alive) return;
        await sleep(voiced ? (k + 1 < turns.length && turns[k + 1].v !== tu.v ? 320 : 180) : Math.max(1300, tx.length * 52));
      }
    }).catch(() => {});
    return st.q;
  }
  const scene = (kind, sanK) => {
    const S = D.SCENES[kind]; if (!S || !S.length) return null;
    const usable = (i) => !S[i].some((row) => row.includes("{mv}")) || !!sanK;
    const i = draw("scene." + kind, S.length, usable); if (i < 0) return null;
    return S[i].map((row) => ({ v: row[0], parts: row.slice(1).map((t) => (t === "{mv}" ? mvPart(row[0], sanK) : { t, v: row[0] })) }));
  };

  // ---------------------------------------------------------------- réactions (accueil, gaffes adverses, mat…) : bot_chat.js passe ici pour ce personnage
  const PROB = { greet: 1, h_blunder: 0.9, h_brilliant: 1, h_mistake: 0.45, h_good: 0.2, check_received: 0.35, bot_brilliant: 0.7, bot_blunder: 0.8, mate_coming: 1, mate_danger: 1,
    mate_win: 1, mate_lose: 1, draw: 1, resign_win: 1, frustration: 0.6, winning: 0.5, chat: 0.08 };
  const ALIAS = { chat: "banter", reply: "banter" };
  function event(I, kind, d, force) {
    if (!I || !I.alive) return false;
    const st = state(I), k = ALIAS[kind] || kind;
    if (!D.SCENES[k]) return false;
    if (!force && Math.random() > (PROB[kind] == null ? 0.15 : PROB[kind])) return false;
    if (!force && (kind === "bot_brilliant" || kind === "bot_blunder") && st.talked === st.ply) return false;   // ils viennent d'en parler pendant leur réflexion
    const sk = d && d.san ? sanKey(d.san) : null;
    const sc = scene(k, sk && X.leo.mv[sk] ? sk : null);
    if (!sc) return false;
    st.react = st.ply;
    say(I, sc, kind);
    return true;
  }
  /** ce qu'écrit le joueur dans la chat box : ils bavardent entre eux */
  const reply = (I) => event(I, "reply", {}, true);

  // ---------------------------------------------------------------- LE COUP : analyse, discussion vraie pour la position, puis le coup joué
  /**
   * o : {fen, I (instance qui parle), nodraw(fen, uci) -> uci, tcf (part de temps, ≤ 1), clock (ms restants ou null), alive() -> bool}
   * -> {uci, brilliant}
   */
  async function move(o) {
    const L = E.chessLocal, K = E.brain, fen = o.fen, ch = new Chess(fen), me = ch.turn(), tcf = Math.max(0.25, Math.min(1, o.tcf || 1));
    const I = o.I, st = I ? state(I) : null;
    if (st) { st.ply++; st.moves = ch.history().length; }
    // 1) le coup : brillant s'il existe (comme ETO), sinon la meilleure ligne (à 3320, parfois la 2ᵉ si elle se tient à 20 cp)
    // une recherche à la fois : le moteur local n'en mène qu'une
    const eto = K && K.etoMove ? await K.etoMove(fen, { topMs: Math.max(220, 1000 * tcf), sacMs: Math.max(320, 1500 * tcf) }).catch(() => null) : null;
    if (o.alive && !o.alive()) return { uci: eto && eto.uci };
    const an = await L.analyse(fen, { multipv: 4, movetime: Math.max(220, 850 * tcf) });
    const lines = (an && an.lines) || [];
    if (!lines.length && !(eto && eto.uci)) throw new Error("Le moteur n'a pas répondu.");
    let play1 = eto && eto.brilliant ? eto.uci : lines[0] ? lines[0].uci : eto.uci, brilliant = eto && eto.brilliant && eto.uci === play1 ? eto.brilliant : null;
    if (!brilliant && lines[1] && Math.random() < 0.12 && score(lines[0]) - score(lines[1]) <= 20) play1 = lines[1].uci;
    const u = o.nodraw ? await o.nodraw(fen, play1) : play1;
    if (u !== play1) { play1 = u; brilliant = null; }
    const res = { uci: play1, brilliant: brilliant || undefined };
    if (!I || !I.alive || (o.alive && !o.alive())) return res;
    // 2) parle-t-on ? environ une fois sur deux, moins juste après une réaction ; jamais avec moins de 2 minutes à la pendule
    if (o.clock != null && o.clock < 120000) return res;
    let p = st.talked === st.ply - 1 ? 0.35 : 0.55; if (st.react === st.ply - 1 || st.react === st.ply) p -= 0.15; if (o.clock != null && o.clock < 300000) p -= 0.2;
    if (brilliant) p = 0.95;
    if (CFG.p != null) p = CFG.p;
    if (Math.random() > p) { await st.q; return res; }
    const playLine = lines.find((l) => l.uci === play1) || { uci: play1, pv: null, cp: 0 };
    if (!playLine.pv) { const r = await L.analyse(fen, { multipv: 1, movetime: 400, searchmoves: [play1] }).catch(() => null); Object.assign(playLine, (r && r.lines && r.lines[0]) || { pv: [play1] }); }
    const turns = await compose(fen, me, lines, playLine, brilliant, st, tcf);
    if (!turns || (o.alive && !o.alive())) { await st.q; return res; }
    st.talked = st.ply;
    if (--st.left <= 0) { st.prop = other(st.prop); st.left = rnd(2, 4); }               // les rôles s'inversent toutes les 2, 3 ou 4 discussions
    await say(I, turns, "think");
    return res;
  }

  async function compose(fen, me, lines, playLine, brilliant, st, tcf) {
    const P = st.prop, R = other(P), best = lines[0] ? score(lines[0]) : 0, playKey = mvKey(fen, playLine.uci).key, n = st.moves;
    const counter = (v, head) => [piece(v, head), mvPart(v, playKey), ...(() => { const rs = brilliant ? "rb_brill" : head === "r_yesbut" ? reasonB(fen, playLine, me, n) : reason(fen, playLine, me, n); const x = piece(v, rs) || piece(v, "rs_gen"); return x ? [x] : []; })()];
    const propose = (key) => ({ v: P, parts: [piece(P, "p_open"), mvPart(P, key), piece(P, "p_pitch")].filter(Boolean) });
    let roll = CFG.roll != null ? CFG.roll : Math.random();
    if (brilliant) roll = 0.6;                                                              // un brillant : toujours « oe c'est bien, mais tema ce coup »
    // A. LA GAFFE : un coup naturel qui perd au moins un pion et demi (ou se fait mater), avec une explication vraie
    if (roll < 0.5 && best > -350) {
      const avoid = new Set(lines.map((l) => l.uci)), cand = natural(fen, avoid).slice(0, 10);
      if (cand.length) {
        const r = await E.chessLocal.analyse(fen, { multipv: cand.length, movetime: Math.max(260, 750 * tcf), searchmoves: cand.map((c) => c.uci) }).catch(() => null);
        const bad = ((r && r.lines) || []).filter((l) => best - score(l) >= 150).map((l) => ({ l, why: explain(fen, l, me) })).filter((x) => x.why);
        if (bad.length) {
          const g = bad[Math.floor(Math.random() * Math.min(3, bad.length))], gk = mvKey(fen, g.l.uci).key;
          const why = g.why.map((w) => (w.mv ? mvPart(R, w.mv) : piece(R, w.slot))).filter(Boolean);
          return [propose(gk),
            { v: R, parts: [piece(R, "r_no"), piece(R, "r_if"), mvPart(R, gk), ...why].filter(Boolean) },
            { v: R, parts: counter(R, "r_counter").filter(Boolean) },
            { v: P, parts: [piece(P, "p_concede")].filter(Boolean) }];
        }
      }
      roll = 0.6;
    }
    // B. BON COUP, MAIS MIEUX : la 2ᵉ ou 3ᵉ ligne (perd 15 à 150 cp), l'autre trouve le meilleur (ou le brillant)
    if (roll < 0.85) {
      const alt = lines.filter((l) => l.uci !== playLine.uci && best - score(l) >= (brilliant ? -60 : 15) && best - score(l) <= 150 && score(l) > -9000);
      if (alt.length) {
        const a = alt[Math.floor(Math.random() * alt.length)], ak = mvKey(fen, a.uci).key;
        return [propose(ak), { v: R, parts: counter(R, "r_yesbut").filter(Boolean) }, { v: P, parts: [piece(P, brilliant ? "p_wow" : "p_nice")].filter(Boolean) }];
      }
    }
    // C. D'ACCORD ; D. ils bavardent pendant qu'ils réfléchissent
    if (roll < 0.93 || brilliant) return [propose(playKey), { v: R, parts: [piece(R, "r_agree")].filter(Boolean) }];
    return scene("banter", null);
  }
  /** raison du meilleur coup dans « oe c'est bien, mais tema » : mat, matériel gagné, échec, sinon « c'est encore plus fort » */
  function reasonB(fen, line, me, n) {
    const r = reason(fen, line, me, n);
    if (r === "rs_mate" || r.startsWith("rs_win") || r === "rs_promo") return r;
    if (r === "rs_check") return "rb_check";
    return Math.random() < 0.5 ? "rb_gen" : r;
  }

  E.duo = { move, event, reply, hush, sanKey, explain, reason, mvKey, text, cfg: CFG, _state: state, _bags: () => bags(), _draw: draw, _play: play };
})();
