// ETO Coach : relecture des parties, motifs des fautes, diagnostic, répétition espacée, plan 30 jours.
// node android/tests/node/coach_engine.test.js
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
const base = path.join(__dirname, "../../assets/mobile");
const ctx = { window: {}, console }; ctx.window.ENOS = {}; ctx.ENOS = ctx.window.ENOS; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(base + "/vendor/chess.js", "utf8") + "\n;this.Chess = typeof Chess !== 'undefined' ? Chess : this.window.Chess;", ctx);
vm.runInContext("var window = this.window; var Chess = this.Chess;" + fs.readFileSync(base + "/js/coach_engine.js", "utf8"), ctx);
const C = ctx.window.ENOS.coachLib, Chess = ctx.Chess;

/** fabrique un enregistrement : coups SAN, évaluations Blancs après chaque coup, fautes = {indice: [jugement, perte, meilleur coup SAN]} */
function rec(sans, evals, bad, me, extra) {
  const ch = new Chess(), mv = [];
  sans.forEach((san, i) => { const m = ch.move(san); assert(m, "coup illégal dans le test : " + san + " (" + i + ")"); const b = bad[i] || ["good", 5, ""]; mv.push([m.from + m.to + (m.promotion || ""), m.san, b[0], b[1], evals[i], b[2]]); });
  return Object.assign({ t: 1000 + (extra && extra.t || 0), me, pw: "Moi", pb: "Mittens", result: "les Noirs gagnent", mv }, extra || {});
}
const pad = (list, n, v) => list.concat(Array(Math.max(0, n - list.length)).fill(v));

