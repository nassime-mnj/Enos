"use strict";
// PACK ROCKET LEAGUE (1.175) — PRIVÉ : l'application du propriétaire et de ses amis seulement (E.plans.isPrivate()), jamais la version grand public.
// Sons fournis par le propriétaire (audio/rl/, usage perso : à retirer avant toute diffusion), retouchés (volume, fondu, réverbération) ;
// visuels tirés de sa planche pixel art (img/rl/ : stade, logo ; pièces et terrain = skin « rocket », js/skins.js).
//   E.rl.allowed()          le pack est-il disponible (offre privée) ?
// 1.177 : le pack est LIÉ AU SKIN « rocket » (Réglages › Échiquier) — choisir le skin = son thème et ses sons, en plus de la musique choisie
// (jamais classé « musique »). Deux interrupteurs : « pack.theme » (stade, effets à l'écran) et « pack.sound » (sons du jeu, foule, gazon, touches de balle).
//   E.rl.active()           skin Rocket League en place (et pack disponible) ?   E.rl.look() / E.rl.snd() : thème / sons activés ?
//   E.rl.theme(on)          thème « stade » (css/rl.css : html.rltheme) si « pack.theme »
//   E.rl.crowd(on)          foule du stade en boucle (canal à part : la musique choisie continue)
//   E.rl.hit(captured)      une prise = une touche de balle (dame prise : démolition ; tour : frappe puissante)   E.rl.castle() : roque = boost
//   E.rl.kickoff()          compte à rebours 3-2-1-GO (son + chiffres calés sur les bips) -> Promise résolue au « GO » (seulement si le joueur a les Blancs : m_defis.js)
//   E.rl.goal(c, mine)      échec et mat : « GOAL! » (son renforcé), puis VICTOIRE (musique) si le but est le nôtre (camp du bas), sinon DÉFAITE
//   E.rl.brilliant()        coup brillant : « This is Rocket League » avec écho et réverbération
//   E.rl.save(name)         le roi sort d'un échec : « What a save! » (bulle de discussion rapide)
//   E.rl.stop()             coupe tout (sortie de partie)
(() => {
  const E = (window.ENOS = window.ENOS || {}), R = (E.rl = {});
  const base = () => E.assetBase || "";
  const setting = (k, d) => (E.settings ? E.settings.get(k, d) : d);
  const soundOn = () => setting("chess.sound", true) !== false && setting("pack.sound", true) !== false;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  R.allowed = () => !!(E.plans && E.plans.isPrivate && E.plans.isPrivate());
  R.active = () => R.allowed() && !!(E.skins && E.skins.cur && E.skins.cur().id === "rocket");
  R.look = () => setting("pack.theme", true) !== false;
  R.snd = () => setting("pack.sound", true) !== false;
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
    Object.values(playing).forEach((a) => { try { a.pause(); } catch (e) { /* rien */ } }); playing = {}; R.crowd(false);
    document.querySelectorAll(".rl-fx").forEach((x) => x.remove());
  };

  const host = () => [...document.querySelectorAll("#df-board")].find((e) => e.offsetParent) || document.getElementById("df-board");
  /** élément d'effet posé au-dessus de la page (ne capte aucun toucher) */
  const fx = (cls, html, ms) => {
    if (!R.look()) { const d = document.createElement("div"); d.innerHTML = html; return d; }   // thème coupé : effets invisibles (rien n'est posé sur la page)
    const d = document.createElement("div"); d.className = "rl-fx " + cls; d.innerHTML = html; document.body.appendChild(d);
    if (ms) later(() => { d.classList.add("out"); later(() => d.remove(), 450); }, ms);
    return d;
  };
  const boardBox = (d) => { const b = host(); if (!b) return; const r = b.getBoundingClientRect(); Object.assign(d.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); };

  // ------------------------------------------------------------------ thème : stade derrière la page (css/rl.css) ; le skin, lui, est celui choisi dans les Réglages
  R.theme = (on) => {
    const H = document.documentElement;
    if (on && R.allowed() && R.look()) H.classList.add("rltheme");
    else { H.classList.remove("rltheme"); if (!on) R.stop(); }
  };
  // ------------------------------------------------------------------ foule du stade : son propre canal (HTMLAudio en boucle), indépendant de la musique de la partie
  let crowdA = null;
  R.crowd = (on) => {
    if (!on) { const a = crowdA; crowdA = null; if (!a) return; let v = a.volume; const iv = setInterval(() => { v -= 0.03; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 60); return; }
    played.push("foule");
    if (crowdA || !soundOn()) return;
    try { const a = (crowdA = new Audio(base() + "audio/games/flick/amb_1.ogg")); a.loop = true; a.volume = 0; const p = a.play(); if (p && p.catch) p.catch(() => {});
      let v = 0; const iv = setInterval(() => { v += 0.02; if (v >= 0.16 || crowdA !== a) { clearInterval(iv); if (crowdA === a) a.volume = 0.16; } else a.volume = v; }, 80); } catch (e) { /* audio indisponible */ }
  };
  // ------------------------------------------------------------------ sons du terrain (compilation fournie par le propriétaire, 1.177) : chaque prise est une touche de balle
  let lastHit = 0;
  R.hit = (captured) => {
    const c = String(captured || "").toLowerCase();
    if (c === "q") return R.sound("demolition", 0.75);                              // la dame tombe : démolition
    if (c === "r") return R.sound("tir", 0.7);                                      // une tour : frappe puissante
    let k; do { k = 1 + Math.floor(Math.random() * 6); } while (k === lastHit); lastHit = k;
    return R.sound("touche_" + k, 0.62);
  };
  R.castle = () => R.sound("boost", 0.55);

  // ------------------------------------------------------------------ coup d'envoi : 3, 2, 1, GO (calé sur les bips du fichier)
  // 1.178 : dessin vectoriel et vrai lettrage (Inter 900), tout construit une fois ; les @keyframes ne touchent qu'à transform et opacity (css/rl.css)
  const word = (t) => `<b class="rw" aria-label="${t}">${[...t].map((c, i) => `<s style="--i:${i}">${c}</s>`).join("")}</b>`;
  const hex = (x, y, r) => "M" + Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return (x + Math.cos(a) * r).toFixed(1) + " " + (y + Math.sin(a) * r).toFixed(1); }).join("L") + "Z";
  const hexes = (r1, r2) => hex(100, 100, r1) + [30, 90, 150, 210, 270, 330].map((d) => hex(100 + Math.cos(d * Math.PI / 180) * 68, 100 + Math.sin(d * Math.PI / 180) * 68, r2)).join("");
  const BALL = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" fill="#c9d1de"/><path d="M100 4a96 96 0 0 1 0 192c40-20 62-54 62-96S140 24 100 4z" fill="#97a3b8"/><path d="${hexes(34, 27)}" fill="#4a5872"/><path d="${hexes(22, 15)}" fill="#eaf0fa"/><circle cx="100" cy="100" r="96" fill="none" stroke="#10182e" stroke-width="7"/></svg>`;
  /** entrée : les deux équipes se percutent sur le ballon, l'écran s'ouvre à 0,95 s sur le terrain, puis 3 · 2 · 1 · GO! frappés sur les bips */
  R.kickoff = () => new Promise((res) => {
    R.sound("countdown", 0.95);
    const ov = fx("rl-kick", `<i class="ko-t b"></i><i class="ko-t o"></i><i class="ko-l"></i><div class="ko-ball">${BALL}</div><i class="ko-v"></i>${[3, 2, 1].map((n, i) => `<div class="ko-d" style="--t:${R.T.beep[i]}ms"><i></i><b class="rw"><s>${n}</s></b></div>`).join("")}<div class="ko-go"><i></i><i></i>${word("GO!")}</div><b class="rl-n" hidden></b>`);
    const n = ov.querySelector(".rl-n");
    R.T.beep.forEach((ms, i) => later(() => { n.textContent = String(3 - i); if (E.vibrate) E.vibrate(15); }, ms));
    later(() => { n.textContent = "GO!"; ov.classList.add("goes"); res(); }, R.T.go);
    later(() => ov.remove(), R.T.go + 950);
  });

  // ------------------------------------------------------------------ but (échec et mat) puis victoire
  R.goal = (c, mine) => {
    if (mine == null) mine = true;
    R.sound("but", 1);
    R.crowd(false);                                                             // la foule du stade laisse la place au but
    const team = c === "b" ? "orange" : "blue";
    const bits = reduced() ? "" : Array.from({ length: 30 }, (_, i) => `<i style="--a:${(i * 12 + Math.random() * 10).toFixed(0)}deg;--r:${(36 + Math.random() * 46).toFixed(0)}vmin;--s:${(0.6 + Math.random() * 1.3).toFixed(2)};--q:${(Math.random() * 540 - 270).toFixed(0)}deg"></i>`).join("");
    const ov = fx("rl-goal " + team, `<i class="rg-f"></i><i class="rg-s"></i><i class="rg-s s2"></i><div class="rg-w"><i></i><i></i></div><div class="rl-burst">${bits}</div><div class="rg-ball">${BALL}</div><div class="rg-p">${word("GOAL!")}<small>${c === "b" ? "Les Noirs" : "Les Blancs"} marquent : échec et mat</small></div>`, 3600);
    boardBox(ov);
    later(() => {
      if (mine) R.sound("victoire", 0.9);
      fx("rl-win " + team + (mine ? "" : " lose"), `<i class="rv-a"></i><i class="rv-b"></i><div>${word(mine ? "VICTOIRE" : "DÉFAITE")}<small>${(c === "b") === mine ? "Équipe orange" : "Équipe bleue"}</small></div>`, 4200);
    }, R.T.goalEnd);
  };

  // ------------------------------------------------------------------ coup brillant : trois traînées de turbo, puis le mot
  R.brilliant = () => {
    R.sound("brillant", 1);
    if (reduced()) return;
    boardBox(fx("rl-boost", `<i></i><i></i><i></i><div>${word("BRILLANT")}</div>`, 1900));
  };

  // ------------------------------------------------------------------ sortie d'échec : discussion rapide « What a save! »
  R.save = (name) => {
    R.sound("sauvetage", 1);
    document.querySelectorAll(".rl-qc").forEach((x) => x.remove());
    const ov = fx("rl-qc", `<span>${String(name || "").replace(/[<>&"]/g, "")}</span><b>What a save!</b>`, 2400);
    const b = host(); if (b) { const r = b.getBoundingClientRect(); ov.style.left = r.left + 8 + "px"; ov.style.top = r.top + 8 + "px"; }
  };
})();
