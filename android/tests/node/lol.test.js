// Pack League of Legends (js/lol.js) : annonces des prises (logique pure E.lol.kill) — first blood, séries du joueur et de l'adversaire,
// legendary kill (pièce plus chère que celle qui prend), « un allié a été tué », remise à zéro d'une série par un coup sans prise.
"use strict";
const path = require("path"), M = path.join(__dirname, "../../assets/mobile/js/");
global.window = { ENOS: {} };
require(M + "lol.js");
const L = window.ENOS.lol;
let ok = 0, bad = 0; const check = (c, m) => { if (c) ok++; else { bad++; console.log("ÉCHEC", m); } };
// suite de coups [camp, pièce qui joue, pièce prise] ; le joueur a les Blancs
const run = (moves, me = "w") => { const st = L.newState(); return moves.map(([col, piece, cap]) => L.kill(st, { col, me, piece, captured: cap || "" })); };

let r = run([["w", "p", ""], ["b", "p", ""], ["w", "n", "p"]]);
check(r[2] === "first_blood", "première prise de la partie = first blood : " + r);
r = run([["w", "p", ""], ["b", "n", "p"]]);
check(r[1] === "first_blood", "first blood aussi quand l'adversaire prend le premier : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "b", "p"], ["b", "p", ""], ["w", "q", "p"], ["b", "p", ""], ["w", "q", "p"], ["b", "p", ""], ["w", "q", "p"], ["b", "p", ""], ["w", "q", "p"]]);
check(JSON.stringify(r.filter((x, i) => i % 2 === 0)) === JSON.stringify(["first_blood", "double", "triple", "quadra", "penta", "penta"]), "série du joueur : " + r);
r = run([["w", "n", "p"], ["b", "q", "p"], ["w", "p", ""], ["b", "q", "p"], ["w", "p", ""], ["b", "q", "p"], ["w", "p", ""], ["b", "q", "p"], ["w", "p", ""], ["b", "q", "p"]]);
check(JSON.stringify(r.filter((x, i) => i % 2 === 1)) === JSON.stringify(["ally_slain", "e_double", "e_triple", "e_quadra", "e_penta"]), "série de l'adversaire (« enemy ») : " + r);
r = run([["w", "n", "p"], ["b", "p", "n"], ["w", "p", ""], ["b", "q", "p"]]);
check(r[1] === "ally_slain" && r[3] === "e_double", "l'adversaire qui prend deux coups de suite = enemy double kill, même si j'ai joué entre-temps : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "n", "r"]]);
check(r[2] === "legendary", "cavalier qui prend une tour = legendary kill : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "p", "q"]]);
check(r[2] === "legendary", "pion qui prend la dame = legendary kill (passe avant le double kill) : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "b", "n"]]);
check(r[2] === "double", "fou qui prend un cavalier (même valeur) = pas legendary : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "p", ""], ["b", "p", ""], ["w", "k", "p"]]);
check(r[4] === "", "roi qui prend un pion = rien de spécial : " + r);
r = run([["w", "n", "p"], ["b", "p", ""], ["w", "p", ""], ["b", "p", ""], ["w", "k", "r"]]);
check(r[4] === "legendary", "roi qui prend une tour = legendary kill : " + r);
r = run([["w", "p", "p"], ["b", "n", "r"]]);
check(r[1] === "ally_slain", "pas de legendary pour l'adversaire (annonce réservée au joueur) : " + r);
r = run([["b", "n", "p"], ["w", "p", ""], ["b", "n", "r"]], "b");
check(r[0] === "first_blood" && r[2] === "legendary", "joueur avec les Noirs : " + r);
check(Object.keys(L.LABEL).length === 11 && ["first_blood", "legendary", "double", "e_penta", "ally_slain"].every((k) => L.LABEL[k]), "un bandeau pour chaque annonce");
console.log(`lol : ${ok} OK, ${bad} échec(s)`);
process.exit(bad ? 1 : 0);
