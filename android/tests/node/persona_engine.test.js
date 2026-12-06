// ROSTER PRINCIPAL : moteur de personnalité (js/persona_engine.js) et gestionnaire de dialogues (js/persona_talk.js), sans navigateur ni Stockfish (analyses simulées).
// node android/tests/node/persona_engine.test.js
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
const base = path.join(__dirname, "../../assets/mobile");
const store = {}, told = [];
const ctx = { window: {}, console, setTimeout, clearTimeout, Math }; ctx.window.ENOS = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(base + "/vendor/chess.js", "utf8") + "\n;this.Chess = this.window.Chess;", ctx);
ctx.document = { querySelectorAll: () => [], createElement: () => ({}), head: { appendChild() {} } };
ctx.window.ENOS.settings = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } };
for (const f of ["persona_engine.js", "persona_bots.js", "persona_talk.js"]) vm.runInContext("var window = this.window; var document = this.document;" + fs.readFileSync(base + "/js/" + f, "utf8"), ctx);
const E = ctx.window.ENOS, P = E.persona, PT = E.personaTalk, PB = E.personaBots, Chess = ctx.Chess;
let ok = 0, bad = 0;
const check = (c, m) => { console.log((c ? "OK   " : "FAIL ") + m); c ? ok++ : bad++; };
const uci = (m) => m.from + m.to + (m.promotion || "");

