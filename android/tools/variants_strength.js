#!/usr/bin/env node
"use strict";
// MESURE DE FORCE des bots des variantes (js/variants.js) : matchs entre niveaux, couleurs alternées, ouvertures variées.
// Trop long pour la suite android/tests/node (plusieurs minutes) : à lancer à la main après toute retouche de l'IA des variantes.
//
//   node android/tools/variants_strength.js                       # défaut : 3-4, 4-5, 5-6, 6-7 · elixir, dk · 8 parties par duel et par mode (~25 min)
//   node android/tools/variants_strength.js --pairs 5-6,6-7 --modes elixir,dk --games 12 --split 3 --jobs 4
//   node android/tools/variants_strength.js --pairs 3-4,6-7 --modes ptq,elixirp --maxply 220 --adjud 1        # plus rapide, avec arbitrage
//
// --scale   multiplie les budgets de temps des champions (V.TIME_SCALE). 0,35 ≈ la vitesse d'un téléphone (2 à 4 fois plus lent qu'un PC),
//           et les matchs vont 3 fois plus vite. 1 = budgets réels.
// --games   nombre de parties par duel ET par mode (pair : chaque ouverture est jouée deux fois, couleurs inversées).
// --maxply  (défaut 400 = la règle « partie trop longue » du jeu) au-delà, partie nulle ; avec --adjud 1, arbitrage à l'évaluation statique MOYENNE des 12 derniers demi-coups (lisse les poses du moment) :
//           |éval| ≥ 250 cp → victoire du camp devant, sinon nulle. Sans arbitrage (défaut), seuls les mats comptent : en Élixir,
//           l'arbitrage à l'évaluation est trompeur (les deux camps empilent des pièces posées, l'éval à un instant donné tient du hasard).
// --open    demi-coups aléatoires d'ouverture (tirés au sort, identiques pour les deux couleurs) : positions de départ variées.
// --split   découpe chaque (duel, mode) en N lots de parties (ouvertures différentes) pour occuper tous les cœurs.
// Chaque lot tourne dans un fil séparé (worker_threads, --jobs en parallèle) : la mesure de temps reste par coup.
// Laisser la machine tranquille pendant la mesure (les budgets sont en temps réel : un processeur chargé fausse les résultats).
// Sortie : un tableau des scores (victoires / nulles / défaites, points du niveau supérieur) et la profondeur moyenne atteinte.
const path = require("path");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const SRC = path.join(__dirname, "../assets/mobile/js/variants.js");

function prng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

