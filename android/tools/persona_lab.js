// MESURES DES BOTS DU ROSTER (js/persona_engine.js) avec le MÊME moteur que l'appli : Stockfish 19 « lite » (paquet npm stockfish@19.0.1, exécuté en ligne de commande).
// Le moteur n'est PAS dans le dépôt : l'installer à part, par exemple
//   mkdir -p /tmp/sf && cd /tmp/sf && npm init -y && npm install stockfish@19.0.1 --ignore-scripts
// puis passer --sf /tmp/sf/node_modules/stockfish/bin/stockfish-19-lite-single.js (ou la variable SF).
//
//   node android/tools/persona_lab.js styles --n 120                          # mêmes positions pour chaque style : ce que chacun choisit (distinction statistique)
//   node android/tools/persona_lab.js match --bot grin --ref 2300 --games 40   # série contre Stockfish bridé (UCI_Elo) : score, Elo de performance, statistiques de style
//   node android/tools/persona_lab.js match --bot echo --level 2000 --ref 2000 # E.C.H.O. à un niveau imposé (calibration de P.ECHO_LEVELS)
//   options : --jobs 4 (parties en parallèle) --refms 150 (temps par coup de la référence) --seed 7 --json fichier.json
//
// Référence : Stockfish 19 lite avec UCI_LimitStrength / UCI_Elo. Cette échelle d'Elo est celle de Stockfish (ancrée par ses auteurs sur des listes de moteurs
// à cadence plus lente) : c'est une RÉFÉRENCE de calibration, pas un classement FIDE ni Chess.com. Le résultat dépend du temps par coup (--refms) : il est noté avec.
"use strict";
const { spawn, fork } = require("child_process");
const fs = require("fs"), path = require("path"), vm = require("vm");

const args = process.argv.slice(2), cmd = args[0] && !args[0].startsWith("--") ? args[0] : "match";
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 && args[i + 1] != null ? args[i + 1] : d; };
const SF = opt("sf", process.env.SF || "/tmp/sf/node_modules/stockfish/bin/stockfish-19-lite-single.js");

// ------------------------------------------------------------------ chess.js + moteur de personnalité (les fichiers de l'appli, tels quels)
const base = path.join(__dirname, "../assets/mobile");
const ctx = { window: {}, console }; ctx.window.ENOS = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(base + "/vendor/chess.js", "utf8") + "\n;this.Chess = this.window.Chess;", ctx);
vm.runInContext("var window = this.window;" + fs.readFileSync(base + "/js/persona_engine.js", "utf8"), ctx);
const Chess = ctx.Chess, P = ctx.window.ENOS.persona;
const asMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });

// ------------------------------------------------------------------ moteur UCI (un processus par instance)
class Engine {
  constructor(opts) {
    this.p = spawn(process.execPath, [SF], { stdio: ["pipe", "pipe", "ignore"] });
    this.buf = ""; this.ls = new Set(); this.q = Promise.resolve(); this.opts = opts || {};
    this.p.stdout.on("data", (d) => { this.buf += d; let i; while ((i = this.buf.indexOf("\n")) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); for (const f of [...this.ls]) f(l); } });
  }
  send(c) { this.p.stdin.write(c + "\n"); }
  wait(pred) { return new Promise((res) => { const f = (l) => { if (pred(l)) { this.ls.delete(f); res(l); } }; this.ls.add(f); }); }
  async init() {
    this.send("uci"); await this.wait((l) => l === "uciok");
    for (const [k, v] of Object.entries(this.opts)) this.send(`setoption name ${k} value ${v}`);
    this.send("isready"); await this.wait((l) => l === "readyok");
    return this;
  }
  newGame() { return (this.q = this.q.then(async () => { this.send("ucinewgame"); this.send("isready"); await this.wait((l) => l === "readyok"); })); }
  analyse(fen, o) { const job = this.q.then(() => this._analyse(fen, o || {})); this.q = job.catch(() => {}); return job; }
  async _analyse(fen, o) {
    const byPv = {};
    const f = (line) => {
      if (!line.startsWith("info") || !/ pv /.test(line) || /lowerbound|upperbound/.test(line)) return;
      const sc = line.match(/score (cp|mate) (-?\d+)/), mp = line.match(/multipv (\d+)/), d = line.match(/ depth (\d+)/), pv = line.split(" pv ")[1];
      if (sc && pv) { const list = pv.trim().split(/\s+/); byPv[mp ? +mp[1] : 1] = { uci: list[0], pv: list, depth: d ? +d[1] : 0, ...(sc[1] === "cp" ? { cp: +sc[2] } : { mate: +sc[2] }) }; }
    };
    this.ls.add(f);
    this.send("setoption name MultiPV value " + (o.multipv || 1));
    this.send("position fen " + fen);
    const lim = (o.depth ? "depth " + o.depth + " " : "") + (o.movetime ? "movetime " + o.movetime : "") || "movetime 200";
    this.send("go " + lim + (o.searchmoves && o.searchmoves.length ? " searchmoves " + o.searchmoves.join(" ") : ""));
    const bm = await this.wait((l) => l.startsWith("bestmove"));
    this.ls.delete(f);
    const best = bm.split(" ")[1];
    return { best: best === "(none)" ? "" : best, lines: Object.keys(byPv).map(Number).sort((a, b) => a - b).map((k) => byPv[k]) };
  }
  quit() { try { this.send("quit"); } catch (e) { /* déjà fermé */ } setTimeout(() => { try { this.p.kill(); } catch (e) { /* déjà fermé */ } }, 200); }
}

