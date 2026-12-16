"use strict";
// SKIN DE L'ÉCHIQUIER dans la fenêtre principale (partie contre E.N.O.S., mise en condition, historique) : même choix que la page Échecs (static/learn/pc_skins.js),
// transmis par localStorage « enos.skin.pc » ; un changement fait dans la page Échecs (iframe) s'applique tout de suite (événement « storage »).
// Pièces et plateaux : /static/learn/img/skins/<id>/. Cases : variables --cs-l / --cs-d lues par chess_ui.css. Les thèmes et sons des packs restent dans l'Arène.
(() => {
  const KEY = "enos.skin.pc", BASE = "/static/learn/img/skins/";
  const css = document.createElement("style"); css.id = "cs-skin"; document.head.appendChild(css);
  const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v || "") ? v : "");
  function apply() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { /* stockage illisible : jeu d'origine */ }
    const ok = (v) => /^[a-z0-9_]{1,30}$/.test(v || "");
    if (!s || !ok(s.id)) { css.textContent = ""; return; }
    const pid = ok(s.p) ? s.p : s.id;                                           // 1.178 : pièces choisies à part du plateau
    const l = hex(s.l), d = hex(s.d), dir = BASE + s.id + "/";
    const pcs = pid === "classic" ? "" : ["w", "b"].flatMap((c) => [..."kqrbnp"].map((k) => `html .cs-p[data-k=${c}${k}]{background-image:url(${BASE}${pid}/${c}${k}.webp)}`)).join("\n");
    const tex = s.t ? `#cs.cs-x :is(#cs-board,#cs-hboard){background:${s.e ? `url(${dir}embleme.webp) center/50% 50% no-repeat,` : ""}url(${dir}plateau.webp) 0 0/100% 100% no-repeat,${d}}
#cs.cs-x{--cs-l:transparent;--cs-d:transparent}
#cs.cs-x .cs-sq .co{opacity:1;text-shadow:0 0 2px ${d},0 0 4px ${d}}#cs.cs-x .cs-sq.l .co{text-shadow:0 0 2px ${l},0 0 4px ${l}}` : l && d ? `#cs.cs-x{--cs-l:${l};--cs-d:${d}}` : "";
    css.textContent = `${pcs}\n${tex}\n${l && d ? `#cs.cs-x{--cs-tl:${l};--cs-td:${d}}` : ""}`;
  }
  addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) apply(); });
  apply();
})();
