"use strict";
// OST DES PARTIES D'ÉCHECS (1.164) : album « Lethe » (fourni par le propriétaire, usage perso : à remplacer avant toute diffusion publique),
// découpé en 8 morceaux (audio/ost/lethe_N.mp3, −15 LUFS) et chaque morceau en SECTIONS d'intensité mesurées (énergie + attaques, fenêtres de 5 s) :
// 1 = calme (intros, respirations), 2 = tension, 3 = climax. La musique SUIT LA PARTIE : ouverture calme, milieu de jeu tendu, et dès que ça chauffe
// (échecs, prises, gros écart d'évaluation, brillant, gaffe, mat en vue) elle bascule en fondu enchaîné vers une section climax ; quand ça se calme, elle redescend.
// Réglage « chess.ost » (feuille de lancement des Défis + Réglages). La musique d'un thème (E.N.O.S., ETO, G.R.I.N.) passe avant. Baissée quand un bot parle (E.musicDuck).
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const T = [
    { f: "audio/ost/lethe_1.mp3", d: 243.5, s: [[0, 25, 1], [25, 60, 2], [60, 110, 3], [110, 160, 2], [160, 225, 3], [225, 243.5, 1]] },
    { f: "audio/ost/lethe_2.mp3", d: 271.6, s: [[0, 35, 1], [35, 130, 2], [130, 185, 3], [185, 210, 2], [210, 271.6, 3]] },
    { f: "audio/ost/lethe_3.mp3", d: 288.4, s: [[0, 40, 1], [40, 65, 2], [65, 85, 3], [85, 105, 2], [105, 140, 3], [140, 220, 2], [220, 288.4, 3]] },
    { f: "audio/ost/lethe_4.mp3", d: 284.8, s: [[0, 30, 1], [30, 90, 2], [90, 160, 3], [160, 205, 2], [205, 284.8, 3]] },
    { f: "audio/ost/lethe_5.mp3", d: 203.9, s: [[0, 25, 1], [25, 120, 2], [120, 145, 3], [145, 165, 2], [165, 203.9, 3]] },
    { f: "audio/ost/lethe_6.mp3", d: 163.2, s: [[0, 35, 2], [35, 65, 3], [65, 90, 2], [90, 110, 3], [110, 163.2, 2]] },
    { f: "audio/ost/lethe_7.mp3", d: 166.0, s: [[0, 20, 1], [20, 70, 2], [70, 115, 3], [115, 135, 2], [135, 166, 3]] },
    { f: "audio/ost/lethe_8.mp3", d: 148.4, s: [[0, 20, 1], [20, 65, 2], [65, 148.4, 3]] },
  ];
  const VOL = 0.42, GAIN = { 1: 0.72, 2: 0.88, 3: 1 }, DUCK = 0.3, DWELL = 10000;
  let cur = null, want = 1, heat = 0, lastJump = 0, iv = 0, ducked = false, hidden = false, lastTi = -1, bag = [], gameRef = null, prevEw = 0;
  const enabled = () => !E.settings || (E.settings.get("chess.ost", true) !== false && E.settings.get("chess.sound", true) !== false);
  const secAt = (ti, t) => T[ti].s.find(([a, b]) => t >= a && t < b) || T[ti].s[T[ti].s.length - 1];
  const target = () => (hidden ? 0 : VOL * GAIN[want] * (ducked ? DUCK : 1));
  function fade(a, to, ms, done) {
    clearInterval(a._f); a._busy = true; const from = a.volume, t0 = Date.now();
    a._f = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / Math.max(1, ms)); try { a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); } catch (e) { /* volume refusé */ }
      if (k >= 1) { clearInterval(a._f); a._busy = false; if (done) done(); } }, 50);
  }
  function open(ti, at) {
    const a = new Audio((E.assetBase || "") + T[ti].f); a.preload = "auto"; a.volume = 0; a._ti = ti;
    const seek = () => { try { if (at > 0.5) a.currentTime = at; } catch (e) { /* lecture depuis le début */ } };
    if (a.readyState >= 1) seek(); else a.addEventListener("loadedmetadata", seek, { once: true });
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    return a;
  }
  /** section de niveau lv : d'abord plus loin dans le morceau en cours (enchaînement naturel), sinon un autre morceau (tirage sans remise) */
  function pick(lv, fromTi, fromT) {
    if (fromTi >= 0) { const s = T[fromTi].s.find(([a, , l]) => l === lv && a > fromT && a - fromT < 70); if (s) return [fromTi, s[0]]; }
    for (let k = 0; k < 2 * T.length; k++) {
      if (!bag.length) bag = T.map((_, i) => i).sort(() => Math.random() - 0.5);
      const ti = bag.shift(); if (ti === fromTi || ti === lastTi) continue;
      const ss = T[ti].s.filter(([, , l]) => l === lv); if (!ss.length) continue;
      return [ti, ss[Math.floor(Math.random() * ss.length)][0]];
    }
    return [(fromTi + 1) % T.length, 0];
  }
  let goal = null;                                                                     // dernier enchaînement demandé [morceau, seconde, niveau] (tests)
  function jump(ti, at, ms) {
    const old = cur; lastJump = Date.now(); if (old) lastTi = old._ti; goal = [ti + 1, at, secAt(ti, at)[2]];
    cur = open(ti, at); fade(cur, target(), ms);
    if (old) fade(old, 0, ms, () => { try { old.pause(); } catch (e) { /* déjà arrêtée */ } });
  }
  function tick() {
    if (!cur) return;
    const t = cur.currentTime || 0, ti = cur._ti, [, b, lv] = secAt(ti, t), now = Date.now();
    if (cur.ended || t > T[ti].d - 2.5) { const [n, at] = pick(want, ti, 1e9); return jump(n, at, 2500); }         // fin du morceau : enchaîne
    const ok = want === 1 ? lv <= 2 : want === 2 ? lv === 2 || (lv === 1 && b - t < 12) : lv === 3;
    if (!ok && now - lastJump > (want === 3 ? 2500 : DWELL)) { const [n, at] = pick(want, ti, t); jump(n, at, want === 3 ? 1200 : 2600); }
    else if (!cur._busy && Math.abs(cur.volume - target()) > 0.02) fade(cur, target(), 900);
  }
  /** niveau voulu d'après la partie : chaleur qui retombe à chaque coup + base selon la phase */
  function level(g) {
    const n = g && g.moves ? g.moves.length : 0, ew = g ? g.evalW || 0 : 0;
    const base = n < 10 ? 0 : n < 24 ? 0.7 : Math.abs(ew) < 200 && n > 40 ? 1.3 : 1;
    const s = base + heat; return s < 1.1 ? 1 : s < 2.6 ? 2 : 3;
  }
  E.chessOst = {
    TRACKS: T,
    enabled,
    /** démarre la musique de la partie g (si le réglage l'autorise) ; force : arène « OST » d'un combat */
    start(g, force) {
      this.stop(); if (!force && !enabled()) return false; if (force && E.settings && E.settings.get("chess.sound", true) === false) return false;
      gameRef = g || null; heat = 0; prevEw = 0; want = level(g); lastTi = -1;
      const [ti, at] = pick(1, -1, 0); jump(ti, at, 3000); iv = setInterval(tick, 500); return true;
    },
    stop() { clearInterval(iv); iv = 0; gameRef = null; const a = cur; cur = null; if (a) fade(a, 0, 700, () => { try { a.pause(); } catch (e) { /* déjà arrêtée */ } }); },
    /** un coup vient d'être jugé (m_defis.js : judge) : la tension monte ou retombe */
    feed(g, mv) {
      if (!cur || (gameRef && g !== gameRef)) return;
      const san = (mv && mv.san) || "", key = (mv && (mv.key || (mv.q && mv.q.key))) || "", ew = mv && typeof mv.ew === "number" ? mv.ew : prevEw;
      heat *= 0.72;
      if (san.includes("#")) heat += 3; else if (san.includes("+")) heat += 1;
      if (san.includes("x")) heat += 0.5;
      heat += { brilliant: 2.6, great: 1.2, blunder: 2.2, miss: 1.6, mistake: 1.1 }[key] || 0;
      const swing = Math.min(1000, Math.abs(ew - prevEw)); if (swing > 120 && Math.abs(prevEw) < 9000) heat += Math.min(2, swing / 250);
      if (Math.abs(ew) >= 9000) heat += 1.5;
      prevEw = ew;
      const before = want; want = level(g);
      if (want === 3 && before < 3) lastJump = 0;                                     // ça chauffe : bascule tout de suite
      tick();
    },
    /** fin de partie : la musique redescend */
    end() { if (!cur) return; heat = 0; want = 1; tick(); },
    duck(on) { ducked = !!on; if (cur) fade(cur, target(), on ? 400 : 1200); },
    state: () => ({ on: !!cur, want, heat: Math.round(heat * 100) / 100, track: cur ? cur._ti + 1 : 0, t: cur ? Math.round(cur.currentTime || 0) : 0, lv: cur ? secAt(cur._ti, cur.currentTime || 0)[2] : 0, goal, vol: cur ? Math.round(cur.volume * 100) / 100 : 0, target: Math.round(target() * 100) / 100 }),
  };
  document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!cur) return; if (hidden) { try { cur.pause(); } catch (e) { /* rien */ } } else { const p = cur.play(); if (p && p.catch) p.catch(() => {}); fade(cur, target(), 800); } });
})();
