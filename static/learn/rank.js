"use strict";
// ARÈNE CLASSÉE (1.178) — règles pures (aucun affichage ; écran : js/m_ranked.js). Un seul nombre, les points : 400 par rang, 100 par division.
// Échelle satirique voulue par le propriétaire : « Humain » est le rang le plus bas.
(() => {
  const E = (window.ENOS = window.ENOS || {}), R = (E.rank = {});
  R.TIERS = [
    ["humain", "Humain", "Espèce en voie de remplacement.", "#b79a80"], ["calculette", "Calculette", "Sait compter. C'est déjà ça.", "#8f97a3"],
    ["programme", "Programme", "Suit les règles. Enfin.", "#6f9ac9"], ["algorithme", "Algorithme", "Commence à prévoir.", "#2fa585"],
    ["moteur", "Moteur", "Ne dort plus.", "#e2702a"], ["supercalculateur", "Supercalculateur", "Voit venir tes regrets.", "#4b78ff"],
    ["singularite", "Singularité", "Plus rien d'humain là-dedans.", "#f4ece9"], ["enos", "E.N.O.S.", "Il te regarde d'égal à égal.", "#ef1748"],
  ].map(([id, n, s, c], i) => ({ id, n, s, c, i }));
  const ROM = ["IV", "III", "II", "I"], TOP = 2800;
  /** points -> { t: rang, div: "IV".."I" ou "", pts: points dans la division } */
  R.place = (p) => { p = Math.max(0, Math.round(p)); if (p >= TOP) return { t: R.TIERS[7], div: "", pts: p - TOP }; const i = Math.floor(p / 400), d = Math.floor((p % 400) / 100); return { t: R.TIERS[i], div: ROM[d], pts: p % 100 }; };
  R.label = (p) => { const x = R.place(p); return x.t.n + (x.div ? " " + x.div : ""); };
  /** niveau des adversaires visé à ce classement */
  R.target = (p) => Math.min(3650, Math.round(300 + Math.max(0, p) * 0.97));
  /** points gagnés ou perdus ; opp = Elo affiché de l'adversaire, streak = victoires d'affilée AVANT cette partie */
  R.delta = (res, p, opp, streak) => {
    const k = Math.max(-6, Math.min(6, Math.round(((opp || R.target(p)) - R.target(p)) / 60)));
    if (res === "win") return 25 + k + (streak >= 2 ? Math.min(20, (streak - 1) * 5) : 0);
    if (res === "draw") return 4 + Math.round(k / 2);
    return -Math.min(Math.max(0, p), 18 - k);
  };
  /** adversaire au hasard parmi ceux de ton niveau (jamais un des 3 derniers) ; la fenêtre s'élargit s'il n'y a pas assez de monde */
  R.near = (pool, p, last) => {
    const T = R.target(p), ok = pool.filter((b) => !(last || []).includes(b.id)); let w = 180, l = [];
    while (w < 5000) { l = ok.filter((b) => Math.abs(b.elo - T) <= w); if (l.length >= 5) break; w += 120; }
    return l.length ? l : pool;
  };
  R.pick = (pool, p, last, rnd) => { const l = R.near(pool, p, last); return l[Math.floor((rnd || Math.random)() * l.length)]; };
  const read = () => Object.assign({ p: 0, best: 0, w: 0, l: 0, d: 0, st: 0, last: [], hist: [], tier: 0 }, E.settings.get("rank", null) || {});
  R.state = read;
  R.TIER_BONUS = 200;
  /** enregistre un résultat -> { from, to, d, up (nouveau rang atteint pour la première fois), bonus } */
  R.record = (res, opp) => {
    const s = read(), from = s.p, d = R.delta(res, from, opp.elo, s.st);
    s.p = Math.max(0, from + d); s[res === "win" ? "w" : res === "draw" ? "d" : "l"]++; s.st = res === "win" ? s.st + 1 : res === "draw" ? s.st : 0; s.best = Math.max(s.best, s.p);
    s.last = [opp.id, ...s.last].slice(0, 3); s.hist.unshift({ t: Date.now(), res, d: s.p - from, name: opp.name, id: opp.id, elo: opp.elo }); s.hist.length = Math.min(s.hist.length, 20);
    const t = R.place(s.p).t.i, up = t > s.tier; if (up) s.tier = t;
    E.settings.set("rank", s); E.settings.set("rank.live", null);
    const bonus = up ? R.TIER_BONUS : 0; if (bonus && E.eco) E.eco.add(bonus, "Rang " + R.TIERS[t].n);
    return { from, to: s.p, d: s.p - from, up, bonus };
  };
  // partie classée en cours : quittée sans la finir (application fermée, autre partie lancée) = défaite, si au moins un coup a été joué
  R.begin = (o) => E.settings.set("rank.live", { id: o.id, name: o.name, elo: o.elo, n: 0 });
  R.touch = () => { const x = E.settings.get("rank.live", null); if (x && !x.n) { x.n = 1; E.settings.set("rank.live", x); } };
  R.forfeit = () => { const x = E.settings.get("rank.live", null); if (!x) return null; if (!x.n) { E.settings.set("rank.live", null); return null; } return Object.assign(R.record("lose", x), { name: x.name }); };
})();