// 1. pièce laissée en prise : 1.e4 e5 2.Cf3 Cc6 3.Fb5 a6 4.Fa4 b5 5.Fb3 Cf6 6.Cxe5?? (le pion e5 est défendu : Cxe5 gagne un cavalier contre un pion) — le joueur a les Blancs
const g1 = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "b5", "Bb3", "Nf6", "Nxe5", "Nxe5", "d4", "Ng6", "e5", "Ng8", "O-O", "d6", "Qf3", "Be6"];
const ev1 = [30, 20, 30, 25, 30, 20, 40, 30, 40, 30, -280, -280, -290, -290, -300, -300, -300, -300, -300, -300];
{ const r = rec(g1, ev1, { 10: ["blunder", 310, "O-O"] }, "w");
  const s = C.scan(r); assert(s.ok, "partie relue"); assert.strictEqual(s.moves, 10); assert.strictEqual(s.fautes.length, 1, "une faute");
  const f = s.fautes[0]; assert.strictEqual(f.motif, "en_prise", "motif : pièce en prise (" + f.motif + ")"); assert.strictEqual(f.best, "O-O"); assert.strictEqual(f.bestUci, "e1g1"); assert.strictEqual(f.phase, "ouverture"); assert.strictEqual(f.n, 6);
  assert(f.detail && f.detail.sq === "e5" && f.detail.moved && f.detail.piece === "n", "c'est la pièce jouée qui est en prise : " + JSON.stringify(f.detail));
  assert(new Chess(f.fen).turn() === "w" && f.uci === "f3e5", "la position et le coup joué sont ceux de la partie");
  assert(s.acc > 60 && s.acc < 100 && s.elo > 500, "précision et Elo plausibles : " + s.acc + " / " + s.elo);
  // un échange égal n'est PAS une pièce en prise : 1.e4 e5 2.Cf3 Cc6 3.Fc4 Fc5 4.d3 Cf6 5.Fg5 (cloué mais défendu)…
  const eq = C.scan(rec(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "d3", "Nf6", "Bg5", "h6", "Bh4", "d6", "Nc3", "a6", "a3", "Ba7", "h3", "O-O", "O-O", "Be6"], pad([30, 30, 30, 30, 30, 30, 30, 30, -150], 20, -150), { 8: ["mistake", 180, "Nc3"] }, "w"));
  assert.strictEqual(eq.fautes[0].motif, "plan", "échange égal = erreur de plan : " + eq.fautes[0].motif);
}
// 2. prise gagnante manquée : après 1.e4 e5 2.Cf3 Cc6 3.Fc4 Cd4 4.Cxe5 Dg5 5.Cxf7 Dxg2 6.Tf1 Dxe4+ 7.Fe2 Cf3# — ici on juge un coup où la meilleure réponse était une prise
{ const sans = ["e4", "d5", "Nc3", "d4", "Nb1", "e5", "d3", "Bg4", "h3", "Bxd1", "Kxd1", "Nf6", "a3", "Nc6", "a4", "Bb4", "Na3", "O-O", "Nb5", "a6"];
  // indice 8 : h3 (au lieu de Dxg4 : la dame peut prendre le fou g4) — les Blancs ratent une prise gratuite
  const ev = pad([30, 30, 20, 10, -30, -40, -40, -50, -900], sans.length, -900);
  const s = C.scan(rec(sans, ev, { 8: ["blunder", 850, "Qxg4"] }, "w"));
  assert.strictEqual(s.fautes.length, 1); assert.strictEqual(s.fautes[0].motif, "en_prise", "h3 laisse la dame en prise : " + s.fautes[0].motif);
}
{ const sans = ["e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "h6", "h3", "Bh5", "d3", "Nc6", "a3", "Nf6", "Be3", "a6", "Qd2", "b5", "Ba2", "Be7"];
  // indice 9 (Noirs) : … Fh5 est bon ; on déclare que les Blancs au coup 13 (indice 12, a3) ont raté Cxe5!? non : test simple de « prise ratée » sur une prise de fou :
  const ev = pad([30, 30, 30, 30, 40, 40, 40, 60, 60, 60, 60, 60, -250], sans.length, -250);
  const s = C.scan(rec(sans, ev, { 12: ["blunder", 310, "Bxf7+"] }, "w"));
  assert.strictEqual(s.fautes[0].motif, "tactique", "échec manqué = tactique : " + s.fautes[0].motif);
}
// 3. mat manqué et mat non vu
{ const sans = ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"]; // mat du berger ; on remplace le dernier coup par un coup qui rate le mat
  const s2 = ["e4", "e5", "Bc4", "Nc6", "Qh5", "a6", "d3", "Nf6", "Qf3", "d6", "h3", "Be7", "Nc3", "O-O", "Bg5", "h6", "Bh4", "b5", "Bb3", "Bb7"];
  const ev = pad([30, 30, 30, 30, 30, 9998, 120], s2.length, 120);
  const s = C.scan(rec(s2, ev, { 6: ["miss", 1000, "Qxf7#"] }, "w"));
  assert.strictEqual(s.fautes[0].motif, "mat_rate", "mat manqué : " + s.fautes[0].motif); assert.strictEqual(s.fautes[0].bestUci, "h5f7");
  // côté Noirs : … Cf6?? laisse Dxf7#
  const s3 = ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "d3", "g6", "Qf3", "d6", "h3", "Be7", "Nc3", "O-O", "Bg5", "h6", "Bh4", "b5", "Bb3", "Bb7"];
  const ev3 = pad([30, 30, 30, 30, 30, 9999], s3.length, 9999);
  const b = C.scan(rec(s3, ev3, { 5: ["blunder", 1000, "g6"] }, "b"));
  assert.strictEqual(b.fautes[0].motif, "mat_subi", "mat non vu : " + b.fautes[0].motif); assert.strictEqual(b.fautes[0].me, "b");
}
// 4. partie trop courte, camp inconnu, position déjà perdue : rien
{ assert(!C.scan(rec(g1.slice(0, 8), pad([], 8, 20), {}, "w")).ok, "partie trop courte");
  assert(!C.scan(rec(g1.slice(0, 20), pad([], 20, 20), {}, null)).ok, "camp du joueur inconnu");
  const lost = C.scan(rec(g1, pad([], 20, -1200), { 10: ["blunder", 400, "O-O"] }, "w")); assert.strictEqual(lost.fautes.length, 0, "une gaffe dans une position déjà perdue n'est pas un exercice"); }

