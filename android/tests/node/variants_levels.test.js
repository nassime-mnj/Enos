// Variantes : les niveaux CHAMPIONS (4 E.N.O.S., 5 ETO, 6 A.P.E.X., 7 O.M.N.I.) — noms, coups légaux dans toutes les variantes, budget de temps,
// tactiques de base (mat en 1, dame gratuite, Méga Chevalier qui écrase le roi, parade). La hiérarchie de force se mesure à part :
// node android/tools/variants_strength.js (plusieurs minutes).
// node android/tests/node/variants_levels.test.js
const V = require(__dirname + "/../../assets/mobile/js/variants.js");
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log("OK  ", m); } else { bad++; console.log("FAIL", m); } };
const prng = (seed) => { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
const CH = [4, 5, 6, 7];
const put = (s, map) => { s.b.fill(""); s.sp.fill(""); for (const [sq, p] of Object.entries(map)) s.b[V.sqIdx(sq)] = p; };
const same = (m, uci) => m && V.sqName(m.f) + V.sqName(m.t) === uci;

check(["Débutant", "Moyen", "Fort", "E.N.O.S.", "ETO", "A.P.E.X.", "O.M.N.I."].every((n, i) => V.levelName(i + 1) === n), "7 niveaux nommés : " + [1, 2, 3, 4, 5, 6, 7].map(V.levelName).join(", "));
check(!V.isChampion(3) && CH.every(V.isChampion), "4 à 7 = champions");
check(CH.every((l, i) => !i || V.LEVELS[l].ms > V.LEVELS[CH[i - 1]].ms), "budgets de temps croissants : " + CH.map((l) => V.LEVELS[l].ms + " ms").join(" < "));
check(V.LEVELS[7].ms <= 2500, "O.M.N.I. : au plus 2,5 s par tour (fil principal)");

// coups légaux dans toutes les variantes, quelques tours chacun (budgets réduits pour aller vite)
V.TIME_SCALE = 0.08;
for (const mode of Object.keys(V.MODES)) {
  const s = V.newGame(mode), rnd = prng(mode.length * 7 + 3); let n = 0, okAll = true, why = "";
  for (let p = 0; p < 10 && !V.status(s).over; p++) {
    V.beginTurn(s, rnd);                                                                  // roulette : l'interface tire la pièce avant que le bot réfléchisse
    const lv = CH[p % 4], a = V.think(s, lv, rnd);
    for (const d of a.drops) { if (!V.drop(s, d.type, d.sq)) { okAll = false; why = "pose refusée " + d.type + "@" + V.sqName(d.sq); } }
    if (!a.move) { V.pass(s); if (s.o) V.settle(s); continue; }
    if (!V.legal(s).some((m) => m.f === a.move.f && m.t === a.move.t && m.promo === a.move.promo)) { okAll = false; why = "coup illégal " + V.moveText(a.move); }
    V.play(s, a.move); if (s.o) V.settle(s); n++;
  }
  check(okAll && n >= 5, mode + " : les champions jouent des coups et des poses légaux (" + n + " coups" + (why ? ", " + why : "") + ")");
}

// mat en 1 (Élixir, Noirs sans élixir : aucune pose pour parer) : Th1-h8#
V.TIME_SCALE = 0.3;
for (const lv of CH) {
  const s = V.newGame("elixir"); put(s, { a8: "k", b6: "K", h1: "R" }); s.elixir = { w: 0, b: 0 };
  const a = V.think(s, lv, prng(1));
  check(same(a.move, "h1h8"), V.levelName(lv) + " : trouve le mat en 1 Th8# (" + (a.move ? V.moveText(a.move) : "rien") + ")");
}
// tour gratuite qui donne échec (Deux Rois)
for (const lv of CH) {
  const s = V.newGame("dk"); put(s, { e1: "K", d1: "K", e8: "k", d8: "k", a2: "P", b2: "P", h7: "p", g7: "p", c4: "N", d6: "r" });
  const a = V.think(s, lv, prng(2));
  check(same(a.move, "c4d6"), V.levelName(lv) + " : prend la tour offerte Cxd6 (" + (a.move ? V.moveText(a.move) : "rien") + ")");
}
// Élixir + : 14 💧 et un roi adverse à découvert → Méga Chevalier posé à côté = roi écrasé
for (const lv of CH) {
  const s = V.newGame("elixirp"); put(s, { e1: "K", e8: "k", a7: "p" }); s.elixir = { w: 14, b: 0 };
  const a = V.think(s, lv, prng(3)), mk = a.drops.find((d) => d.type === "mk");
  const c = V.clone(s); a.drops.forEach((d) => V.drop(c, d.type, d.sq));
  check(mk && c.kingLost === "b", V.levelName(lv) + " : pose le Méga Chevalier à côté du roi et l'écrase (" + JSON.stringify(a.drops) + ")");
}
// en échec sans coup de roi : seule une pose qui couvre sauve (Élixir) — les champions la trouvent
for (const lv of CH) {
  const s = V.newGame("elixir"); put(s, { a1: "K", b3: "p", c3: "p", h1: "r", e8: "k" }); s.elixir = { w: 3, b: 0 };
  // roi a1, tour noire h1 donne échec le long de la 1re rangée ; a2/b2 tenus par les pions b3/c3 ; b1 attaqué par la tour → il faut poser en b1…g1
  const leg = V.legal(s), st = V.status(s), a = V.think(s, lv, prng(4));
  const c = V.clone(s); a.drops.forEach((d) => V.drop(c, d.type, d.sq));
  check(!leg.length && !st.over && a.drops.length && !V.inCheck(c), V.levelName(lv) + " : en échec sans coup de roi, pose une pièce qui couvre (" + JSON.stringify(a.drops) + ")");
}

// budget réel : O.M.N.I. sur une position chargée (Deux Rois, départ) ne dépasse pas ~2,5 s ; même avec 30 ms il rend un coup légal
V.TIME_SCALE = 1;
{ const s = V.newGame("dk"), t0 = Date.now(), a = V.think(s, 7, prng(5)), dt = Date.now() - t0;
  check(a.move && dt <= 2600, "O.M.N.I. : budget respecté sur Deux Rois (" + dt + " ms, profondeur " + (a.info && a.info.depth) + ")"); }
V.TIME_SCALE = 0.001;
{ const s = V.newGame("ptq"), t0 = Date.now(), a = V.think(s, 7, prng(6)), dt = Date.now() - t0;
  check(a.move && V.legal(s).some((m) => m.f === a.move.f && m.t === a.move.t) && dt < 300, "temps minuscule : coup légal quand même (" + dt + " ms)"); }
V.TIME_SCALE = 1;
// sans bruit pour 5 à 7 : ils ne tirent jamais au sort (le hasard passé en paramètre n'est pas appelé) ; E.N.O.S. a un tout petit bruit
{ V.TIME_SCALE = 0.1; const calls = {};
  for (const lv of CH) { calls[lv] = 0; for (const mode of ["elixir", "dk", "ptq", "duo"]) V.think(V.newGame(mode), lv, () => { calls[lv]++; return 0.5; }); }
  V.TIME_SCALE = 1;
  check(calls[5] === 0 && calls[6] === 0 && calls[7] === 0 && calls[4] > 0, "aucun tirage au sort pour ETO, A.P.E.X., O.M.N.I. ; un peu de bruit pour E.N.O.S. (" + JSON.stringify(calls) + ")"); }

console.log(`\n${ok} OK, ${bad} échec(s)`);
process.exit(bad ? 1 : 0);
