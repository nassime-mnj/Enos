"use strict";
// ENYX (1.178) : la monnaie d'E.N.O.S. — gagnée en jouant (échecs et autres jeux), dépensée à la boutique (js/m_shop.js). Tout est LOCAL (réglage « eco ») ; aucun argent réel.
//   E.eco.NAME                  nom affiché (une seule constante à changer)
//   E.eco.coin(px)              icône (img/eco/enyx.webp, dessin plat)     E.eco.fmt(n)  « 1 240 »
//   E.eco.bal() / add(n, why)   solde / crédit (bulle « +160 » si le gain vient d'une partie)
//   E.eco.owned(id) / buy(id)   thèmes possédés / achat -> "" ou la raison du refus
//   E.eco.price(id) / rarity(id)
//   E.eco.chess(r) / game(r)    fin de partie : { res: "win" | "draw" | "lose", moves, mate, brill } / { won, ms }
//   E.eco.canGive() / give(n)   Espace CEO et Dev seulement
(() => {
  const E = (window.ENOS = window.ENOS || {}), C = (E.eco = {});
  C.NAME = "Enyx";
  const fmt = (C.fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " "));
  C.coin = (px) => `<img class="enyx" src="${E.assetBase || ""}img/eco/enyx.webp" alt="${C.NAME}"${px ? ` style="width:${px}px;height:${px}px"` : ""} draggable="false">`;

  // ------------------------------------------------------------------ catalogue : rareté et prix de chaque thème (js/skins.js)
  // barème voulu par le propriétaire : environ 4 parties d'échecs = un thème commun (4 défaites suffisent) ; le légendaire se mérite
  C.RAR = { base: { n: "De base", c: "#8d8d97", p: 0 }, commun: { n: "Commun", c: "#9fb0bd", p: 400 }, rare: { n: "Rare", c: "#2f8fff", p: 800 }, epique: { n: "Épique", c: "#ff6a1a", p: 1400 }, legendaire: { n: "Légendaire", c: "#ff2148", p: 2400 } };
  const OF = { classic: "base", glacier: "commun", signature: "commun", obsidienne: "rare", arctique: "rare", amethyste: "epique", jade: "epique", carmin: "epique", glorius: "legendaire", rocket: "legendaire", lol: "legendaire" };
  C.rarityId = (id) => OF[id] || "rare";
  C.rarity = (id) => C.RAR[C.rarityId(id)];
  C.price = (id) => C.rarity(id).p;

  // ------------------------------------------------------------------ portefeuille
  const start = () => {                                                        // première ouverture : le thème déjà choisi reste acquis
    const k = (x) => (E.settings ? E.settings.get(x, "") : ""); return { b: 0, own: ["classic", k("chess.skin"), k("chess.board"), k("chess.pieces")].filter((x, i, a) => x && a.indexOf(x) === i), log: [] };
  };
  const read = () => { const w = E.settings.get("eco", null); if (w && Array.isArray(w.own)) return w; const n = start(); E.settings.set("eco", n); return n; };
  const write = (w) => { E.settings.set("eco", w); E.emit("eco", w.b); };
  C.bal = () => read().b;
  C.log = () => read().log.slice();
  C.add = (n, why) => { n = Math.round(n); if (!n) return 0; const w = read(); w.b = Math.max(0, w.b + n); w.log.unshift([Date.now(), n, why || ""]); w.log.length = Math.min(w.log.length, 40); write(w); return n; };
  C.owned = (id) => read().own.includes(id);
  C.buy = (id) => {
    const w = read(), p = C.price(id);
    if (!E.skins.list().some((s) => s.id === id)) return "indisponible";
    if (w.own.includes(id)) return "déjà à toi";
    if (w.b < p) return "solde";
    w.b -= p; w.own.push(id); w.log.unshift([Date.now(), -p, E.skins.get(id).n]); w.log.length = Math.min(w.log.length, 40); write(w); return "";
  };

  // ------------------------------------------------------------------ gains
  C.GAIN = { win: 160, draw: 120, lose: 100, brill: 10, gameWin: 60, game: 30 };
  /** gain d'une partie d'échecs (logique pure) : il faut l'avoir jouée (10 coups), sinon seul un mat donné compte, à moitié */
  C.chessGain = (r) => { const base = C.GAIN[r.res] || 0; if (!base) return 0; if ((r.moves || 0) < 10) return r.res === "win" && r.mate ? base / 2 : 0; return base + Math.min(3, r.brill || 0) * C.GAIN.brill; };
  const WORD = { win: "Victoire", draw: "Nulle", lose: "Défaite" };
  C.chess = (r) => { const n = C.chessGain(r); if (n) { C.add(n, "Échecs · " + WORD[r.res].toLowerCase()); if (!r.quiet) C.pop(n, WORD[r.res]); } return n; };
  /** autres jeux : une vraie partie (45 s au moins) contre des bots ou à plusieurs */
  C.game = (r) => { if ((r.ms || 0) < 45000) return 0; const n = r.won ? C.GAIN.gameWin : C.GAIN.game; C.add(n, r.name || "Jeu"); C.pop(n, r.name || "Partie terminée"); return n; };

  let popT = 0;
  C.pop = (n, txt) => {
    document.querySelectorAll(".eco-pop").forEach((x) => x.remove()); clearTimeout(popT);
    const d = document.createElement("div"); d.className = "eco-pop"; d.setAttribute("role", "status");
    d.innerHTML = `${C.coin(30)}<b>+${fmt(n)}</b><span>${E.esc(txt || "")}</span>`;
    document.body.appendChild(d); popT = setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 350); }, 3200);
  };

  // ------------------------------------------------------------------ don à soi-même : Espace CEO / Dev
  let pcRole = "";
  C.canGive = () => { const P = E.plans; if (P && P.current) return P.ceoSpace() || P.current() === "enos_dev"; return pcRole === "ceo" || pcRole === "dev"; };
  C.give = (n) => { n = Math.floor(+n); if (!C.canGive() || !(n > 0) || n > 1e6) return 0; return C.add(n, "Give"); };
  C.giveHtml = () => `<div class="eco-give"><div class="eco-give-b">${[500, 2500, 10000].map((n) => `<button type="button" class="btn" data-give="${n}">+${fmt(n)}</button>`).join("")}</div>
      <div class="r"><input type="number" inputmode="numeric" min="1" max="1000000" placeholder="Montant libre" aria-label="Montant à te donner"><button type="button" class="btn pri" data-give="x">ME DONNER</button></div></div>`;
  C.giveWire = (el, after) => el.querySelectorAll("[data-give]").forEach((b) => (b.onclick = () => {
    const i = el.querySelector(".eco-give input"), n = C.give(b.dataset.give === "x" ? i.value : b.dataset.give);
    if (!n) return E.ui.toast("Montant entre 1 et 1 000 000", "err"); i.value = ""; C.pop(n, "Give"); if (after) after();
  }));
  /** PC : rôle du profil actif (l'interface est servie par E.N.O.S.) */
  const par = (() => { try { return window.parent !== window && window.parent.fetch ? window.parent : null; } catch (e) { return null; } })();          // page Échecs dans l'interface du PC seulement
  if (par && document.getElementById("topbar")) par.fetch("/api/role").then((r) => (r.ok ? r.json() : {})).then((j) => { pcRole = j.role || ""; E.emit("eco", C.bal()); }).catch(() => {});

  // ------------------------------------------------------------------ PC : parties de la fenêtre principale (static/defi.js), créditées ici
  const PEND = "enos.eco.pending";
  const drain = () => { let l = []; try { l = JSON.parse(localStorage.getItem(PEND) || "[]"); localStorage.removeItem(PEND); } catch (e) { return; } if (Array.isArray(l)) l.slice(0, 20).forEach((r) => C.chess(r)); };
  addEventListener("storage", (e) => { if (e.key === PEND && e.newValue) drain(); });
  document.addEventListener("DOMContentLoaded", () => { read(); drain(); });
})();
