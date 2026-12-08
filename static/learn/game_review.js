"use strict";
// BILAN DE LA PARTIE (fin d'une partie des Défis, ou depuis l'historique) — plein écran, en deux temps :
//   1. RÉSUMÉ : précision et CLASSEMENT ESTIMÉ des deux camps, tous les coups des deux camps par catégorie (Brillant … Gaffe), niveau par phase
//      (ouverture / milieu / finale), COUPS BRILLANTS POSSIBLES (positions où un sacrifice gagnant existait et n'a pas été joué), récapitulatif d'E.N.O.S.
//   2. COUP PAR COUP : le plateau, et pour chaque coup ce qui allait ou non — ce qu'un mauvais coup PERMET (la meilleure réponse et ce qu'elle gagne),
//      ce qu'un coup brillant APPORTE (la suite et le gain), le coup qu'il fallait. E.N.O.S. commente (roasts, compliments arrachés) avec sa voix.
// Les jugements viennent de la partie elle-même (déjà calculés coup par coup) ; seules les suites (ce que le coup permet) sont cherchées ici, à la demande.
(() => {
  const E = window.ENOS, esc = E.esc, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const G = (E.gameReview = {});
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const FR = { K: "R", Q: "D", R: "T", B: "F", N: "C" }, fr = (san) => String(san || "").replace(/^[KQRBN]/, (x) => FR[x]).replace(/=([QRBN])/, (x, y) => "=" + FR[y]);
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, UN = { p: "un pion", n: "un cavalier", b: "un fou", r: "une tour", q: "la dame" }, PL = { p: "pions", n: "cavaliers", b: "fous", r: "tours", q: "dames" };
  const ROWS = [["brilliant", "Brillant"], ["best", "Meilleur"], ["excellent", "Excellent"], ["good", "Bon"], ["book", "Théorie"], ["forced", "Forcé"], ["inaccuracy", "Imprécision"], ["mistake", "Erreur"], ["miss", "Manqué"], ["blunder", "Gaffe"]];
  const COL = { brilliant: "#1acfd6", best: "#7bd64d", excellent: "#9ecc38", good: "#739e66", book: "#a8896c", forced: "#9aa7bd", inaccuracy: "#f5c542", mistake: "#f5a524", miss: "#ff6b7d", blunder: "#ff3b52" };
  const SYM = { brilliant: "!!", inaccuracy: "?!", mistake: "?", miss: "?", blunder: "??" };
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-2000, Math.min(2000, cp)))) - 1);
  const moveAcc = (wb, wa) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, wb - wa)) - 3.1669));
  const fmtEv = (w) => (Math.abs(w) >= 9000 ? (w > 0 ? "+M" : "−M") : (w > 0 ? "+" : w < 0 ? "−" : "") + (Math.abs(w) / 100).toFixed(2).replace(".", ","));
  const play = (ch, uci) => ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const mat = (ch, col) => { let s = 0; ch.board().forEach((r) => r.forEach((p) => { if (p && p.color === col) s += VAL[p.type]; })); return s; };
  const count = (ch, col) => { const o = {}; ch.board().forEach((r) => r.forEach((p) => { if (p && p.color === col) o[p.type] = (o[p.type] || 0) + 1; })); return o; };
  /** ce que `col` perd NET entre deux positions : les pièces de même type échangées de part et d'autre ne comptent pas (dame contre dame = rien) */
  const lostList = (a, b, col) => { const o = col === "w" ? "b" : "w", A = count(a, col), Bc = count(b, col), Ao = count(a, o), Bo = count(b, o), out = []; for (const t of ["q", "r", "b", "n", "p"]) { const d = ((A[t] || 0) - (Bc[t] || 0)) - ((Ao[t] || 0) - (Bo[t] || 0)); if (d > 0) out.push(d > 1 ? d + " " + PL[t] : UN[t]); } return out; };

  /** modèle du bilan depuis une partie enregistrée (defi.hist) : rec.mv = [uci, san, jugement, perte, éval Blancs, meilleur coup] */
  G.fromRec = (rec, extra) => G.build({ moves: (rec.mv || []).map((m, i) => ({ uci: m[0], san: m[1], color: i % 2 ? "b" : "w", q: { key: m[2], loss: m[3] | 0 }, ew: m[4], bestSan: m[5] || "" })),
    me: rec.me || "", result: rec.result || "", names: { w: rec.pw || "Blancs", b: rec.pb || "Noirs" }, pgn: rec.pgn || "", ...(extra || {}) });

  /** o : { moves:[{uci, san, color, q:{key, loss, opening}, ew (éval Blancs après le coup), bestSan, best_uci}], me, result, names:{w,b}, pgn } -> modèle complet */
  G.build = (o) => {
    const K = E.brain, ch = new Chess(), fens = [START], M = [];
    let prev = 20;
    for (const [i, m] of (o.moves || []).entries()) {
      const before = ch.fen(), x = play(ch, m.uci); if (!x) break;
      const ew = m.ew == null ? prev : m.ew, s = m.color === "w" ? 1 : -1, np = (() => { let t = 0; new Chess(before).board().forEach((r) => r.forEach((p) => { if (p && p.type !== "p" && p.type !== "k") t += VAL[p.type]; })); return t; })();
      let bestUci = m.best_uci || ""; if (!bestUci && m.bestSan && m.bestSan !== m.san) { try { const b = new Chess(before).move(m.bestSan, { sloppy: true }); if (b) bestUci = b.from + b.to + (b.promotion || ""); } catch (e) { bestUci = ""; } }
      M.push({ i, n: Math.floor(i / 2) + 1, color: m.color, uci: m.uci, san: x.san, key: (m.q && m.q.key) || "good", loss: (m.q && m.q.loss) | 0, opening: (m.q && m.q.opening) || "", evB: prev, evA: ew, myB: prev * s, myA: ew * s,
        best: m.bestSan && m.bestSan !== x.san ? m.bestSan : "", bestUci, phase: i < 20 ? "o" : np <= 14 ? "f" : "m", captured: x.captured || "", acc: moveAcc(winPct(prev * s), winPct(ew * s)), fen: before });
      fens.push(ch.fen()); prev = ew;
    }
    const side = (c) => {
      const L = M.filter((m) => m.color === c), counts = {}; ROWS.forEach(([k]) => (counts[k] = 0)); L.forEach((m) => { counts[m.key] = (counts[m.key] || 0) + 1; });
      const n = L.length, mean = n ? L.reduce((a, m) => a + m.acc, 0) / n : 0, harm = n ? n / L.reduce((a, m) => a + 1 / Math.max(m.acc, 1), 0) : 0, acpl = n ? L.reduce((a, m) => a + Math.min(m.loss, 1000), 0) / n : 0;
      const ph = {}; for (const p of ["o", "m", "f"]) { const l = L.filter((m) => m.phase === p); ph[p] = l.length ? l.reduce((a, m) => a + m.acc, 0) / l.length : null; }
      return { n, counts, acc: n ? Math.round((mean + harm) / 2 * 10) / 10 : null, elo: n ? Math.max(100, Math.min(3200, Math.round(3100 * Math.exp(-0.01 * acpl) / 10) * 10)) : null, phases: ph };
    };
    const R = { moves: M, fens, me: o.me === "w" || o.me === "b" ? o.me : "", result: o.result || "", names: o.names || { w: "Blancs", b: "Noirs" }, pgn: o.pgn || "", w: side("w"), b: side("b"), missed: [], end: ch };
    const res = String(R.result), win = /Blancs gagnent|^1-0/.test(res) ? "w" : /Noirs gagnent|^0-1/.test(res) ? "b" : "";
    R.outcome = !R.me ? "" : !win ? "draw" : win === R.me ? "win" : "loss";
    R.stalemated = !!R.me && ch.in_stalemate() && ch.turn() !== R.me && M.length > 0 && M[M.length - 1].myB >= 300;      // le joueur a fait pat alors qu'il gagnait
    // brillants possibles, lecture immédiate : le meilleur coup était un sacrifice et le joueur ne l'a pas joué
    if (K && K.isSacrifice) for (const m of M) {
      if ((R.me && m.color !== R.me) || !m.bestUci || m.key === "brilliant" || m.key === "book" || m.myB <= -150 || m.myB >= 2000) continue;
      try { if (K.isSacrifice(m.fen, m.bestUci)) R.missed.push({ i: m.i, n: m.n, color: m.color, san: m.best, uci: m.bestUci, played: m.san }); } catch (e) { /* position spéciale */ }
    }
    return R;
  };
  /** niveau d'une phase -> clé de badge */
  const grade = (a) => (a == null ? "" : a >= 92 ? "best" : a >= 84 ? "excellent" : a >= 74 ? "good" : a >= 62 ? "inaccuracy" : a >= 48 ? "mistake" : "blunder");

  // ------------------------------------------------------------------ ce qu'un coup permet / apporte (suite du moteur, à la demande, gardée)
  /** suite après le coup i : {reply (san), line:[san…], mate (coups, pour le camp au trait), lost:[…] (ce que perd celui qui a joué le coup), won:[…]} */
  async function follow(R, i) {
    const m = R.moves[i]; if (m._f !== undefined) return m._f;
    const fen = R.fens[i + 1]; let f = null;
    try {
      const c0 = new Chess(fen);
      if (!c0.game_over()) {
        const r = await E.chessLocal.analyse(fen, { multipv: 1, movetime: 380, guard: 3500 }), ln = r.lines && r.lines[0];
        if (ln && ln.pv && ln.pv.length) {
          const c = new Chess(fen), line = []; for (const u of ln.pv.slice(0, 6)) { const x = play(c, u); if (!x) break; line.push(x.san); }
          const opp = m.color === "w" ? "b" : "w", a = new Chess(R.fens[i]);
          f = { reply: line[0] || "", line, mate: ln.mate != null ? ln.mate : null, lost: lostList(a, c, m.color), won: lostList(a, c, opp), net: (mat(c, m.color) - mat(c, opp)) - (mat(a, m.color) - mat(a, opp)), mated: c.in_checkmate() };
        }
      }
    } catch (e) { f = null; }
    m._f = f; return f;
  }
  const who = (R, m) => (R.me ? (m.color === R.me ? "tu" : "il") : R.names[m.color]);
  /** phrase d'explication d'un coup (texte brut + HTML). f = suite (peut être null : explication de base) */
  G.explain = (R, i, f) => {
    const m = R.moves[i], mine = !R.me || m.color === R.me, me = R.me && mine, S = (t) => `<b>${esc(fr(t))}</b>`, name = R.me ? "" : R.names[m.color] + " : ";
    const sub = me ? "Tu" : R.me ? "Il" : "Ce coup", poss = me ? "ton" : "son", best = m.best ? ` Il fallait ${S(m.best)}.` : "";
    const swing = `${fmtEv(m.evB)} → ${fmtEv(m.evA)}`;
    let t = "";
    if (m.key === "book") t = `${name}${S(m.san)} : coup de théorie${m.opening ? " (" + esc(m.opening) + ")" : ""}.`;
    else if (m.key === "forced") t = `${name}${S(m.san)} : coup forcé, pas d'autre choix.`;
    else if (m.key === "brilliant") {
      t = `${name}${S(m.san)} <i class="k-brilliant">!!</i> : ${me ? "tu sacrifies" : "un sacrifice"}${m.captured ? "" : " du matériel"} et la position reste ${m.myA >= 150 ? "gagnante" : "bonne"}.`;
      if (f) t += f.mate != null && f.mate < 0 ? ` Ce que ça apporte : mat en ${Math.abs(f.mate)}.` : f.line.length > 1 ? ` Ce que ça apporte : après ${S(f.reply)}, la suite ${esc(f.line.slice(1, 5).map(fr).join(" "))} ${f.net > 0 ? "regagne plus que la mise" : "garde l'initiative"}.` : "";
    } else if (m.key === "best") t = `${name}${S(m.san)} : le meilleur coup.${m.captured ? ` ${sub === "Ce coup" ? "Il" : sub} ${sub === "Tu" ? "prends" : "prend"} ${UN[m.captured] || "une pièce"}.` : ""}${i > 0 && ["blunder", "mistake", "miss"].includes(R.moves[i - 1].key) ? ` ${sub === "Tu" ? "Tu punis" : "La punition de"} l'erreur précédente.` : ""}`;
    else if (m.key === "excellent") t = `${name}${S(m.san)} : excellent, presque aussi fort que le meilleur coup.`;
    else if (m.key === "good") t = `${name}${S(m.san)} : un bon coup.${m.best ? ` Le plus précis était ${S(m.best)}.` : ""}`;
    else {
      const lab = m.key === "inaccuracy" ? "imprécision" : m.key === "mistake" ? "erreur" : m.key === "miss" ? "occasion manquée" : "gaffe";
      t = `${name}${S(m.san)} <i class="k-${m.key}">${SYM[m.key] || "?"}</i> : ${lab} (${swing}).`;
      if (m.key === "miss") t += m.evB * (m.color === "w" ? 1 : -1) >= 9000 ? ` ${sub} ${sub === "Tu" ? "avais" : "avait"} un mat forcé.` : ` La position était gagnante et ce coup ne l'exploite pas.`;
      if (f && f.reply) {
        const gains = f.mate != null && f.mate > 0 ? `mat en ${f.mate}` : f.lost.length && f.net <= -2 ? `${me ? "tu perds" : R.me ? "il perd" : "on perd"} ${f.lost.join(" et ")}` : m.myA <= -150 ? `${poss} position devient mauvaise` : `${poss} avantage ${m.myA >= 100 ? "diminue" : "disparaît"}`;
        t += ` Ce que ça permet : ${S(f.reply)}${f.line.length > 2 ? " (" + esc(f.line.slice(1, 4).map(fr).join(" ")) + ")" : ""} — ${gains}.`;
        const nx = R.moves[i + 1]; if (nx && nx.san !== f.reply && ["blunder", "mistake", "miss", "inaccuracy"].includes(nx.key)) t += me ? " Il ne l'a pas vu." : R.me ? " Tu ne l'as pas vu." : "";
      }
      t += best;
    }
    return t;
  };

  // ------------------------------------------------------------------ récapitulatif parlé d'E.N.O.S.
  G.recapLines = (R) => {
    const V = E.enosVoice; if (!V || !R.me) return [];
    const me = R[R.me], bl = me.counts.blunder || 0, br = me.counts.brilliant || 0, a = me.acc || 0;
    const out = [V.pick("recap_open"), R.stalemated ? V.pick("roast_stalemate") : V.pick(R.outcome === "win" ? "recap_win" : R.outcome === "loss" ? "recap_loss" : "recap_draw"),
      V.pick(a >= 90 ? "acc_high" : a >= 75 ? "acc_mid" : a >= 60 ? "acc_low" : "acc_bad"), V.pick(bl === 0 ? "blunders_0" : bl === 1 ? "blunders_1" : bl === 2 ? "blunders_2" : bl === 3 ? "blunders_3" : "blunders_many")];
    if (br) out.push(V.pick(br > 1 ? "brill_many" : "brill_1"));
    if (R.missed.some((x) => x.color === R.me)) out.push(V.pick("missed_brill"));
    out.push(V.pick("recap_end")); return out.filter(Boolean);
  };
  const NEUTRAL = (R) => { if (!R.me) return ["Bilan de la partie."]; const me = R[R.me]; return [`Précision ${String(me.acc).replace(".", ",")} %, niveau de jeu estimé à ${me.elo} Elo.`, `${me.counts.blunder || 0} gaffe${(me.counts.blunder || 0) > 1 ? "s" : ""}, ${me.counts.mistake || 0} erreur${(me.counts.mistake || 0) > 1 ? "s" : ""}, ${me.counts.brilliant || 0} brillant${(me.counts.brilliant || 0) > 1 ? "s" : ""}.`]; };

  // ------------------------------------------------------------------ interface
  let ov = null, S = null;
  G.isOpen = () => !!ov;
  G.close = () => { if (!ov) return; const o = ov; ov = null; if (S) S.alive = false; if (E.enosVoice) E.enosVoice.stop(); o.classList.remove("on"); document.documentElement.classList.remove("inreview"); setTimeout(() => o.remove(), 240); };
  /** ouvre le bilan. R = modèle (G.build / G.fromRec). o : { flip, onReplay, onEdit, onClose } */
  G.open = (R, o) => {
    G.close(); o = o || {}; const B = E.board, A = E.animIcons, V = E.enosVoice;
    S = { R, o, k: 0, alive: true, best: false, view: "sum", said: {}, flip: o.flip != null ? !!o.flip : R.me === "b" };
    const who = V && V.host ? V.host() : "enos";                                                   // compagnon des parties (réglage « chess.host ») : E.N.O.S. ou ETO
    ov = document.createElement("div"); ov.className = "gr-ov" + (who === "eto" ? " eto" : ""); ov.id = "gr-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Bilan de la partie");
    document.body.appendChild(ov); document.documentElement.classList.add("inreview"); requestAnimationFrame(() => ov && ov.classList.add("on"));
    const $ = (s) => ov.querySelector(s), state = S;
    const av = (cls) => (absent() ? `<span class="gr-av gone ${cls || ""}"></span>` : A ? A.canvas(who, "gr-av " + (cls || "")) : `<img class="gr-av ${cls || ""}" src="img/bots/${who}.png" alt="">`);
    const badge = (k) => (k && B && B.badgeImg ? B.badgeImg(k, "gr-bd") : "");
    const mood = (m, ms) => { const c = ov && ov.querySelector(".gr-av"); if (c && A && A.mood) A.mood(c, m, ms || 1800); };
    const absent = () => who === "enos" && !!(E.enosMem && E.enosMem.gone());                       // E.N.O.S. s'est retiré : le bilan reste, lui n'y est pas (ni portrait, ni voix, ni mot)
    const roastOn = () => !!V && V.roast() && !!R.me;

    // ---------------------------------------------------------------- 1. résumé
    function summary() {
      state.view = "sum"; if (V) V.stop();
      const w = R.w, b = R.b, box = (v, cls) => `<b class="gr-box ${cls}">${v == null ? "—" : String(v).replace(".", ",")}</b>`;
      const rows = ROWS.filter(([k]) => k !== "forced" || w.counts.forced || b.counts.forced).map(([k, n]) => `<div class="gr-row" data-k="${k}" style="--c:${COL[k]}"><span>${n}</span><b>${w.counts[k] || 0}</b>${badge(k)}<b>${b.counts[k] || 0}</b></div>`).join("");
      const ph = [["o", "Ouverture"], ["m", "Milieu de partie"], ["f", "Finale"]].map(([p, n]) => `<div class="gr-row ph"><span>${n}</span><b>${badge(grade(w.phases[p])) || "—"}</b><i></i><b>${badge(grade(b.phases[p])) || "—"}</b></div>`).join("");
      ov.innerHTML = `<div class="gr-top"><button class="gr-x" id="gr-x" aria-label="Fermer">✕</button><b>BILAN DE LA PARTIE</b><span>${esc(R.result || "")}</span></div>
        <div class="gr-scroll"><div class="gr-coach">${av()}<div class="gr-bub" id="gr-bub"></div></div>
          <div class="gr-card"><div class="gr-row head"><span></span><b class="${R.me === "w" ? "me" : ""}">${esc(R.names.w)}</b><i></i><b class="${R.me === "b" ? "me" : ""}">${esc(R.names.b)}</b></div>
            <div class="gr-row big"><span>Précision</span>${box(w.acc, "w")}<i></i>${box(b.acc, "b")}</div>
            <div class="gr-row big"><span>Classement estimé</span>${box(w.elo, "w")}<i></i>${box(b.elo, "b")}</div></div>
          <div class="gr-card">${rows}</div>
          <div class="gr-card">${ph}</div>
          <div class="gr-card" id="gr-missed"></div>
          <div class="gr-acts"><button class="btn" id="gr-replay">REJOUER</button>${o.onEdit ? '<button class="btn" id="gr-edit">🎬 CHESS EDIT</button>' : ""}<button class="btn" id="gr-pgn">COPIER LE PGN</button></div></div>
        <div class="gr-foot"><button class="btn pri" id="gr-start">DÉMARRER LE BILAN</button></div>`;
      if (A && A.start) A.start();
      $("#gr-x").onclick = () => { G.close(); if (o.onClose) o.onClose(); };
      $("#gr-start").onclick = () => walk(Math.max(1, state.k || 1));
      $("#gr-replay").onclick = () => { G.close(); if (o.onReplay) o.onReplay(); }; $("#gr-replay").hidden = !o.onReplay;
      if ($("#gr-edit")) $("#gr-edit").onclick = () => { G.close(); o.onEdit(); };
      $("#gr-pgn").onclick = async () => { try { await navigator.clipboard.writeText(R.pgn); E.ui && E.ui.toast("PGN copié.", "ok"); } catch (e) { E.ui && E.ui.toast("Copie impossible.", "warn"); } }; $("#gr-pgn").hidden = !R.pgn;
      ov.querySelectorAll(".gr-row[data-k]").forEach((r) => (r.onclick = () => { const k = r.dataset.k, i = R.moves.findIndex((m) => m.key === k && (!R.me || m.color === R.me)), j = i >= 0 ? i : R.moves.findIndex((m) => m.key === k); if (j >= 0) walk(j + 1); }));
      paintMissed(); recap();
    }
    function paintMissed() {
      const el = $("#gr-missed"); if (!el) return; const L = R.missed.slice().sort((a, b) => a.i - b.i);
      el.innerHTML = `<h4>${badge("brilliant")}Coups brillants possibles<small id="gr-hunt">${state.hunting ? "recherche…" : ""}</small></h4>` + (L.length
        ? L.map((x) => `<button class="gr-miss" data-i="${x.i}"><span>Coup ${x.n}${R.me ? "" : " · " + esc(R.names[x.color])}</span><b>${esc(fr(x.san))} !!</b><small>joué : ${esc(fr(x.played))}</small></button>`).join("")
        : `<p class="gr-none">${state.hunting ? (who === "eto" ? "ETO" : "E.N.O.S.") + " cherche les sacrifices que la position offrait…" : "Aucun sacrifice gagnant n'a été manqué dans cette partie."}</p>`);
      el.querySelectorAll(".gr-miss").forEach((b) => (b.onclick = () => { state.best = true; walk(+b.dataset.i + 1, true); }));
    }
    /** deuxième lecture, en arrière-plan : positions du joueur où un sacrifice presque aussi bon que le meilleur coup existait */
    async function hunt() {
      const K = E.brain; if (!K || !K.hunt || !K.sacrificeMoves) return; state.hunting = true; paintMissed();
      const cand = R.moves.filter((m) => (!R.me || m.color === R.me) && m.key !== "brilliant" && m.key !== "book" && m.myB > -150 && m.myB < 600 && !R.missed.some((x) => x.i === m.i)).filter((m) => { try { return K.sacrificeMoves(m.fen).length > 0; } catch (e) { return false; } }).slice(0, 12);
      for (const m of cand) {
        if (!state.alive) return;
        try { const h = await K.hunt(m.fen, { topMs: 260, sacMs: 480, maxSac: 5, tolerance: 40 }), s = (h.sacrifices || []).find((x) => x.brilliant && x.forced && x.uci !== m.uci);
          if (s && state.alive) { R.missed.push({ i: m.i, n: m.n, color: m.color, san: s.san, uci: s.uci, played: m.san, line: s.line }); if (state.view === "sum") paintMissed(); } } catch (e) { /* position suivante */ }
      }
      state.hunting = false; if (state.alive && state.view === "sum") paintMissed();
    }
    /** E.N.O.S. dit son récapitulatif, phrase après phrase (texte dans la bulle, voix si elle est activée) */
    async function recap() {
      if (state.recapDone) { $("#gr-bub").innerHTML = state.recapDone; return; }
      const lines = absent() ? [] : roastOn() ? G.recapLines(R) : NEUTRAL(R), bub = $("#gr-bub"); let html = ""; if (absent()) { bub.classList.add("gone"); bub.innerHTML = ""; }
      for (const l of lines) {
        if (!state.alive || state.view !== "sum" || !ov) return;
        html += `<p>${esc(l)}</p>`; bub.innerHTML = html; bub.scrollTop = bub.scrollHeight; mood("talk", 1600);
        const ok = roastOn() && V ? await V.say(l) : false; if (!state.alive || state.view !== "sum") return;
        await sleep(ok ? 260 : Math.min(2400, 700 + l.length * 30));
      }
      state.recapDone = html;
    }

    // ---------------------------------------------------------------- 2. coup par coup
    function walk(k, keepBest) {
      state.view = "walk"; if (V) V.stop(); if (!keepBest) state.best = false;
      ov.innerHTML = `<div class="gr-top"><button class="gr-x" id="gr-back" aria-label="Retour au résumé">‹</button><b>BILAN · COUP PAR COUP</b><span id="gr-step"></span></div>
        <div class="gr-coach walk">${av()}<div class="gr-bub" id="gr-bub"></div></div>
        <div class="gr-evbar"><i id="gr-ev"></i></div><div id="gr-board"></div>
        <div class="gr-moves" id="gr-moves">${R.moves.map((m, i) => `${m.color === "w" ? `<em>${m.n}.</em>` : ""}<button data-i="${i}" style="--c:${COL[m.key] || "#999"}">${esc(fr(m.san))}${SYM[m.key] ? `<i>${SYM[m.key]}</i>` : ""}</button>`).join("")}</div>
        <div class="gr-foot nav"><button class="btn" id="gr-prev" aria-label="Coup précédent">◂</button><button class="btn" id="gr-best">MEILLEUR</button><button class="btn" id="gr-sum">RÉSUMÉ</button><button class="btn pri" id="gr-next">SUIVANT ▸</button></div>`;
      if (A && A.start) A.start();
      $("#gr-back").onclick = summary; $("#gr-sum").onclick = summary;
      $("#gr-prev").onclick = () => go(state.k - 1); $("#gr-next").onclick = () => go(state.k + 1, true);
      $("#gr-best").onclick = () => { state.best = !state.best; draw(); };
      $("#gr-moves").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) go(+b.dataset.i + 1); };
      go(k, false, true);
    }
    function go(k, anim, first) {
      const n = R.moves.length; if (k > n) { end(); return; }
      state.k = Math.max(1, Math.min(n, k)); if (!first) state.best = false; draw(anim); comment();
    }
    function draw(anim) {
      const m = R.moves[state.k - 1], bd = $("#gr-board"); if (!m || !bd) return;
      const fen = state.best && m.bestUci ? R.fens[state.k - 1] : R.fens[state.k], pos = B.parse(fen);
      const arrows = state.best && m.bestUci ? [{ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), color: B.ARROW.threat }, { from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4), color: B.ARROW.best }] : [];
      const c = new Chess(fen);
      B.render(bd, pos.m, { flip: state.flip, last: state.best ? null : [m.uci.slice(0, 2), m.uci.slice(2, 4)], arrows, anim: anim && !state.best ? m.uci : "", check: c.in_check() ? B.kingSquare(pos.m, pos.turn) : "", badge: state.best ? null : { sq: m.uci.slice(2, 4), key: m.key, id: "gr" + m.i } });
      $("#gr-step").textContent = `${state.k} / ${R.moves.length}`; $("#gr-ev").style.width = winPct(m.evA) + "%";
      const best = $("#gr-best"); best.disabled = !m.bestUci; best.classList.toggle("on", state.best && !!m.bestUci);
      ov.querySelectorAll("#gr-moves button").forEach((b) => b.classList.toggle("cur", +b.dataset.i === m.i)); const cur = ov.querySelector("#gr-moves .cur"); if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: "center", block: "nearest" });
      $("#gr-next").textContent = state.k >= R.moves.length ? "TERMINER" : "SUIVANT ▸";
    }
    /** la bulle du coach : le jugement, puis l'explication (complétée par la suite du moteur dès qu'elle est prête) ; roast ou compliment d'E.N.O.S. sur les coups du joueur */
    async function comment() {
      const k = state.k, m = R.moves[k - 1], bub = $("#gr-bub"); if (!m || !bub) return;
      const mine = !!R.me && m.color === R.me, head = `<div class="gr-q" style="--c:${COL[m.key] || "#999"}">${badge(m.key)}<b>${esc((ROWS.find((r) => r[0] === m.key) || ["", m.key])[1])}</b><span>${fmtEv(m.evA)}</span></div>`;
      const miss = R.missed.find((x) => x.i === m.i), extra = miss ? `<p class="gr-brill">${badge("brilliant")} Brillant possible : <b>${esc(fr(miss.san))} !!</b>${miss.line ? " — " + esc(miss.line.slice(0, 4).map(fr).join(" ")) : ""}</p>` : "";
      let line = "";
      if (roastOn() && !state.said[m.i]) {
        const cat = mine ? (m.key === "brilliant" ? "praise_brilliant" : m.key === "blunder" ? V.roastCat(m.myB >= 9000 ? "mate_missed" : m.myA <= -9000 ? "mate_allowed" : "blunder") : m.key === "miss" ? V.roastCat(m.myB >= 9000 ? "mate_missed" : "miss") : m.key === "mistake" ? "roast_mistake"
          : m.key === "best" && k > 1 && ["blunder", "mistake"].includes(R.moves[k - 2].key) ? "praise_good" : "") : (m.key === "blunder" ? "opp_blunder" : "");
        if (cat) { line = V.pick(cat); state.said[m.i] = line; }
      } else line = state.said[m.i] || "";
      const paint = (f) => { if (!ov || state.k !== k || state.view !== "walk") return; bub.innerHTML = head + (line ? `<p class="gr-say">« ${esc(line)} »</p>` : "") + `<p>${G.explain(R, k - 1, f)}</p>` + extra; };
      paint(m._f); mood(line ? "talk" : "think", 1400);
      const speak = line && roastOn() ? V.say(line) : Promise.resolve(false);
      const need = ["inaccuracy", "mistake", "miss", "blunder", "brilliant"].includes(m.key) && m._f === undefined;
      const f = need ? await follow(R, k - 1) : m._f; if (!state.alive || state.k !== k || state.view !== "walk") return;
      if (need) paint(f);
      if (V && V.mode() === "live" && roastOn() && (mine || m.key === "blunder") && ["mistake", "miss", "blunder", "brilliant"].includes(m.key)) {          // en direct : l'explication du coup est dite elle aussi (générée une fois, gardée)
        await speak; if (!state.alive || state.k !== k || state.view !== "walk") return;
        const tmp = document.createElement("div"); tmp.innerHTML = G.explain(R, k - 1, f); V.say(tmp.textContent.replace(/\s+/g, " ").trim(), { live: true });
      }
    }
    function end() { const line = absent() ? "" : roastOn() ? V.pick("review_end") : "Fin du bilan."; if (line) state.recapDone = (state.recapDone || "") + `<p>${esc(line)}</p>`; summary(); if (line && roastOn()) V.say(line); }

    summary(); hunt();
    return ov;
  };
})();
