"use strict";
// ÉCHIQUIER (PC) : boutons de la barre du haut (solde, Thème) et passerelle vers la fenêtre principale. Le choix lui-même est l'écran « Thème » partagé avec le téléphone (m_theme.js, 1.178).
// La partie contre E.N.O.S. vit dans la fenêtre principale : plateau et pièces lui sont transmis par localStorage « enos.skin.pc » (lu par static/chess_skin.js).
(() => {
  const E = window.ENOS;
  function share() {
    const s = E.skins.cur();
    E.ls.set("enos.skin.pc", JSON.stringify({ id: s.id, p: E.skins.pieces().id, l: s.l, d: s.d, t: s.t || 0, e: s.e && E.settings.get("chess.emblem", true) !== false ? 1 : 0 }));
  }
  E.on("settings", (k) => { if (/^chess\.(skin|board|pieces|emblem)$/.test(k)) share(); });
  share();
  const b = document.getElementById("top-skin"), w = document.getElementById("top-eco");
  if (b) { b.onclick = () => E.suite.open("chesstheme"); b.querySelector(".tk-i").outerHTML = E.hubIcon("palette"); }
  if (w) { const paint = () => { w.innerHTML = E.eco.coin(24) + `<b>${E.eco.fmt(E.eco.bal())}</b>`; }; w.onclick = () => E.suite.open("shop"); E.on("eco", paint); paint(); }
})();