// 5. diagnostic sur plusieurs parties : fuites classées, gains estimés, phases
{ const mk = (k) => rec(g1, ev1, { 10: ["blunder", 310, "O-O"] }, "w", { t: k * 1000, pgn: "g" + k });
  const scans = [1, 2, 3, 4].map((k) => C.scan(mk(k))); const P = C.profile(scans);
  assert.strictEqual(P.games, 4); assert.strictEqual(P.moves, 40); assert(P.elo > 300 && P.acc > 50);
  assert(P.leaks.length >= 1 && P.leaks[0].count === 4, "fuite regroupée : " + JSON.stringify(P.leaks.map((l) => [l.id, l.count, l.share])));
  assert(P.top.length >= 1 && P.top.length <= 3 && P.top[0].gain >= 10 && P.top[0].gain <= 250, "gain estimé borné : " + P.top[0].gain);
  assert(P.top.map((l) => l.id).includes("en_prise"), "la fuite principale est là"); assert(P.phases.ouverture.n === 40 && P.phases.finale.n === 0);
  assert(new Set(P.top.map((l) => l.id)).size === P.top.length && !(P.top.some((l) => l.id === "en_prise") && P.top.some((l) => l.id === "ouverture")), "pas deux fuites qui disent la même chose : " + P.top.map((l) => l.id));
  assert.strictEqual(P.res.n, 4, "résultats lus");
  // 6. paquet d'exercices + répétition espacée
  let deck = C.merge([], P.fautes, 100, 300); assert.strictEqual(deck.length, 1, "même position dans 4 parties = une seule carte");
  deck = C.merge(deck, P.fautes, 100, 300); assert.strictEqual(deck.length, 1, "pas de doublon");
  const ses = C.session(deck, 100, 8); assert.strictEqual(ses.length, 1); const c = ses[0];
  C.grade(c, true, 100); assert(c.box === 1 && c.due === 101); assert.strictEqual(C.session(deck, 100, 8).length, 0, "plus rien à revoir aujourd'hui");
  C.grade(c, true, 101); assert(c.box === 2 && c.due === 103); C.grade(c, false, 103); assert(c.box === 0 && c.due === 104, "ratée : retour au début, à revoir demain");
  C.grade(c, true, 104); C.grade(c, true, 105); assert.strictEqual(C.mastered(deck), 0); C.grade(c, true, 107); assert.strictEqual(C.mastered(deck), 1, "3 réussites espacées : erreur éliminée");
  assert.strictEqual(C.session(deck, 104, 8, "en_prise").length, 0, "séance ciblée : carte maîtrisée et pas due"); 
}
// 7. plan 30 jours
{ const pl = C.plan({ d: 100, elo: 1200 }, [{ d: 100, n: 8, ok: 6 }, { d: 101, n: 8, ok: 7 }, { d: 103, n: 5, ok: 5 }], 103);
  assert.strictEqual(pl.day, 4); assert.strictEqual(pl.streak, 1); assert(pl.doneToday); assert.strictEqual(pl.goal, 1300); assert.deepStrictEqual(Array.from(pl.days.slice(0, 5)), [2, 2, 1, 2, 0]);
  const p2 = C.plan({ d: 100, elo: 1200 }, [{ d: 100 }, { d: 101 }], 102); assert.strictEqual(p2.streak, 2, "la série tient tant que la séance d'aujourd'hui peut encore être faite"); assert(!p2.doneToday);
  assert.strictEqual(C.plan(null, [], 1), null); assert(C.plan({ d: 100, elo: 900 }, [], 131).over, "plan terminé après 30 jours"); }
// 8. PGN multiples
{ const t = '[Event "A"]\n[White "Nass"]\n[Black "Bob"]\n\n1. e4 e5 2. Nf3 Nc6 1-0\n\n[Event "B"]\n[White "Bob"]\n[Black "nass"]\n\n1. d4 d5 0-1';
  const parts = C.splitPgn(t); assert.strictEqual(parts.length, 2); assert.strictEqual(C.sideOf(parts[0], "nass"), "w"); assert.strictEqual(C.sideOf(parts[1], "NASS"), "b"); assert.strictEqual(C.sideOf(parts[1], "zed"), ""); }
console.log("coach_engine : OK");
