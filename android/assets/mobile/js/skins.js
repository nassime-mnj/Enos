"use strict";
// SKINS DE L'ÉCHIQUIER (1.171) : jeux de pièces PLATS ORIGINAUX (collection DualPulse) + couleurs des cases. Réglage « chess.skin ».
// Pièces : img/skins/<id>/<w|b><k>.webp (256 px), même hauteur et même ligne de base que le jeu d'origine img/chess (vérifié par
// android/tools/skin_kit.py verifier) : changer de skin ne déplace rien. Cases : variables --sq-l / --sq-d posées sur <html>
// (css/chess.css et css/obsidian.css les lisent ; les thèmes de partie E.N.O.S., ETO, GLORIUS… gardent leur propre plateau).
// Plateau dessiné (1.172, plateaux V3 ; skin avec « t ») : img/skins/<id>/plateau.webp (1536 px, grille exacte, a1 foncée : juste dans
// les deux sens) + embleme.webp (centre, opacité déjà intégrée), en fond de .cboard SOUS les surbrillances ; les cases deviennent
// transparentes (--sq-lt / --sq-dt) ; « e » = emblème livré. Réglage « chess.emblem ». 1.173 : Carmin et GLORIUS dessinés (V3.1, assemblés
// par skin_kit.py assembler à partir des atlas de cases de ChatGPT ; cases sources dans android/art/skins/<id>/v31/cases). Masters et cadres : android/art/skins/<id>/v3 (cahier : skin_brief).
// Restent au jeu d'origine : les pièces spéciales des Variantes (e, g, m, s), le 4 joueurs, et les vues dessinées sur canvas (Chess Edit, 5D, brouillard, cortex).
(() => {
  const E = window.ENOS || (window.ENOS = {});
  const LIST = [
    { id: "classic", n: "Classique", s: "Le jeu d'origine, plateau graphite", l: "", d: "" },
    { id: "carmin", n: "E.N.O.S. Carmin", s: "Ivoire et carmin, armure et lauriers", l: "#E4CFBC", d: "#A02E40", t: 1 },
    { id: "glorius", n: "GLORIUS", s: "Ivoire et bronze, frises grecques", l: "#EBD2AF", d: "#77583F", t: 1 },
    { id: "glacier", n: "ETO Glacier", s: "Glace et bleu profond", l: "#CDE3E7", d: "#285773" },
    { id: "signature", n: "Signature", s: "Bois et vagues, pièces classiques", l: "#E3CBAA", d: "#875F49", t: 1, e: 1 },
    // 1.174 : planches concepts (pièces détourées sur fond sombre, plateau provisoire à partir des cases d'exemple, taille native)
    { id: "obsidienne", n: "Obsidian", s: "Pierre de lave et cuivre", l: "#91451F", d: "#372A24", t: 1 },
    { id: "arctique", n: "Arctic", s: "Glace, givre et cristal", l: "#BCCDDA", d: "#1E4C79", t: 1 },
    { id: "jade", n: "Jade Imperial", s: "Jade, or et dragons", l: "#E6C072", d: "#25724B", t: 1 },
    { id: "amethyste", n: "Amethyst", s: "Cristaux violets et argent", l: "#A689BE", d: "#571889", t: 1 },
    // 1.175 : pack Rocket League, PRIVÉ (« p » : offres privées seulement, E.plans.isPrivate() ; jamais dans la version grand public). Pixel art, terrain de foot.
    { id: "rocket", n: "Rocket League", s: "Pixel art, voitures et terrain · privé", l: "#7DAA34", d: "#244F1C", t: 1, p: 1 },
    // 1.176 : pack League of Legends, PRIVÉ aussi. Champions de pierre (bleu = Blancs, rouge = Noirs), terrain d'herbe et de pierre, emblème au centre.
    { id: "lol", n: "League of Legends", s: "Champions, dragons et tours · privé", l: "#8E8474", d: "#50642F", t: 1, p: 1 },
  ];
  // skin privé : visible seulement dans une offre privée (avant le chargement de js/plans.js, au démarrage, on ne tranche pas : apply() est relancé ensuite)
  const ok = (x) => !x.p || !E.plans || !E.plans.isPrivate || E.plans.isPrivate();
  const list = () => LIST.filter(ok);
  const get = (id) => LIST.find((x) => x.id === id && ok(x)) || LIST[0];
  // skin imposé par un thème de partie (pack Rocket League : js/rl.js) ; "" = celui des Réglages
  let forced = "";
  const cur = () => get(forced || (E.settings ? E.settings.get("chess.skin", "classic") : "classic"));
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
    // plateau dessiné : URL ABSOLUE (une url() dans une variable se résout depuis la feuille qui l'utilise, css/)
    const abs = (f) => `url("${new URL(`img/skins/${s.id}/${f}`, location.href).href}")`;
    if (s.t) {
      document.documentElement.dataset.tex = s.id;
      st.setProperty("--sq-tex", abs("plateau.webp"));
      if (!s.e || (E.settings && E.settings.get("chess.emblem", true) === false)) st.removeProperty("--sq-emb"); else st.setProperty("--sq-emb", abs("embleme.webp"));
      st.setProperty("--sq-lt", "transparent"); st.setProperty("--sq-dt", "transparent");
    } else {
      delete document.documentElement.dataset.tex;
      ["--sq-tex", "--sq-emb", "--sq-lt", "--sq-dt"].forEach((v) => st.removeProperty(v));
    }
    // pièces déjà posées (board.js : img.pce[data-p]) : changées sur place, sans reconstruire les plateaux
    document.querySelectorAll("img.pce[data-p]").forEach((n) => { const u = path(n.dataset.p); if (!n.src.endsWith(u)) n.src = u; });
  }
  const force = (id) => { forced = id || ""; apply(); };
  E.skins = { LIST, list, get, cur, path, of, apply, force };
  apply();
  if (E.on) { E.on("settings", (k) => { if (k === "chess.skin" || k === "chess.emblem") apply(); }); E.on("plan", apply); }
  document.addEventListener("DOMContentLoaded", apply);                    // offre connue (js/plans.js chargé après ce fichier)
})();
