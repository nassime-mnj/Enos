"use strict";
// PACK LEAGUE OF LEGENDS (1.176) — PRIVÉ : l'application du propriétaire et de ses amis seulement (E.plans.isPrivate()), jamais la version grand public.
// Sons fournis par le propriétaire (audio/lol/, usage perso : à retirer avant toute diffusion), niveaux harmonisés ; visuels tirés de sa planche
// (pièces et terrain = skin « lol », js/skins.js ; img/lol/ : emblème, cristal). Bleu = Blancs, rouge = Noirs.
//   E.lol.allowed()            le pack est-il disponible (offre privée) ?
// 1.177 : le pack est LIÉ AU SKIN « lol » (Réglages › Échiquier) — choisir le skin = son thème et ses sons, en plus de la musique choisie
// (jamais classé « musique » ; la musique de la Faille est une musique à part, « srift »). Interrupteurs « pack.theme » (thème, bannières) et « pack.sound » (annonces).
// Point de vue : « nous » = le camp du BAS de l'écran (le joueur ; en combat de bots, le bot du bas), l'ennemi = celui du haut.
//   E.lol.active()             skin League of Legends en place (et pack disponible) ?
//   E.lol.theme(on)            thème « faille » (css/lol.css : html.loltheme) si « pack.theme »
//   E.lol.intro()              « recherche d'une partie » puis « partie trouvée » (sons du client)
//   E.lol.kill(st, mv)         LOGIQUE PURE : annonce d'une prise (voir plus bas) -> clé du son ou ""
//   E.lol.onMove(g, col, m)    après chaque coup de m_defis.js : tient la série de prises et annonce
//   E.lol.brilliant()          coup brillant : emote de maîtrise
//   E.lol.missing(sq)          gaffe du joueur : ping « ? » sur la case
//   E.lol.end(res)             fin de partie du joueur : « win » (VICTOIRE) | « lose » (DÉFAITE + son) | « draw »
//   E.lol.stop()               coupe tout (sortie de partie)
(() => {
  const E = (window.ENOS = window.ENOS || {}), L = (E.lol = {});
  const base = () => E.assetBase || "";
  const setting = (k, d) => (E.settings ? E.settings.get(k, d) : d);
  const soundOn = () => setting("chess.sound", true) !== false && setting("pack.sound", true) !== false;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  L.allowed = () => !!(E.plans && E.plans.isPrivate && E.plans.isPrivate());
  L.active = () => L.allowed() && !!(E.skins && E.skins.cur && E.skins.cur().id === "lol");
  L.look = () => setting("pack.theme", true) !== false;
  L.snd = () => setting("pack.sound", true) !== false;

  // ------------------------------------------------------------------ annonces (logique pure, testée par android/tests/node/lol.test.js)
  // Une « série » = les coups successifs d'un même camp qui prennent chacun une pièce (un coup sans prise la remet à zéro).
  //   1re prise de la partie (n'importe quel camp)               first_blood
  //   le joueur prend une pièce PLUS CHÈRE que celle qui prend   legendary   (roi compté 4 : roi qui prend une tour ou la dame)
  //   2e, 3e, 4e, 5e prise d'affilée                            double, triple, quadra, penta (« e_… » = l'ADVERSAIRE enchaîne)
  //   prise isolée de l'adversaire                               ally_slain  (une de tes pièces vient de tomber)
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 4 };
  const MULTI = ["double", "triple", "quadra", "penta"];
  L.VAL = VAL;
  L.newState = () => ({ first: false, streak: { w: 0, b: 0 } });
  /** st = L.newState() ; mv = { col, me, piece, captured } (lettres minuscules, captured "" si pas de prise) */
  L.kill = (st, mv) => {
    if (!mv.captured) { st.streak[mv.col] = 0; return ""; }
    const n = ++st.streak[mv.col], mine = mv.col === mv.me;
    if (!st.first) { st.first = true; return "first_blood"; }
    if (mine && (VAL[mv.captured] || 0) > (VAL[mv.piece] || 0)) return "legendary";
    if (n >= 2) return (mine ? "" : "e_") + MULTI[Math.min(n, 5) - 2];
    return mine ? "" : "ally_slain";
  };
  const LABEL = { first_blood: "FIRST BLOOD", legendary: "LEGENDARY KILL", double: "DOUBLE KILL", triple: "TRIPLE KILL", quadra: "QUADRA KILL", penta: "PENTAKILL",
    e_double: "DOUBLE KILL", e_triple: "TRIPLE KILL", e_quadra: "QUADRA KILL", e_penta: "PENTAKILL", ally_slain: "UN ALLIÉ A ÉTÉ TUÉ" };
  L.LABEL = LABEL;

  // ------------------------------------------------------------------ sons
  let playing = {}, timers = [], played = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  L.sound = (name, vol) => {
    played.push(name);
    if (!soundOn()) return null;
    try {
      if (playing[name]) playing[name].pause();
      const a = new Audio(base() + "audio/lol/" + name + ".mp3"); a.volume = vol == null ? 1 : vol; playing[name] = a;
      const p = a.play(); if (p && p.catch) p.catch(() => {});
      return a;
    } catch (e) { return null; }
  };
  L.played = () => played.slice();
  L.stop = () => {
    timers.splice(0).forEach(clearTimeout);
    Object.values(playing).forEach((a) => { try { a.pause(); } catch (e) { /* rien */ } }); playing = {};
    document.querySelectorAll(".lol-fx").forEach((x) => x.remove());
  };

  const host = () => [...document.querySelectorAll("#df-board")].find((e) => e.offsetParent) || document.getElementById("df-board");
  const fx = (cls, html, ms) => {
    if (!L.look()) { const d = document.createElement("div"); d.innerHTML = html; return d; }   // thème coupé : bannières invisibles, les annonces restent à l'oral
    const d = document.createElement("div"); d.className = "lol-fx " + cls; d.innerHTML = html; document.body.appendChild(d);
    if (ms) later(() => { d.classList.add("out"); later(() => d.remove(), 450); }, ms);
    return d;
  };
  const onBoard = (d, y) => { const b = host(); if (!b) return; const r = b.getBoundingClientRect(); d.style.left = r.left + r.width / 2 + "px"; d.style.top = r.top + r.height * (y == null ? 0.5 : y) + "px"; };

  // ------------------------------------------------------------------ thème
  L.theme = (on) => {
    const H = document.documentElement;
    if (on && L.allowed() && L.look()) H.classList.add("loltheme");
    else { H.classList.remove("loltheme"); if (!on) L.stop(); }
  };

  // ------------------------------------------------------------------ dessins et lettrage (1.178) : tout est vectoriel, construit UNE fois, animé seulement en transform / opacity
  // (le moteur d'échecs charge pendant l'entrée : une animation calculée par la page saccaderait, celles-ci tournent sur la carte graphique)
  const word = (t, cls) => `<b class="lw ${cls || ""}" aria-label="${t}">${[...t].map((c, i) => c === " " ? '<s> </s>' : `<s style="--i:${i}">${c}</s>`).join("")}</b>`;
  const GEM = [["100,8 48,82 100,112", "#b9fff4"], ["100,8 152,82 100,112", "#4fe0d2"], ["48,82 58,172 100,168 100,112", "#27b7b4"], ["152,82 142,172 100,168 100,112", "#0f8c98"], ["58,172 100,252 100,168", "#0c6a80"], ["142,172 100,252 100,168", "#084a63"]];
  const DIR = [[-150, -120, -50], [160, -110, 40], [-190, 20, -80], [190, 40, 70], [-120, 150, -35], [130, 160, 55]];
  const gem = () => `<div class="lg">${GEM.map(([p, c], i) => `<svg viewBox="0 0 200 260" style="--x:${DIR[i][0]}%;--y:${DIR[i][1]}%;--r:${DIR[i][2]}deg;--i:${i}" aria-hidden="true"><polygon points="${p}" fill="${c}"/></svg>`).join("")}</div>`;
  const ticks = (n, r1, r2, w, c) => `<path d="${Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, x = Math.cos(a), y = Math.sin(a); return `M${(200 + x * r1).toFixed(1)} ${(200 + y * r1).toFixed(1)}L${(200 + x * r2).toFixed(1)} ${(200 + y * r2).toFixed(1)}`; }).join("")}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  const svgR = (cls, body) => `<svg class="lr ${cls}" viewBox="0 0 400 400" aria-hidden="true">${body}</svg>`;
  const RINGS = () => svgR("r1", `<circle cx="200" cy="200" r="194" fill="none" stroke="#785a28" stroke-width="2"/>${ticks(72, 180, 190, 2, "#785a28")}${ticks(8, 172, 196, 5, "#c8aa6e")}`)
    + svgR("r2", `<circle cx="200" cy="200" r="158" fill="none" stroke="#c8aa6e" stroke-width="4" stroke-dasharray="210 38.2"/>${[0, 90, 180, 270].map((d) => `<path transform="rotate(${d} 200 200)" d="M200 26l13 16-13 16-13-16z" fill="#f0e6d2"/>`).join("")}`)
    + svgR("r3", '<path d="M200 70l112.6 65v130L200 330 87.4 265V135z" fill="none" stroke="#0ac8b9" stroke-width="3"/><path d="M200 92l93.5 54v108L200 308l-93.5-54V146z" fill="none" stroke="#0a5560" stroke-width="2"/>');
  const WING = '<svg viewBox="0 0 220 90" aria-hidden="true"><path class="a" d="M220 45H92L20 8l36 24-56-4 60 17-60 17 56-4-36 24 72-37z"/><path class="b" d="M220 37H112L70 16l28 25H60l38 8-28 25 42-21h108z"/></svg>';

  // ------------------------------------------------------------------ entrée (4,3 s) : anneaux et éclats qui cherchent → à 1,7 s le cristal s'assemble, choc → les deux battants s'ouvrent sur le plateau
  L.intro = () => {
    L.sound("file", 0.9);
    const ov = fx("lol-q", `<i class="lq-p a"></i><i class="lq-p b"></i><div class="lq-c"><div class="lq-e"><i class="lq-w"></i><i class="lq-w w2"></i><i class="lq-ray"></i>${RINGS()}${gem()}</div>
      <div class="lq-t"><div class="t1">${word("RECHERCHE D'UNE PARTIE")}</div><div class="t2">${word("PARTIE TROUVÉE", "big")}<i></i><small>Bienvenue dans la Faille</small></div></div></div>`);
    later(() => { L.sound("partie_trouvee", 1); ov.classList.add("found"); if (E.vibrate) E.vibrate([20, 40, 60]); }, 1700);
    later(() => ov.remove(), reduced() ? 3000 : 4600);
  };

  // ------------------------------------------------------------------ annonces de prises
  const PIPS = { double: 2, triple: 3, quadra: 4, penta: 5 };
  L.announce = (key) => {
    if (!key) return;
    L.sound(key, 1);
    document.querySelectorAll(".lol-kill").forEach((x) => x.remove());
    const enemy = /^e_|ally_slain/.test(key), n = PIPS[key.replace("e_", "")] || 0;
    const d = fx("lol-kill " + (enemy ? "red" : "blue") + (key === "first_blood" ? " fb" : "") + (key === "legendary" ? " leg" : "") + (n === 5 ? " penta" : "") + (key === "ally_slain" ? " slain" : ""),
      `<div class="lk"><div class="lk-r"><i class="lk-f"></i><span class="lk-w l">${WING}</span><span class="lk-w r">${WING}</span><div class="lk-b">${word(LABEL[key])}<i class="lk-s"></i></div></div>${n ? `<div class="lk-p">${Array.from({ length: n }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>` : ""}${enemy && key !== "ally_slain" ? "<small>" + (L.vs ? "le camp du haut enchaîne" : "l'adversaire enchaîne") + "</small>" : ""}</div>`, 2300);
    onBoard(d, 0.3);
  };
  L.onMove = (g, col, m) => {
    if (!g.lolSt) g.lolSt = L.newState();
    L.vs = !g.me;                                                              // combat de bots : « nous » = le bot du bas
    const key = L.kill(g.lolSt, { col, me: g.lolMe || "w", piece: m.piece, captured: m.captured || "" });
    if (key) L.announce(key);                                                  // tout de suite, avec le bruit de la prise (un délai serait retardé par le calcul du moteur)
    return key;
  };

  // ------------------------------------------------------------------ brillant, gaffe, fin
  L.brilliant = () => {
    L.sound("brillant", 1);
    if (reduced()) return;
    const d = fx("lol-mastery", `<div class="lm"><i class="lq-w"></i>${svgR("r1", ticks(40, 150, 168, 4, "#c8aa6e"))}<span class="lm-w l">${WING}</span><span class="lm-w r">${WING}</span>${gem()}</div>${word("MAÎTRISE")}<small>coup brillant</small>`, 2600);
    onBoard(d, 0.45);
  };
  L.missing = (sq) => {
    L.sound("missing", 1);
    const b = host(), cell = b && b.querySelector(`[data-sq="${sq}"]`);
    const d = fx("lol-ping", `<i>?</i>`, 1600);
    if (cell) { const r = cell.getBoundingClientRect(); d.style.left = r.left + r.width / 2 + "px"; d.style.top = r.top + r.height / 2 + "px"; } else onBoard(d);
  };
  L.end = (res) => {
    if (res === "lose") L.sound("defaite", 1);
    if (res !== "win" && res !== "lose") return;
    fx("lol-end " + res, `<i class="le-b"></i><div class="le-g">${svgR("r1", ticks(60, 176, 190, 3, res === "win" ? "#c8aa6e" : "#6b3a42"))}${gem()}</div>${word(res === "win" ? "VICTOIRE" : "DÉFAITE", "big")}<i class="le-l"></i>`, 2900);
  };
})();
