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

  // ------------------------------------------------------------------ entrée : file d'attente, puis partie trouvée
  L.intro = () => {
    L.sound("file", 0.9);
    const ov = fx("lol-q", `<div class="lol-ring"><img src="${base()}img/lol/etoile.webp" alt=""></div><b>RECHERCHE D'UNE PARTIE</b><small>File classée · Faille</small>`);
    later(() => {
      L.sound("partie_trouvee", 1);
      ov.classList.add("found");
      ov.innerHTML = `<img class="lol-cr" src="${base()}img/lol/cristal.webp" alt=""><b>PARTIE TROUVÉE</b><small>Bienvenue dans la Faille</small>`;
    }, 1700);
    later(() => { ov.classList.add("out"); later(() => ov.remove(), 450); }, reduced() ? 3000 : 4300);
  };

  // ------------------------------------------------------------------ annonces de prises
  L.announce = (key) => {
    if (!key) return;
    L.sound(key, 1);
    document.querySelectorAll(".lol-kill").forEach((x) => x.remove());
    const enemy = /^e_|ally_slain/.test(key);
    const d = fx("lol-kill " + (enemy ? "red" : "blue") + (key === "first_blood" ? " fb" : "") + (key === "legendary" ? " leg" : ""),
      `<i class="lol-wing l"></i><b>${LABEL[key]}</b><i class="lol-wing r"></i>${enemy && key !== "ally_slain" ? "<small>" + (L.vs ? "le camp du haut enchaîne" : "l'adversaire enchaîne") + "</small>" : ""}`, 2300);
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
    const d = fx("lol-mastery", `<img src="${base()}img/lol/etoile.webp" alt=""><b>MAÎTRISE</b><small>coup brillant</small>`, 2600);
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
    fx("lol-end " + res, `<img src="${base()}img/lol/etoile.webp" alt=""><b>${res === "win" ? "VICTOIRE" : "DÉFAITE"}</b>`, 2900);
  };
})();
