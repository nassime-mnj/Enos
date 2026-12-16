"use strict";
// PACK ROCKET LEAGUE (1.175) — PRIVÉ : l'application du propriétaire et de ses amis seulement (E.plans.isPrivate()), jamais la version grand public.
// Sons fournis par le propriétaire (audio/rl/, usage perso : à retirer avant toute diffusion), retouchés (volume, fondu, réverbération) ;
// visuels tirés de sa planche pixel art (img/rl/ : stade, logo ; pièces et terrain = skin « rocket », js/skins.js).
//   E.rl.allowed()          le pack est-il disponible (offre privée) ?
//   E.rl.theme(on)          thème « stade » (css/rl.css : html.rltheme), skin Rocket League imposé pendant la partie, puis rendu
//   E.rl.kickoff()          compte à rebours 3-2-1-GO (son + chiffres calés sur les bips) -> Promise résolue au « GO » (seulement si le joueur a les Blancs : m_defis.js)
//   E.rl.goal(c)            échec et mat : « GOAL! » (son renforcé), puis la musique de victoire (sa coupure finale est cachée par un fondu réverbéré)
//   E.rl.brilliant()        coup brillant : « This is Rocket League » avec écho et réverbération
//   E.rl.save(name)         le roi sort d'un échec : « What a save! » (bulle de discussion rapide)
//   E.rl.stop()             coupe tout (sortie de partie)
(() => {
  const E = (window.ENOS = window.ENOS || {}), R = (E.rl = {});
  const base = () => E.assetBase || "";
  const soundOn = () => !E.settings || E.settings.get("chess.sound", true) !== false;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  R.allowed = () => !!(E.plans && E.plans.isPrivate && E.plans.isPrivate());
  // durées des fichiers (ms) : le « GO » du compte à rebours tombe à 4 s, le but s'éteint vers 5 s
  R.T = { beep: [1000, 2000, 3000], go: 4000, goalEnd: 4900 };

  let playing = {}, timers = [], played = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  /** joue un son du pack (un seul exemplaire de chaque à la fois) */
  R.sound = (name, vol) => {
    played.push(name);
    if (!soundOn()) return null;
    try {
      if (playing[name]) playing[name].pause();
      const a = new Audio(base() + "audio/rl/" + name + ".mp3"); a.volume = vol == null ? 1 : vol; playing[name] = a;
      const p = a.play(); if (p && p.catch) p.catch(() => {});
      return a;
    } catch (e) { return null; }
  };
  R.played = () => played.slice();                                             // pour les tests : sons demandés, dans l'ordre
  R.stop = () => {
    timers.splice(0).forEach(clearTimeout);
    Object.values(playing).forEach((a) => { try { a.pause(); } catch (e) { /* rien */ } }); playing = {};
    document.querySelectorAll(".rl-fx").forEach((x) => x.remove());
  };

  const host = () => [...document.querySelectorAll("#df-board")].find((e) => e.offsetParent) || document.getElementById("df-board");
  /** élément d'effet posé au-dessus de la page (ne capte aucun toucher) */
  const fx = (cls, html, ms) => {
    const d = document.createElement("div"); d.className = "rl-fx " + cls; d.innerHTML = html; document.body.appendChild(d);
    if (ms) later(() => { d.classList.add("out"); later(() => d.remove(), 450); }, ms);
    return d;
  };
  const boardBox = (d) => { const b = host(); if (!b) return; const r = b.getBoundingClientRect(); Object.assign(d.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); };

  // ------------------------------------------------------------------ thème : stade derrière la page (css/rl.css), skin imposé le temps de la partie
  R.theme = (on) => {
    const H = document.documentElement;
    if (on && R.allowed()) {
      H.classList.add("rltheme");
      if (E.skins && E.skins.force) E.skins.force("rocket");
    } else {
      H.classList.remove("rltheme");
      if (E.skins && E.skins.force) E.skins.force("");
      R.stop();
    }
  };

  // ------------------------------------------------------------------ coup d'envoi : 3, 2, 1, GO (calé sur les bips du fichier)
  R.kickoff = () => new Promise((res) => {
    R.sound("countdown", 0.95);
    const ov = fx("rl-kick", `<img class="rl-logo" src="${base()}img/rl/logo.webp" alt=""><b class="rl-n">PRÊT ?</b>`);
    const n = ov.querySelector(".rl-n"), show = (t, cls) => { n.textContent = t; n.className = "rl-n " + (cls || ""); if (!reduced()) { n.style.animation = "none"; void n.offsetWidth; n.style.animation = ""; } };
    R.T.beep.forEach((ms, i) => later(() => show(String(3 - i)), ms));
    later(() => { show("GO!", "go"); ov.classList.add("goes"); res(); }, R.T.go);
    later(() => { ov.classList.add("out"); later(() => ov.remove(), 450); }, R.T.go + 900);
  });

  // ------------------------------------------------------------------ but (échec et mat) puis victoire
  R.goal = (c) => {
    R.sound("but", 1);
    if (E.raphFish) E.raphFish(false);                                         // la foule du stade laisse la place au but
    const team = c === "b" ? "orange" : "blue";
    const bits = reduced() ? "" : Array.from({ length: 28 }, (_, i) => `<i style="--a:${(i * 360 / 28 + Math.random() * 8).toFixed(0)}deg;--r:${(38 + Math.random() * 30).toFixed(0)}vmin;--d:${(Math.random() * 0.25).toFixed(2)}s"></i>`).join("");
    const ov = fx("rl-goal " + team, `<div class="rl-burst">${bits}</div><b class="rl-big">GOAL!</b><small>${c === "b" ? "Les Noirs" : "Les Blancs"} marquent · échec et mat</small>`, 3600);
    boardBox(ov);
    later(() => {
      R.sound("victoire", 0.9);
      fx("rl-win " + team, `<b>VICTOIRE</b><small>${c === "b" ? "Équipe orange" : "Équipe bleue"}</small>`, 4200);
    }, R.T.goalEnd);
  };

  // ------------------------------------------------------------------ coup brillant
  R.brilliant = () => {
    R.sound("brillant", 1);
    if (reduced()) return;
    const ov = fx("rl-boost", `<i></i><i></i><i></i><b>BRILLANT</b>`, 1800);
    boardBox(ov);
  };

  // ------------------------------------------------------------------ sortie d'échec : discussion rapide « What a save! »
  R.save = (name) => {
    R.sound("sauvetage", 1);
    document.querySelectorAll(".rl-qc").forEach((x) => x.remove());
    const ov = fx("rl-qc", `<span>${String(name || "").replace(/[<>&"]/g, "")}</span><b>What a save!</b>`, 2400);
    const b = host(); if (b) { const r = b.getBoundingClientRect(); ov.style.left = r.left + 8 + "px"; ov.style.top = r.top + 8 + "px"; }
  };
})();
