"use strict";
// SKINS DE L'ÉCHIQUIER (1.171) : jeux de pièces PLATS ORIGINAUX (collection DualPulse) + couleurs des cases. Réglage « chess.skin ».
// Pièces : img/skins/<id>/<w|b><k>.webp (256 px), même hauteur et même ligne de base que le jeu d'origine img/chess (vérifié par
// android/tools/skin_kit.py verifier) : changer de skin ne déplace rien. Cases : variables --sq-l / --sq-d posées sur <html>
// (css/chess.css et css/obsidian.css les lisent ; les thèmes de partie E.N.O.S., ETO, GLORIUS… gardent leur propre plateau).
// Restent au jeu d'origine : les pièces spéciales des Variantes (e, g, m, s), le 4 joueurs, et les vues dessinées sur canvas (Chess Edit, 5D, brouillard, cortex).
(() => {
  const E = window.ENOS || (window.ENOS = {});
  const LIST = [
    { id: "classic", n: "Classique", s: "Le jeu d'origine, plateau graphite", l: "", d: "" },
    { id: "carmin", n: "E.N.O.S. Carmin", s: "Ivoire, encre et carmin", l: "#E9DFCE", d: "#792C3C" },
    { id: "glorius", n: "GLORIUS", s: "Ivoire, bronze et or", l: "#E4D2AB", d: "#514232" },
    { id: "glacier", n: "ETO Glacier", s: "Glace et bleu profond", l: "#CDE3E7", d: "#285773" },
    { id: "signature", n: "Signature", s: "Bois clair, pièces classiques", l: "#E6CDAA", d: "#936B51" },
  ];
  const get = (id) => LIST.find((x) => x.id === id) || LIST[0];
  const cur = () => get(E.settings ? E.settings.get("chess.skin", "classic") : "classic");
  // chemin RELATIF de l'image d'une pièce (code FEN : majuscule = Blancs), pour le skin courant ou celui demandé
  const path = (p, id) => {
    const s = id ? get(id) : cur(), c = p === p.toUpperCase() ? "w" : "b", k = p.toLowerCase();
    return s.id !== "classic" && "kqrbnp".includes(k) ? `img/skins/${s.id}/${c}${k}.webp` : `img/chess/${c}${k}.png`;
  };
  // même chose à partir de la couleur et de la lettre (« w », « q »)
  const of = (c, k, id) => path(c === "w" ? k.toUpperCase() : k.toLowerCase(), id);
  function apply() {
    const s = cur(), st = document.documentElement.style;
    document.documentElement.dataset.skin = s.id;
    if (s.l) { st.setProperty("--sq-l", s.l); st.setProperty("--sq-d", s.d); } else { st.removeProperty("--sq-l"); st.removeProperty("--sq-d"); }
    // pièces déjà posées (board.js : img.pce[data-p]) : changées sur place, sans reconstruire les plateaux
    document.querySelectorAll("img.pce[data-p]").forEach((n) => { const u = path(n.dataset.p); if (!n.src.endsWith(u)) n.src = u; });
  }
  E.skins = { LIST, get, cur, path, of, apply };
  apply();
  if (E.on) E.on("settings", (k) => { if (k === "chess.skin") apply(); });
})();