// ------------------------------------------------------------------ hasard reproductible, ouvertures variées
function rngOf(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const OPENINGS = ["", "e2e4 e7e5 g1f3 b8c6", "e2e4 c7c5 g1f3 d7d6", "e2e4 e7e6 d2d4 d7d5", "e2e4 c7c6 d2d4 d7d5", "d2d4 d7d5 c2c4 e7e6", "d2d4 g8f6 c2c4 g7g6",
  "d2d4 g8f6 c2c4 e7e6", "c2c4 e7e5 b1c3 g8f6", "g1f3 d7d5 g2g3 g8f6", "e2e4 d7d6 d2d4 g8f6", "d2d4 d7d5 c2c4 c7c6", "e2e4 e7e5 g1f3 g8f6", "e2e4 c7c5 b1c3 b8c6",
  "d2d4 g8f6 g1f3 d7d5", "c2c4 c7c5 g1f3 g8f6", "e2e4 g7g6 d2d4 f8g7", "d2d4 f7f5 g2g3 g8f6", "e2e4 d7d5 e4d5 d8d5", "d2d4 e7e6 c2c4 f8b4", "e2e4 e7e5 f1c4 g8f6"];

/** style d'un bot pour la mesure : grin / titan / neutral, ou echo à un niveau imposé (--level) */
function styleOf(bot, level) {
  const d = +opt("depth", 0), r = styleOf0(bot, level);
  if (d) r.style = { ...r.style, depth: d };
  if (opt("loss")) r.lossScale = +opt("loss");
  if (opt("mpv")) r.style = { ...r.style, multipv: +opt("mpv") };
  return r;
}
function styleOf0(bot, level) {
  if (bot === "echo") { const lv = P.echoLevel(+level || 1800); return { style: { ...P.STYLES.echo, depth: lv.depth, multipv: lv.multipv }, lossScale: lv.lossScale }; }
  if (bot.startsWith("depth")) { const d = +bot.slice(5); return { style: { ...P.STYLES.neutral, depth: d, multipv: 1 }, lossScale: 1 }; }   // témoin : Stockfish à profondeur fixe
  return { style: P.STYLES[bot], lossScale: 1 };
}

// ------------------------------------------------------------------ une partie bot contre référence
async function playGame(job) {
  const { bot, level, botSide, opening, refElo, refms, seed } = job, rng = rngOf(seed), S = styleOf(bot, level);
  const be = await new Engine().init(), re = await new Engine({ UCI_LimitStrength: "true", UCI_Elo: refElo }).init();
  const ch = new Chess(), pth = [];
  for (const u of (opening ? opening.split(" ") : [])) { ch.move(asMove(u)); pth.push(u); }
  const st = { bot: 0, sac: 0, paradox: 0, bait: 0, mate: 0, oppMob: 0, oppMobN: 0, loss: 0, illegal: 0, ms: 0, maxMs: 0, cand: 0 };
  let res = null, up = 0, down = 0;
  while (!res) {
    if (ch.game_over()) { res = ch.in_checkmate() ? (ch.turn() === botSide ? 0 : 1) : 0.5; break; }
    if (pth.length >= 400) { res = 0.5; break; }
    const fen = ch.fen();
    let uci;
    if (ch.turn() === botSide) {
      const t0 = Date.now();
      const r = await P.choose(fen, { style: S.style, lossScale: S.lossScale, analyse: (f, o) => be.analyse(f, o), path: pth.slice(), rng });
      const ms = Date.now() - t0; st.ms += ms; st.maxMs = Math.max(st.maxMs, ms); st.bot++;
      uci = r.uci; st.loss += r.loss || 0; st.cand += (r.cands || []).length;
      if (r.tags.sac) st.sac++; if (r.tags.paradox) st.paradox++; if (r.tags.mate) st.mate++; if (r.tags.bait) st.bait++;
      const sc = P.scoreOf(r.best);
      up = sc >= 1000 ? up + 1 : 0; down = sc <= -1000 ? down + 1 : 0;
      if (up >= 4) { res = 1; break; }
      if (down >= 4) { res = 0; break; }
    } else {
      const r = await re.analyse(fen, { movetime: refms });
      uci = r.best;
    }
    const m = ch.move(asMove(uci || ""));
    if (!m) { if (ch.turn() === botSide) { st.illegal++; res = 0; } else res = 1; break; }
    pth.push(uci);
    if (ch.turn() !== botSide && pth.length >= 20 && pth.length <= 80) { st.oppMob += ch.moves().length; st.oppMobN++; }   // mobilité de la référence après les coups du bot (milieu de partie)
  }
  be.quit(); re.quit();
  return { res, plies: pth.length, st, botSide, opening };
}

// ------------------------------------------------------------------ choix sur des positions communes (distinction des styles)
async function stylesRun(n, seed) {
  const rng = rngOf(seed), eng = await new Engine().init(), pos = [];
  // positions : parties de Stockfish (profondeur 6, un des 3 meilleurs coups au hasard) depuis les ouvertures, une position tous les 6 demi-coups entre le 10e et le 70e
  for (let g = 0; pos.length < n; g++) {
    const ch = new Chess(), op = OPENINGS[1 + (g % (OPENINGS.length - 1))];
    op.split(" ").forEach((u) => ch.move(asMove(u)));
    for (let ply = 4; ply < 72 && !ch.game_over() && pos.length < n; ply++) {
      const r = await eng.analyse(ch.fen(), { multipv: 3, depth: 6 }), ls = r.lines.filter((l) => l.cp != null && r.lines[0].cp - l.cp <= 60);
      const l = ls.length ? ls[Math.floor(rng() * ls.length)] : r.lines[0];
      if (!l || !ch.move(asMove(l.uci))) break;
      if (ply >= 10 && ply % 6 === 0 && Math.abs(r.lines[0].cp || 0) < 400) pos.push(ch.fen());
    }
  }
  // chaque style est comparé à son TÉMOIN : même profondeur, mêmes candidats, même limite de perte, mais seul le score du moteur compte (w = {eval: 1}, pas de
  // répertoire). La différence apparie position par position = l'effet de la pondération du personnage seule (pas celui de la profondeur).
  const bots = ["neutral", "grin", "grin0", "titan", "titan0", "echo", "echo0"], out = {};
  for (const b of bots) {
    const base = b.replace(/0$/, ""), S = styleOf(base, 2300), ctl = b.endsWith("0");
    const style = base === "neutral" ? { ...S.style, depth: 9, multipv: 6 } : ctl ? { ...S.style, w: { eval: 1 }, book: {} } : S.style;
    const acc = { n: 0, same: 0, loss: [], oppMob: [], territory: [], blocked: [], capture: [], check: [], sac: [], paradox: [], traded: [], kingAttack: [], forcing: [], holdMob: [], ucis: [] };
    for (const fen of pos) {
      await eng.newGame();
      const r = await P.choose(fen, { style, lossScale: S.lossScale, analyse: (f, o) => eng.analyse(f, o), path: ["x"], rng: rngOf(seed + acc.n) });
      const f = r.feat || P.features(fen, { uci: r.uci, pv: [r.uci] });
      acc.n++; if (r.best && r.uci === r.best.uci) acc.same++; acc.ucis.push(r.uci);
      acc.loss.push(r.loss || 0); acc.oppMob.push(f.oppMob); acc.territory.push(f.territory); acc.blocked.push(f.blocked); acc.capture.push(f.captured ? 1 : 0); acc.check.push(f.check ? 1 : 0);
      acc.sac.push(r.tags.sac ? 1 : 0); acc.paradox.push(r.tags.paradox ? 1 : 0); acc.traded.push(f.traded || 0); acc.kingAttack.push(f.kingAttack); acc.forcing.push(f.check || f.captured ? 1 : 0); acc.holdMob.push(f.holdMob != null ? f.holdMob : f.oppMob);
    }
    out[b] = acc;
  }
  eng.quit();
  return { positions: pos.length, out };
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const ci = (a) => { const m = mean(a), sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); return 1.96 * sd / Math.sqrt(Math.max(1, a.length)); };
const eloPerf = (score, ref) => { const s = Math.min(0.99, Math.max(0.01, score)); return Math.round(ref + 400 * Math.log10(s / (1 - s))); };
/** intervalle de Wilson à 95 % sur le score -> fourchette d'Elo */
function eloRange(points, n, ref) { const p = points / n, z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [eloPerf(c - h, ref), eloPerf(c + h, ref)]; }

// ------------------------------------------------------------------ processus enfant (parallélisme)
if (args.includes("--child")) {
  process.on("message", async (jobs) => { const out = []; for (const j of jobs) out.push(await playGame(j)); process.send(out); process.exit(0); });
  return;
}
(async () => {
  if (!fs.existsSync(SF)) { console.error("Stockfish introuvable : " + SF + "\n(voir l'en-tête de ce fichier pour l'installer)"); process.exit(2); }
  const seed = +opt("seed", 7), t0 = Date.now();
  if (cmd === "styles") {
    const r = await stylesRun(+opt("n", 120), seed);
    console.log(`\nDISTINCTION DES STYLES — ${r.positions} positions communes (moyenne ± intervalle à 95 %)`);
    const keys = [["same", "même coup que le témoin", (a) => a.same / a.n, null], ["loss", "perte moyenne (cp)"], ["oppMob", "coups légaux laissés à l'adversaire"], ["holdMob", "coups adverses durables (hors échecs)"], ["territory", "cases contrôlées chez l'adversaire"],
      ["blocked", "pions bloqués (position fermée)"], ["capture", "taux de prises"], ["check", "taux d'échecs"], ["forcing", "coups forçants"], ["sac", "sacrifices vérifiés"], ["paradox", "coups paradoxaux"], ["traded", "matériel échangé (4 demi-coups)"], ["kingAttack", "pression sur le roi"]];
    const json = {};
    for (const [k, label, fn] of keys) {
      const row = Object.entries(r.out).map(([b, a]) => { const v = fn ? fn(a) : mean(a[k]), e = fn ? 0 : ci(a[k]); json[b] = json[b] || {}; json[b][k] = { m: v, ci: e }; return `${b} ${v.toFixed(2)}${e ? "±" + e.toFixed(2) : ""}`; });
      console.log(`  ${label.padEnd(38)} ${row.join("   ")}`);
    }
    console.log(`\nEFFET DE LA PONDÉRATION SEULE (style − son témoin même profondeur, apparié par position ; * = intervalle à 95 % qui exclut 0)`);
    const paired = {};
    for (const b of ["grin", "titan", "echo"]) {
      const A = r.out[b], C = r.out[b + "0"], cells = [`autre coup que le témoin ${(100 * A.ucis.filter((u, i) => u !== C.ucis[i]).length / A.n).toFixed(0)} %`];
      paired[b] = {};
      for (const [k, label] of [["holdMob", "coups adverses durables"], ["oppMob", "coups adverses"], ["kingAttack", "pression roi"], ["check", "échecs"], ["capture", "prises"], ["sac", "sacrifices"], ["paradox", "paradoxes"], ["traded", "échanges"], ["blocked", "pions bloqués"], ["loss", "perte cp"]]) {
        const d = A[k].map((x, i) => x - C[k][i]), m = mean(d), e = ci(d), sig = Math.abs(m) > e && e > 0;
        paired[b][k] = { m, ci: e, sig };
        cells.push(`${label} ${m >= 0 ? "+" : ""}${m.toFixed(2)}±${e.toFixed(2)}${sig ? "*" : ""}`);
      }
      console.log(`  ${b.padEnd(6)} ${cells.join(" · ")}`);
    }
    json.paired = paired;
    if (opt("json")) fs.writeFileSync(opt("json"), JSON.stringify({ positions: r.positions, styles: json }, null, 1));
    console.log(`(${((Date.now() - t0) / 60000).toFixed(1)} min)`);
    return;
  }
  // match
  const bot = opt("bot", "grin"), level = opt("level", ""), ref = +opt("ref", 2300), games = +opt("games", 40), jobs = +opt("jobs", 4), refms = +opt("refms", 150);
  const list = [];
  for (let i = 0; i < games; i++) list.push({ bot, level, refElo: ref, refms, botSide: i % 2 ? "b" : "w", opening: OPENINGS[Math.floor(i / 2) % OPENINGS.length], seed: seed * 1000 + i });
  const parts = Array.from({ length: jobs }, (_, k) => list.filter((_, i) => i % jobs === k)).filter((x) => x.length);
  const results = (await Promise.all(parts.map((p) => new Promise((res, rej) => { const c = fork(__filename, ["--child", "--sf", SF, ...["depth", "loss", "mpv"].flatMap((k) => (opt(k) ? ["--" + k, opt(k)] : []))]); c.on("message", res); c.on("error", rej); c.send(p); })))).flat();
  const pts = results.reduce((s, r) => s + r.res, 0), n = results.length, W = results.filter((r) => r.res === 1).length, D = results.filter((r) => r.res === 0.5).length, Lo = n - W - D;
  const sum = (k) => results.reduce((s, r) => s + r.st[k], 0), bm = sum("bot");
  const perf = eloPerf(pts / n, ref), rg = eloRange(pts, n, ref);
  const out = { bot, level: level || null, ref, refms, games: n, w: W, d: D, l: Lo, score: pts / n, perf, range: rg, illegal: sum("illegal"),
    perMove: { ms: Math.round(sum("ms") / Math.max(1, bm)), maxMs: Math.max(...results.map((r) => r.st.maxMs)), cand: +(sum("cand") / Math.max(1, bm)).toFixed(1), loss: +(sum("loss") / Math.max(1, bm)).toFixed(1) },
    perGame: { sac: +(sum("sac") / n).toFixed(2), paradox: +(sum("paradox") / n).toFixed(2), bait: +(sum("bait") / n).toFixed(2), mate: +(sum("mate") / n).toFixed(2), oppMob: +(sum("oppMob") / Math.max(1, sum("oppMobN"))).toFixed(1), plies: Math.round(results.reduce((s, r) => s + r.plies, 0) / n) } };
  console.log(`\n${bot.toUpperCase()}${level ? " (niveau " + level + ")" : ""} contre Stockfish UCI_Elo ${ref} (${refms} ms/coup) : +${W} =${D} -${Lo} sur ${n} → ${(100 * pts / n).toFixed(1)} %`);
  console.log(`  Elo de performance ≈ ${perf} (intervalle à 95 % : ${rg[0]} – ${rg[1]}) · coups illégaux : ${out.illegal}`);
  console.log(`  par coup : ${out.perMove.ms} ms en moyenne (max ${out.perMove.maxMs}), ${out.perMove.cand} candidats, perte choisie ${out.perMove.loss} cp`);
  console.log(`  par partie : ${out.perGame.sac} sacrifices vérifiés, ${out.perGame.paradox} coups paradoxaux, ${out.perGame.bait} appâts, ${out.perGame.mate} mats annoncés · mobilité adverse ${out.perGame.oppMob} · ${out.perGame.plies} demi-coups`);
  console.log(`  (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  if (opt("json")) fs.writeFileSync(opt("json"), JSON.stringify(out, null, 1));
})();