(async () => {
  // ---- 1. caractéristiques : sacrifice, appât, mobilité
  const greek = "rnbq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 7";
  let f = P.features(greek, { uci: "d3h7", pv: ["d3h7", "g8h7", "f3g5", "h7g8", "d1h5"] });
  check(f && f.sac === 2 && f.sacPiece === "b" && f.check, "fou h7+ : sacrifice d'un fou détecté (déficit 2) : " + JSON.stringify(f && { sac: f.sac, p: f.sacPiece }));
  f = P.features(greek, { uci: "e1g1", pv: ["e1g1", "c7c5"] });
  check(f && !f.sac, "petit roque : pas de sacrifice");
  // la dame va en h5, défendue par rien, attaquée par le cavalier f6 ? Position : Cf6 noir attaque h5.
  f = P.features("rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3", { uci: "d1h5", pv: ["d1h5", "f6h5"] });
  check(f && f.movedHang === 9, "Dh5 ?? : la dame est en prise (movedHang 9) : " + (f && f.movedHang));
  f = P.features("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", { uci: "e2e4", pv: ["e2e4"] });
  check(f.oppMob === 20 && f.myMob === 30, "1.e4 : 20 coups aux Noirs, 30 aux Blancs (" + f.oppMob + " / " + f.myMob + ")");
  check(P.phaseOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") === "open" && P.phaseOf("8/5k2/8/3r4/8/2R5/5K2/8 w - - 0 50") === "end" && P.phaseOf("r1bq1rk1/pp3ppp/2n2n2/3p4/3P4/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 14") === "mid", "phases de jeu (ouverture, milieu, finale)");

  // ---- 2. choix : limite de perte, goût du personnage, mat vérifié, légalité
  const mk = (lines) => async (fen, o) => { if (o.searchmoves) { const l = lines.find((x) => x.uci === o.searchmoves[0]); return { lines: l ? [l] : [] }; } return { lines: lines.slice(0, o.multipv || 1) }; };
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const L1 = [{ uci: "e2e4", pv: ["e2e4"], cp: 30 }, { uci: "d2d4", pv: ["d2d4"], cp: 28 }, { uci: "g1f3", pv: ["g1f3"], cp: 25 }, { uci: "f2f3", pv: ["f2f3"], cp: -200 }, { uci: "g2g4", pv: ["g2g4"], cp: -150 }];
  for (const id of ["grin", "titan", "echo"]) {
    let worst = 0;
    for (let i = 0; i < 40; i++) { const r = await P.choose(start, { style: P.STYLES[id], analyse: mk(L1), path: [] }); worst = Math.max(worst, r.loss); assert(["e2e4", "d2d4", "g1f3"].includes(r.uci)); }
    check(worst <= P.STYLES[id].maxLoss.open, `${id} : jamais au-delà de sa limite de perte d'ouverture (${worst} ≤ ${P.STYLES[id].maxLoss.open} cp), jamais f3 ni g4`);
  }
  let r = await P.choose(start, { style: P.STYLES.titan, analyse: mk(L1), path: [] });
  check(r.uci === "d2d4" && r.tags.book, "T.I.T.A.N. : 1.d4 (son répertoire, dans la fenêtre)");
  r = await P.choose(start, { style: P.STYLES.grin, analyse: mk(L1), path: [] });
  check(r.uci === "e2e4", "G.R.I.N. : 1.e4");
  r = await P.choose(start, { style: P.STYLES.neutral, analyse: mk(L1), path: [] });
  check(r.uci === "e2e4" && r.loss === 0, "témoin neutre : toujours le meilleur coup");
  // milieu de partie : deux coups de même valeur ; T.I.T.A.N. prend celui qui laisse le moins de coups à l'adversaire
  const mid = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5";
  const ch = new Chess(mid), cands = ch.moves({ verbose: true }).slice(0, 8).map((m) => ({ uci: uci(m), pv: [uci(m)], cp: 20 }));
  const mobs = cands.map((c) => P.features(mid, c).oppMob), minMob = Math.min(...mobs);
  r = await P.choose(mid, { style: { ...P.STYLES.titan, temp: 0 }, analyse: mk(cands), path: ["x"] });
  check(P.features(mid, { uci: r.uci, pv: [r.uci] }).oppMob <= minMob + 3, `T.I.T.A.N. restreint : ${r.uci} laisse ${P.features(mid, { uci: r.uci, pv: [r.uci] }).oppMob} coups (minimum possible ${minMob})`);
  // sacrifice : G.R.I.N. le joue s'il tient à la vérification, T.I.T.A.N. l'évite
  const G = [{ uci: "e1g1", pv: ["e1g1", "c7c5"], cp: 60 }, { uci: "d3h7", pv: ["d3h7", "g8h7", "f3g5", "h7g8", "d1h5"], cp: 40 }];
  const ver = (deepSac) => async (fen, o) => { if (o.searchmoves) return { lines: [o.searchmoves[0] === "d3h7" ? { uci: "d3h7", pv: G[1].pv, cp: deepSac } : G[0]] }; if (o.depth >= 12) return { lines: [{ uci: "e1g1", pv: G[0].pv, cp: 55 }] }; return { lines: G.slice(0, o.multipv) }; };
  r = await P.choose(greek, { style: { ...P.STYLES.grin, temp: 0 }, analyse: ver(45), path: ["x"] });
  check(r.uci === "d3h7" && r.tags.sac && r.tags.sac.piece === "b", "G.R.I.N. : Fxh7+ joué (sacrifice vérifié plus profond : 45 cp contre 55)");
  r = await P.choose(greek, { style: { ...P.STYLES.grin, temp: 0 }, analyse: ver(-120), path: ["x"] });
  check(r.uci === "e1g1" && !r.tags.sac, "G.R.I.N. : le sacrifice ne tient pas à la vérification (-120 cp) → refusé");
  r = await P.choose(greek, { style: { ...P.STYLES.titan, temp: 0 }, analyse: ver(45), path: ["x"] });
  check(r.uci === "e1g1", "T.I.T.A.N. : il n'aime pas les sacrifices");
  // mat : jamais lâché, annoncé seulement s'il est vérifié
  const mateFen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
  const M = [{ uci: "a1a8", pv: ["a1a8"], mate: 1 }, { uci: "g1f1", pv: ["g1f1"], cp: 500 }];
  r = await P.choose(mateFen, { style: P.STYLES.grin, analyse: mk(M), path: ["x"] });
  check(r.uci === "a1a8" && r.tags.mate && r.tags.mate.n === 1, "mat en 1 joué et vérifié");
  r = await P.choose(mateFen, { style: P.STYLES.grin, analyse: async (fen, o) => (o.searchmoves ? { lines: [{ uci: "a1a8", cp: 300 }] } : { lines: M.slice(0, o.multipv) }), path: ["x"] });
  check(r.uci === "a1a8" && !r.tags.mate, "mat non confirmé par la vérification : joué mais PAS annoncé");
  // légalité : 300 positions aléatoires, analyses farfelues -> toujours un coup légal
  let illegal = 0;
  for (let i = 0; i < 300; i++) {
    const c = new Chess(); const n = 4 + Math.floor(Math.random() * 60);
    for (let k = 0; k < n && !c.game_over(); k++) { const ms = c.moves(); c.move(ms[Math.floor(Math.random() * ms.length)]); }
    if (c.game_over()) continue;
    const fen = c.fen(), legal = c.moves({ verbose: true }).map(uci);
    const fake = async (f2, o) => ({ lines: legal.slice(0, o.multipv || 1).map((u, j) => ({ uci: j === 0 && i % 7 === 0 ? "a1a1" : u, pv: [u], cp: 50 - j * 15 })) });
    for (const id of ["grin", "titan", "echo"]) { const x = await P.choose(fen, { style: P.STYLES[id], analyse: fake, path: ["x"] }); if (!legal.includes(x.uci)) illegal++; }
  }
  check(illegal === 0, "300 positions aléatoires × 3 bots : aucun coup illégal (" + illegal + ")");

  // ---- 3. profil d'E.C.H.O. : uniquement des comptes vérifiables
  const rec = (sans, me, t, id, loss, result) => { const c = new Chess(), mv = []; sans.forEach((s, i) => { const m = c.move(s); assert(m, s); mv.push([uci(m), m.san, (loss[i] || 0) >= 300 ? "blunder" : "good", loss[i] || 0, 0, ""]); }); return { t, me, mv, id, result: result || "Partie nulle" }; };
  const g1 = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O", "O-O", "Re1", "a6", "Bb3", "Ba7", "h3", "h6", "Nbd2", "Re8", "Nf1", "Be6"];
  const recs = [rec(g1, "w", 10, "enos", { 6: 40, 8: 30, 10: 20, 12: 400 }), rec(g1, "w", 20, "echo", { 12: 20 }, "Échec et mat — les Blancs gagnent"), rec(g1, "w", 30, "eto", {}), rec(g1, "b", 40, "eto", { 1: 10 })];
  let pr = P.profile(recs, { botId: "echo" });
  check(pr.games === 4 && pr.fav && pr.fav.san === "e4" && pr.fav.n === 3 && pr.fav.of === 3, "profil : 4 parties, 1.e4 trois fois sur trois avec les Blancs");
  check(pr.vsBot === 1 && pr.botRes.w === 1, "profil : 1 partie contre E.C.H.O., gagnée par le joueur");
  check(pr.bl === 1 && pr.castle.k === 4 && pr.castle.none === 0, "profil : 1 gaffe, 4 petits roques (Blancs et Noirs), aucune partie sans roque (" + pr.bl + ", " + JSON.stringify(pr.castle) + ")");
  pr = P.profile(recs, { since: 25, botId: "echo" });
  check(pr.games === 2 && pr.vsBot === 0, "réinitialisation : seules les parties d'après comptent (2)");
  pr = P.profile([], {});
  check(pr.games === 0 && pr.elo === null && pr.target === 1800 && !pr.weak, "aucune partie : aucun chiffre inventé (niveau inconnu, cible 1800 par défaut)");
  const es = P.echoStyle(P.profile(recs, {}), [], "w");
  check(es.style.book[""] && es.style.book[""][0] === "e2e4", "E.C.H.O. avec les Blancs : il joue TON premier coup (e2e4)");
  check(P.echoLevel(2080).elo === 2050 && P.echoLevel(3000).elo === 3010 && P.echoLevel(1300).elo === 1570 && P.ECHO_LEVELS.every((x) => x.games >= 40), "niveaux d'E.C.H.O. : mesurés, le plus proche de la cible");

  // ---- 4. répliques : identifiants stables, champs connus, aucune référence interdite
  const BAN = /\b(dieu|dieux|divin|divine|démon|démoniaque|diable|enfer|paradis|ange|saint|sacré|prière|prier|miracle|âme|magie|magique|sorcier|sortilège|malédiction|maudit|rituel|occulte|religion|bénédiction|béni)\b/i;
  const FIELDS = new Set(["n", "piece", "Piece", "a", "b", "promo", "san", "pct", "avg", "bl", "cap", "games", "w", "l", "d", "dn", "elo"]);
  let lines = 0, banned = [], unknown = [], long = [];
  for (const [bot, evs] of Object.entries(PB.LINES)) for (const [ev, o] of Object.entries(evs)) for (const [k, t] of Object.entries(o)) {
    lines++;
    if (BAN.test(t)) banned.push(`${bot}.${ev}.${k}`);
    (t.match(/\{(\w+)\}/g) || []).forEach((x) => { if (!FIELDS.has(x.slice(1, -1))) unknown.push(`${bot}.${ev}.${k} ${x}`); });
    if (t.length > 150) long.push(`${bot}.${ev}.${k}`);
  }
  check(!banned.length, `${lines} répliques : aucune référence religieuse, divine, démoniaque ou occulte ${banned}`);
  check(!unknown.length && !long.length, "champs connus et phrases courtes (≤ 150 caractères) " + unknown.concat(long));

  // ---- 5. gestionnaire de dialogues : priorité, délais, sacs sans remise, silence
  const st = PT.state("grin", "b"); st.I = { tell: (t) => told.push(t) };
  ctx.Math.random = () => 0.01;                                                                   // les probabilités passent toujours (sauf délais)
  PT.emit(st, "endgame"); PT.emit(st, "blunder_you"); PT.flush(st);
  check(told.length === 1 && Object.values(PB.LINES.grin.blunder_you).includes(told[0]), "même demi-coup : la gaffe (66) passe avant l'entrée en finale (50) : " + told[0]);
  PT.tick(st); PT.emit(st, "sig.hang"); PT.flush(st);
  check(told.length === 1, "événement mineur 1 demi-coup après une réplique : silence");
  for (let i = 0; i < 9; i++) PT.tick(st);
  PT.emit(st, "sig.hang"); PT.flush(st);
  check(told.length === 1, "10 demi-coups plus tard mais moins de 20 s : toujours silence");
  st.lastT -= PT.GAP_MS;                                                                            // 20 s passent
  PT.emit(st, "sig.hang"); PT.flush(st);
  check(told.length === 2, "10 demi-coups ET 20 s plus tard : l'événement mineur est dit");
  PT.emit(st, "mate", {}); PT.flush(st);
  check(told.length === 2, "« Mat en {n} » sans le nombre : aucune réplique (jamais de chiffre inventé)");
  PT.emit(st, "mate", { n: 3 }); PT.flush(st);
  check(/3/.test(told[2] || ""), "mat vérifié : « " + told[2] + " »");
  PT.emit(st, "mate", { n: 2 }); PT.flush(st);
  check(told.length === 3, "le mat n'est annoncé qu'une fois par partie");
  const seen = [];
  for (let i = 0; i < 3; i++) { const s2 = PT.state("grin", "b"); s2.I = { tell: (t) => seen.push(t) }; PT.emit(s2, "sac", { piece: "mon fou" }); PT.flush(s2); }
  check(new Set(seen).size === 3, "sac sans remise : 3 parties, 3 répliques de sacrifice différentes");
  check(seen.every((t) => !/\{/.test(t)) && seen.some((t) => /fou/i.test(t)), "champs remplis (« mon fou », « Mon fou ») : " + seen.join(" | "));
  store["persona.talk"] = false;
  const s3 = PT.state("titan", "w"), quiet = []; s3.I = { tell: (t) => quiet.push(t) };
  PT.emit(s3, "end.win"); PT.flush(s3);
  check(!quiet.length && s3.log.length === 1, "mode silencieux : aucune bulle (l'événement est quand même noté)");
  store["persona.talk"] = true;
  check(PT.PRIO.end > PT.PRIO.mate && PT.PRIO.mate > PT.PRIO.sac && PT.PRIO.sac > PT.PRIO.blunder_you && PT.PRIO.blunder_you > PT.PRIO.endgame, "hiérarchie : fin > mat > sacrifice > gaffe > finale");

  console.log(`\n${ok} OK, ${bad} échec(s)`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
