"use strict";
// GLORIUS (1.165) — le commandant. Habillage et effets (le personnage et ses répliques : js/persona_bots.js ; son moteur : js/persona_engine.js, style « glorius »).
//   E.glorius.theme(on)      thème noir et or (css/glorius.css : html.glotheme) + frises grecques animées en haut et en bas de l'écran
//   E.glorius.enter()        entrée en scène (casque, œil gauche qui s'embrase, nom) avec son son d'entrée -> durée en ms (la musique part après)
//   E.glorius.mateFound(n)   il vient de trouver un mat forcé : son « quête accomplie », bannière « MAT EN n », frises qui flamboient
//   E.glorius.strike(sq, k)  frappe d'or sur le plateau (k = cap, check, mate : js/board.js, B.goldFx)
//   E.glorius.checkmate(sq)  il donne le mat : la musique se coupe, jingle, onde d'or, couronne de laurier
// Sons fournis par le propriétaire (audio/glorius/ : entree, mat_force, mat ; ost = « Thermopylae »), usage perso : à remplacer avant toute diffusion publique.
// Aucune référence religieuse : un chef de guerre, un casque, de l'or, des lauriers de victoire.
(() => {
  const E = (window.ENOS = window.ENOS || {}), G = (E.glorius = {});
  const base = () => E.assetBase || "";
  const soundOn = () => !E.settings || E.settings.get("chess.sound", true) !== false;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = {};
  /** joue un son de GLORIUS (un seul exemplaire de chaque à la fois) */
  G.sound = (name, vol) => {
    if (!soundOn()) return null;
    try {
      if (last[name]) { last[name].pause(); }
      const a = new Audio(base() + "audio/glorius/" + name + ".mp3"); a.volume = vol == null ? 0.9 : vol; last[name] = a;
      const p = a.play(); if (p && p.catch) p.catch(() => {});
      return a;
    } catch (e) { return null; }
  };
  G.stopSounds = () => { Object.values(last).forEach((a) => { try { a.pause(); } catch (e) { /* rien */ } }); last = {}; };

  // ------------------------------------------------------------------ thème : classe sur <html> + deux frises grecques fixes (le reflet qui court dessus = transformation, sans repeint)
  const frz = [];
  G.theme = (on) => {
    const H = document.documentElement;
    if (on) {
      H.classList.add("glotheme");
      if (!frz.length) ["top", "bot"].forEach((k) => { const d = document.createElement("div"); d.className = "glo-frz " + k; d.innerHTML = "<i></i>"; document.body.appendChild(d); frz.push(d); });
    } else {
      H.classList.remove("glotheme", "glo-flash");
      frz.splice(0).forEach((d) => d.remove());
      document.querySelectorAll(".glo-entry,.glo-mate,.glo-win").forEach((x) => x.remove());
    }
  };
  const flash = (ms) => { const H = document.documentElement; H.classList.remove("glo-flash"); void H.offsetWidth; H.classList.add("glo-flash"); clearTimeout(G._fl); G._fl = setTimeout(() => H.classList.remove("glo-flash"), ms || 1600); };

  // ------------------------------------------------------------------ entrée en scène (accordée au son d'entrée : 5,3 s)
  const ENTRY_MS = 5200;
  const embers = (n, cls) => Array.from({ length: n }, (_, i) => `<i class="${cls}" style="--x:${(Math.random() * 100).toFixed(1)}%;--d:${(Math.random() * 2.4).toFixed(2)}s;--t:${(2.6 + Math.random() * 2.2).toFixed(2)}s;--s:${(2 + Math.random() * 4).toFixed(1)}px;--dx:${(Math.random() * 60 - 30).toFixed(0)}px"></i>`).join("");
  G.enter = () => {
    G.sound("entree", 1);
    if (reduced()) return 600;
    document.querySelectorAll(".glo-entry").forEach((x) => x.remove());
    const ov = document.createElement("div");
    ov.className = "glo-entry";
    ov.innerHTML = `<div class="ge-band top"></div><div class="ge-band bot"></div><div class="ge-rays"></div>
      <div class="ge-helm"><img src="${base()}img/glorius/helm.webp" alt=""><i class="ge-sweep" style="--helm:url('${base()}img/glorius/helm.webp')"></i><i class="ge-eye"><b></b></i></div>
      <div class="ge-name"><b>GLORIUS</b><small>Le commandant</small></div>${embers(26, "ge-em")}`;
    ov.onclick = () => { ov.classList.add("out"); setTimeout(() => ov.remove(), 500); };
    document.body.appendChild(ov);
    setTimeout(() => { if (ov.isConnected) { ov.classList.add("out"); setTimeout(() => ov.remove(), 600); } }, ENTRY_MS - 600);
    return ENTRY_MS;
  };

  // ------------------------------------------------------------------ mat forcé trouvé
  G.mateFound = (n) => {
    G.sound("mat_force", 0.95);
    flash(2200);
    document.querySelectorAll(".pv-glorius").forEach((el) => { el.classList.remove("flare"); void el.offsetWidth; el.classList.add("flare"); setTimeout(() => el.classList.remove("flare"), 2600); });
    // le plateau VISIBLE (le PC monte plusieurs modules) ; la bannière est centrée sur LUI, pas sur la carte (sur PC la carte fait plus que l'écran)
    const host = [...document.querySelectorAll("#df-board")].find((e) => e.offsetParent) || document.getElementById("df-board"), box = host && host.parentElement;
    if (!box) return;
    box.querySelectorAll(".glo-mate").forEach((x) => x.remove());
    const b = document.createElement("div");
    b.className = "glo-mate";
    const word = `MAT EN ${+n || "?"}`;
    b.innerHTML = `<i class="gm-band"></i><i class="gm-line t"></i><i class="gm-line b"></i>${laurel("l")}<div class="gm-txt"><small>Mat forcé</small><b data-t="${word}">${[...word].map((c, i) => `<span style="--i:${i}">${c === " " ? "&nbsp;" : c}</span>`).join("")}</b></div>${laurel("r")}`;
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    b.style.left = host.offsetLeft + host.offsetWidth / 2 + "px";
    b.style.top = host.offsetTop + host.offsetHeight * 0.42 + "px";
    box.appendChild(b);
    const hold = reduced() ? 1800 : 2700;
    setTimeout(() => b.classList.add("out"), hold); setTimeout(() => b.remove(), hold + 750);
  };

  // ------------------------------------------------------------------ frappes sur le plateau
  G.strike = (sq, kind) => { const el = document.getElementById("df-board"); if (el && sq && E.board && E.board.goldFx) E.board.goldFx(el, sq, kind || "cap"); };

  // ------------------------------------------------------------------ le mat : jingle, onde d'or, couronne de laurier et nom
  G.checkmate = (sq) => {
    if (E.raphFish) E.raphFish(false);
    if (E.chessOst) E.chessOst.stop();
    G.sound("mat", 1);
    G.strike(sq, "mate");
    flash(3000);
    if (reduced()) return;
    setTimeout(() => {
      document.querySelectorAll(".glo-win").forEach((x) => x.remove());
      const ov = document.createElement("div");
      ov.className = "glo-win";
      ov.innerHTML = `<div class="gw-crown"><svg viewBox="0 0 120 120">${wreath()}</svg><img src="${base()}img/glorius/helm.webp" alt=""><i class="ge-eye"><b></b></i></div>
        <div class="ge-name"><b>GLORIUS</b><small>Échec et mat</small></div>${embers(34, "gw-au")}`;
      ov.onclick = () => { ov.classList.add("out"); setTimeout(() => ov.remove(), 500); };
      document.body.appendChild(ov);
      setTimeout(() => { if (ov.isConnected) { ov.classList.add("out"); setTimeout(() => ov.remove(), 700); } }, 6200);
    }, 650);
  };

  // ------------------------------------------------------------------ dessins : branche de laurier, couronne
  function laurel(side) {
    const leaves = Array.from({ length: 6 }, (_, i) => { const y = 34 - i * 5.2, x = 10 + Math.sin(i / 2) * 3; return `<ellipse style="--i:${i}" cx="${x - 4}" cy="${y}" rx="5" ry="2" transform="rotate(-35 ${x - 4} ${y})"/><ellipse style="--i:${i}" cx="${x + 4}" cy="${y - 2}" rx="5" ry="2" transform="rotate(35 ${x + 4} ${y - 2})"/>`; }).join("");
    return `<svg class="gm-laurel ${side}" viewBox="0 0 22 40"><path d="M11 39 Q8 20 12 2" fill="none" stroke="currentColor" stroke-width="1.3"/>${leaves}</svg>`;
  }
  function wreath() {
    let out = "";
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const a = (110 + i * 11) * Math.PI / 180; pts.push([60 - side * Math.cos(a) * 50, 64 + Math.sin(a) * 50]); }   // du bas vers le haut, de chaque côté du casque
      out += `<path class="br" d="M${pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L")}"/>`;
      for (let i = 0; i < 12; i++) {
        const [x, y] = pts[i], [x2, y2] = pts[i + 1], ang = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI;               // la branche monte : les feuilles partent vers l'avant, de part et d'autre
        for (const k of [-34, 34]) out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(ang + k).toFixed(0)})"><ellipse class="lf" style="--i:${i}" cx="5.5" cy="0" rx="5.5" ry="2.1"/></g>`;
      }
    }
    return out;
  }
  G._wreath = wreath;
})();