if (!isMainThread) {
  const V = require(SRC);
  const { a, b, mode, games, scale, maxply, open, seed, part, adjud } = workerData;
  V.TIME_SCALE = scale;
  const st = { a, b, mode, w: 0, d: 0, l: 0, plies: 0, why: {}, depth: { [a]: [0, 0], [b]: [0, 0] }, maxMs: { [a]: 0, [b]: 0 } };
  for (let g = 0; g < games; g++) {
    const R = prng(seed + (part * 1000 + Math.floor(g / 2)) * 7919 + mode.length * 131 + a * 17 + b);
    // ouverture aléatoire (même suite pour les deux parties de la paire)
    const s = V.newGame(mode);
    for (let k = 0; k < open && !V.status(s).over; k++) {
      if (mode === "rnd") V.beginTurn(s, R);
      const ds = V.drops(s);
      if (ds.length && R() < 0.5) { const d = ds[Math.floor(R() * ds.length)]; V.drop(s, d.type, d.sq); }
      const mv = V.legal(s); if (!mv.length) break;
      V.play(s, mv[Math.floor(R() * mv.length)]);
    }
    const hiW = g % 2 === 0;                                                // niveau supérieur (b) avec les Blancs une partie sur deux
    const lvOf = (side) => ((side === "w") === hiW ? b : a);
    const rnd = prng(seed * 31 + part * 1000 + g);
    let res = null, why = ""; const evs = [];
    for (;;) {
      const sta = V.status(s);
      if (sta.over) { res = sta.result; why = sta.why; break; }
      evs.push(V.evaluate(s)); if (evs.length > 12) evs.shift();
      if (s.ply >= maxply) { const e = evs.reduce((x, y) => x + y, 0) / evs.length; res = !adjud ? "draw" : e >= 250 ? "w" : e <= -250 ? "b" : "draw"; why = adjud ? "arbitrage" : "long"; break; }
      const lv = lvOf(s.side), t0 = Date.now();
      const act = V.think(s, lv, rnd);
      const dt = Date.now() - t0; st.maxMs[lv] = Math.max(st.maxMs[lv], dt);
      if (act.info) { st.depth[lv][0] += act.info.depth; st.depth[lv][1]++; }
      let over = false;
      for (const d of act.drops) { V.drop(s, d.type, d.sq); if (s.kingLost) { over = true; break; } }
      if (over) continue;
      if (!act.move) { if (mode === "rnd") { V.pass(s); continue; } const sx = V.status(s); res = sx.over ? sx.result : "draw"; why = sx.why || "bloqué"; break; }
      V.play(s, act.move);
    }
    st.plies += s.ply; st.why[why] = (st.why[why] || 0) + 1;
    const hiSide = hiW ? "w" : "b";
    if (res === "draw") st.d++; else if (res === hiSide) st.w++; else st.l++;
    parentPort.postMessage({ progress: `${V.levelName(b)} vs ${V.levelName(a)} · ${mode} · lot ${part + 1} partie ${g + 1}/${games} : ${res === "draw" ? "nulle" : res === hiSide ? V.levelName(b) + " gagne" : V.levelName(a) + " gagne"} (${why}, ${s.ply} demi-coups)` });
  }
  parentPort.postMessage({ done: st });
} else {
  const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
  const pairs = arg("pairs", "3-4,4-5,5-6,6-7").split(",").map((p) => p.split("-").map(Number));
  const modes = arg("modes", "elixir,dk").split(",");
  const split = Math.max(1, +arg("split", 1)), games = +arg("games", 8), scale = +arg("scale", 0.35), maxply = +arg("maxply", 400), open = +arg("open", 4), adjud = +arg("adjud", 0), jobs = +arg("jobs", 4), seed = +arg("seed", 12345);
  const V = require(SRC);
  const tasks = [];
  for (const [a, b] of pairs) for (const mode of modes) for (let part = 0; part < split; part++) {
    const n = Math.floor(games / split / 2) * 2 + (part < (games / 2) % split ? 2 : 0);              // parties par lot (paires de couleurs)
    if (n) tasks.push({ a, b, mode, games: n, scale, maxply, open, seed, part, adjud });
  }
  console.log(`Matchs : ${pairs.length * modes.length} duels × ${games} parties (${tasks.length} lots) · budgets × ${scale} · ${adjud ? "arbitrage" : "nulle"} à ${maxply} demi-coups · ${open} demi-coups d'ouverture aléatoires · ${jobs} en parallèle`);
  const out = []; let next = 0, running = 0; const t0 = Date.now();
  const launch = () => {
    while (running < jobs && next < tasks.length) {
      const t = tasks[next++]; running++;
      const w = new Worker(__filename, { workerData: t });
      w.on("message", (m) => {
        if (m.progress) console.log("  " + m.progress);
        if (m.done) {                                                                               // regroupe les lots d'un même duel
          const r = m.done, o = out.find((x) => x.a === r.a && x.b === r.b && x.mode === r.mode);
          if (!o) out.push(r);
          else { o.w += r.w; o.d += r.d; o.l += r.l; o.plies += r.plies; for (const k in r.why) o.why[k] = (o.why[k] || 0) + r.why[k]; for (const lv of [r.a, r.b]) { o.depth[lv][0] += r.depth[lv][0]; o.depth[lv][1] += r.depth[lv][1]; o.maxMs[lv] = Math.max(o.maxMs[lv], r.maxMs[lv]); } }
        }
      });
      w.on("error", (e) => { console.error("ERREUR", e); process.exitCode = 1; });
      w.on("exit", () => { running--; if (next < tasks.length) launch(); else if (!running) report(); });
    }
  };
  const report = () => {
    console.log(`\nRÉSULTATS (${((Date.now() - t0) / 60000).toFixed(1)} min) — score du niveau SUPÉRIEUR (victoire 1, nulle ½)`);
    let bad = 0;
    out.sort((x, y) => x.a - y.a || x.mode.localeCompare(y.mode));
    for (const r of out) {
      const n = r.w + r.d + r.l, pts = r.w + r.d / 2, pct = (100 * pts) / n;
      const dep = (lv) => (r.depth[lv][1] ? (r.depth[lv][0] / r.depth[lv][1]).toFixed(1) : "-");
      console.log(`  ${V.levelName(r.b).padEnd(9)} contre ${V.levelName(r.a).padEnd(9)} · ${r.mode.padEnd(7)} : +${r.w} =${r.d} -${r.l}  → ${pts}/${n} (${pct.toFixed(0)} %)` +
        `  · profondeur moy. ${dep(r.b)} / ${dep(r.a)} · coup le plus long ${r.maxMs[r.b]} / ${r.maxMs[r.a]} ms · fins ${JSON.stringify(r.why)}`);
      if (pct <= 50) bad++;
    }
    const tot = {}; for (const r of out) { const k = r.a + "-" + r.b; tot[k] = tot[k] || [0, 0]; tot[k][0] += r.w + r.d / 2; tot[k][1] += r.w + r.d + r.l; }
    console.log("\n  Total par duel :");
    for (const k of Object.keys(tot)) { const [a, b] = k.split("-").map(Number); console.log(`  ${V.levelName(b)} contre ${V.levelName(a)} : ${tot[k][0]}/${tot[k][1]} (${((100 * tot[k][0]) / tot[k][1]).toFixed(0)} %)`); }
    if (bad) console.log(`\n  ⚠ ${bad} duel(s) où le niveau supérieur ne gagne pas nettement.`);
  };
  launch();
}
