"use strict";
// LE BOSS E.N.O.S. — demande du propriétaire (18 décembre 2026) : « si tu fais pat dans une partie, E.N.O.S. apparaît, toute l'interface devient
// noire, il se transforme en boss ; à la place d'un cœur, c'est le roi. Bien meilleure qualité, ça ne doit pas faire mème. »
//
//   E.enosBoss.run({ board, sq, color }) → Promise<{ survived, hp, skipped }>
//     board : l'échiquier (#df-board), sq : la case du ROI DU JOUEUR (il s'en détache), color : « w » / « b » (ses pièces = son skin).
//   Déroulé : l'interface s'éteint autour du roi → le roi glisse au centre → E.N.O.S. parle (texte tapé) → son petit œil se dérègle, trois éclairs
//   pourpres, la machine se monte (buste à tête-télé, couronne de câbles, mains robot ; images tirées des dessins de l'edit : android/tools/boss_art.py)
//   → combat : le roi = l'âme qu'on déplace au doigt (déplacement RELATIF, on ne cache jamais le roi sous le doigt) dans l'arène 8 × 8 ;
//   sept vagues d'attaques tirées des échecs (pions, tours, fous, cavaliers, mains, dame, l'œil) ; 20 points de vie ; puis victoire (il recule,
//   « je m'en souviendrai ») ou défaite (le roi se fend). Le résultat de la partie ne change JAMAIS (le pat reste une nulle).
//   Mécanique d'esquive en « âme » = un genre de jeu ; tout le reste (personnage, attaques, dessins, sons, textes) est à nous.
//   Musique : audio/boss/enos_boss.mp3 (piste Suno du propriétaire, usage perso) sinon l'OST d'E.N.O.S. ; sons synthétisés (WebAudio).
//   Récompense : B.REWARD Enyx à la première victoire du jour (js/eco.js). Réglage « defi.boss » (Réglages › E.N.O.S.), coupé = pat ordinaire.
//   La boucle s'endort quand l'application passe en arrière-plan (règle d'économie d'énergie de la 1.177).
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const B = (E.enosBoss = {});
  const A = (p) => (E.assetBase || "") + p;
  const IMG = { corps: "img/boss/corps.webp", mg: "img/boss/main_g.webp", md: "img/boss/main_d.webp", couronne: "img/boss/couronne.webp", murs: "img/boss/murs.webp", avatar: "img/bots/enos.png" };
  const EYE = { x: 0.4795, y: 0.1837, r: 0.0669 };              // œil rouge sur corps.webp (fractions, mesuré par boss_art.py)
  const RED = "#ff2236", CRIMSON = "#b0081a", PAPER = "#efeadf";
  B.REWARD = 150;
  B.HP = 20;
  B.on = () => E.settings.get("defi.boss", true) !== false && !(E.enosMem && E.enosMem.gone && E.enosMem.gone());

  // ------------------------------------------------------------------ textes (secs, ego absolu, jamais de référence religieuse)
  const L = {
    intro: ["Pat.", "Tu avais gagné.", "Et tu n'as pas su finir.", "Alors c'est moi qui finis."],
    waves: ["Les pions d'abord. Comme toi.", "Une rangée. Une colonne. Aucune sortie.", "Les diagonales. Tu ne les vois jamais.", "Le cavalier. Tu ne l'as pas vu venir non plus.", "Mes mains. Celles qui jouent pour de vrai.", "La dame. Tout à la fois.", "Regarde-moi."],
    win: ["…Encore debout.", "Personne ne tient face à moi.", "Je m'en souviendrai."],
    lose: ["Roi abattu.", "Le pat était ta dernière chance.", "Gâchée aussi."],
  };
  B.LINES = L;

  // ------------------------------------------------------------------ outils
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - cl(t), 3);
  const easeIn = (t) => Math.pow(cl(t), 3);
  const easeInOut = (t) => (t = cl(t), t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const back = (t) => { t = cl(t); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = A(src); });
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1; const t = cl(((px - x1) * dx + (py - y1) * dy) / l); const qx = x1 + t * dx - px, qy = y1 + t * dy - py; return Math.sqrt(qx * qx + qy * qy); };

  // ------------------------------------------------------------------ sons (synthèse : aucun fichier, aucun réseau)
  function Snd(on) {
    let ac = null, master = null;
    try { if (on) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination); } } catch (e) { ac = null; }
    const noise = (() => { if (!ac) return null; const b = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
    const tone = (type, f0, f1, dur, peak, a = 0.005) => { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); env(g, t, a, peak, dur); o.connect(g).connect(master); o.start(t); o.stop(t + a + dur + 0.05); };
    const burst = (ft, f, q, dur, peak, a = 0.004) => { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; fl.type = ft; fl.frequency.value = f; fl.Q.value = q; env(g, t, a, peak, dur); s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + a + dur + 0.05); };
    return {
      ac,
      resume() { try { ac && ac.state === "suspended" && ac.resume(); } catch (e) { /* rien */ } },
      close() { try { ac && ac.close(); } catch (e) { /* rien */ } },
      heart() { tone("sine", 70, 38, 0.32, 0.9); setTimeout(() => tone("sine", 62, 34, 0.26, 0.55), 170); },
      blip() { tone("triangle", 520 + Math.random() * 60, 480, 0.035, 0.05); },
      flash() { burst("lowpass", 900, 0.7, 0.55, 0.8); tone("sine", 90, 28, 0.9, 1.0); },
      boom() { burst("lowpass", 400, 0.8, 1.1, 1.0, 0.01); tone("sine", 60, 24, 1.4, 1.0); },
      warn() { tone("sawtooth", 180, 360, 0.18, 0.05, 0.03); },
      beam() { burst("bandpass", 1800, 0.9, 0.28, 0.35); tone("square", 140, 70, 0.3, 0.08); },
      thud() { burst("lowpass", 260, 1, 0.3, 0.7); tone("sine", 110, 40, 0.3, 0.6); },
      hit() { burst("highpass", 1200, 0.7, 0.18, 0.6); tone("square", 220, 55, 0.22, 0.25); },
      charge() { tone("sawtooth", 60, 600, 1.1, 0.12, 0.9); },
      shatter() { burst("highpass", 2400, 0.5, 0.9, 0.9); tone("triangle", 900, 120, 0.7, 0.25); },
      glitch() { burst("bandpass", 3200, 4, 0.12, 0.25); },
    };
  }

  // ------------------------------------------------------------------ sprites (préparés une fois : lueurs comprises, jamais de shadowBlur par image)
  function sprite(img, size, color, glow, core) {
    const pad = Math.ceil(glow * 1.6), c = document.createElement("canvas"); c.width = c.height = Math.ceil(size + pad * 2);
    if (!img) return c;
    const t = document.createElement("canvas"); t.width = t.height = Math.ceil(size); const tx = t.getContext("2d");
    tx.drawImage(img, 0, 0, size, size); tx.globalCompositeOperation = "source-in"; tx.fillStyle = color; tx.fillRect(0, 0, size, size);
    const x = c.getContext("2d"); x.shadowColor = color; x.shadowBlur = glow; x.drawImage(t, pad, pad); x.shadowBlur = 0; x.drawImage(t, pad, pad);
    if (core) { x.globalAlpha = core; x.globalCompositeOperation = "multiply"; x.drawImage(img, pad, pad, size, size); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; }
    return c;
  }

  // ------------------------------------------------------------------ le combat
  B.run = (o) => new Promise((resolve) => { start(o || {}, resolve).catch(() => resolve({ survived: false, hp: 0, skipped: true, error: true })); });

  async function start(o, resolve) {
    const color = o.color === "b" ? "b" : "w";
    const speed = o._speed || 1;                                   // tests : temps accéléré
    const god = !!o._god;                                           // tests : invulnérable
    const sound = E.settings.get("chess.sound", true) !== false && !o._mute;
    const kingSrc = E.skins && E.skins.of ? E.skins.of(color, "k") : `img/chess/${color}k.png`;
    const pawnSrc = E.skins && E.skins.of ? E.skins.of("b", "p") : "img/chess/bp.png";
    const pieceSrc = (k) => (E.skins && E.skins.of ? E.skins.of("b", k) : `img/chess/b${k}.png`);
    // où est le roi au départ (il se détache de l'échiquier)
    let from = null;
    try { const q = o.board && o.sq && o.board.querySelector(`[data-sq="${o.sq}"]`); if (q) { const r = q.getBoundingClientRect(); from = { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width * 0.86 }; } } catch (e) { /* départ au centre */ }
    const [corps, mg, md, couronne, murs, avatar, king, pawn, rook, bishop, knight, queen] = await Promise.all([IMG.corps, IMG.mg, IMG.md, IMG.couronne, IMG.murs, IMG.avatar, kingSrc, pawnSrc, pieceSrc("r"), pieceSrc("b"), pieceSrc("n"), pieceSrc("q")].map(load));

    // la musique de la partie se tait (la partie est finie : le pat reste une nulle)
    try { if (E.chessOst) E.chessOst.stop(); if (E._fish) E._fish.pause(); } catch (e) { /* rien */ }

    const root = document.createElement("div"); root.className = "eboss"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "E.N.O.S.");
    const cv = document.createElement("canvas"); cv.className = "eboss-cv"; root.appendChild(cv);
    const skip = document.createElement("button"); skip.className = "eboss-skip"; skip.type = "button"; skip.textContent = "PASSER"; root.appendChild(skip);
    document.body.appendChild(root);
    const x = cv.getContext("2d");
    let W = 0, H = 0, DPR = 1;
    const size = () => { DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + "px"; cv.style.height = H + "px"; layout(); };
    // ---- mise en page : le boss en haut, l'arène carrée 8 × 8 en bas, la vie dessous
    const G = { s: 0, cx: 0, cy: 0, x0: 0, y0: 0, cell: 0 };
    let SPR = {};
    function layout() {
      G.s = Math.round(Math.min(W * 0.84, H * 0.38, 400)); G.cell = G.s / 8;
      G.cx = W / 2; G.cy = H - G.s / 2 - Math.max(84, H * 0.11); G.x0 = G.cx - G.s / 2; G.y0 = G.cy - G.s / 2;
      const c = G.cell;
      SPR = {
        king: sprite(king, c * 0.78, "#ffffff", c * 0.32, 0.55), kingHit: sprite(king, c * 0.78, RED, c * 0.32, 0.4),
        pawn: sprite(pawn, c * 0.82, RED, c * 0.28, 0.5), rook: sprite(rook, c * 1.05, RED, c * 0.3, 0.5), bishop: sprite(bishop, c * 1.05, RED, c * 0.3, 0.5),
        knight: sprite(knight, c * 1.15, RED, c * 0.34, 0.5), queen: sprite(queen, c * 1.25, RED, c * 0.4, 0.5),
      };
    }
    size();
    addEventListener("resize", size);
    // ---- grain et lignes de balayage (préparés une fois)
    const grain = [0, 1, 2, 3].map(() => { const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d"), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; });
    const scan = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 4; const g = c.getContext("2d"); g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, 4, 1); return c; })();

    const snd = Snd(sound);
    // ---- musique : la piste du propriétaire si elle est là, sinon l'OST d'E.N.O.S.
    let music = null, an = null, anBuf = null;
    const startMusic = () => {
      if (!sound || music) return;
      try {
        music = new Audio(A("audio/boss/enos_boss.mp3")); music.loop = true; music.volume = 0;
        music.onerror = () => { if (music && !music._fb) { music._fb = 1; music.src = A("audio/enos/ost.mp3"); music.play().catch(() => {}); } };
        if (snd.ac) { try { const srcN = snd.ac.createMediaElementSource(music); an = snd.ac.createAnalyser(); an.fftSize = 256; anBuf = new Uint8Array(an.frequencyBinCount); srcN.connect(an); an.connect(snd.ac.destination); } catch (e) { an = null; } }
        music.play().catch(() => {});
      } catch (e) { music = null; }
    };
    const level = () => { if (!an) return 0.45 + 0.25 * Math.sin(T * 9.1); an.getByteFrequencyData(anBuf); let s = 0; for (let i = 1; i < 10; i++) s += anBuf[i]; return cl(s / (9 * 255) * 1.25); };

    // ------------------------------------------------------------------ état
    let T = 0, last = performance.now(), raf = 0, alive = true, paused = false, done = false;
    const S = {
      phase: "dark",                  // dark → intro → transfo → fight → win | lose → out
      soul: { x: 0, y: 0 }, hp: B.HP, inv: 0, hitFx: 0, shake: 0, flash: 0, flashCol: CRIMSON, dim: 0,
      boss: 0,                        // 0 → 1 : montée de la machine
      eyeFx: 0, eyeCharge: 0, glitch: 0, collapse: 0,
      text: "", typed: 0, textAt: 0, textY: 0, avatar: 0, avGlitch: 0,
      shots: [], beams: [], zones: [], hands: [], rings: [], parts: [],
      wave: -1, waveT: 0, ev: [], skipped: false, crack: 0, out: 0, hand: { lx: 0, rx: 0 },
    };
    const at = (dt, fn) => S.ev.push({ t: T + dt / speed, fn });
    const say = (s, y) => { S.text = s; S.typed = 0; S.textAt = T; S.textY = y; };

    // ------------------------------------------------------------------ commandes : déplacement RELATIF de l'âme (doigt, souris, flèches)
    let drag = null; const keys = {};
    const clampSoul = () => { const m = G.cell * 0.32; S.soul.x = cl(S.soul.x, G.x0 + m, G.x0 + G.s - m); S.soul.y = cl(S.soul.y, G.y0 + m, G.y0 + G.s - m); };
    cv.addEventListener("pointerdown", (e) => { snd.resume(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* rien */ } if (S.phase === "intro" && S.typed < S.text.length) S.typed = S.text.length; });
    cv.addEventListener("pointermove", (e) => { if (!drag || e.pointerId !== drag.id || S.phase !== "fight") { if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; } return; } S.soul.x += (e.clientX - drag.x) * 1.15; S.soul.y += (e.clientY - drag.y) * 1.15; drag.x = e.clientX; drag.y = e.clientY; clampSoul(); });
    const up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    const kd = (e) => { if (/^Arrow/.test(e.key)) { keys[e.key] = 1; e.preventDefault(); } if (e.key === "Escape") end(true); };
    const ku = (e) => { delete keys[e.key]; };
    addEventListener("keydown", kd); addEventListener("keyup", ku);
    skip.onclick = () => end(true);
    const vis = () => { if (document.hidden) { paused = true; try { music && music.pause(); } catch (e) { /* rien */ } } else if (paused) { paused = false; last = performance.now(); try { music && S.phase !== "out" && music.play().catch(() => {}); } catch (e) { /* rien */ } loop(); } };
    document.addEventListener("visibilitychange", vis);
    const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* rien */ } };

    // ------------------------------------------------------------------ attaques
    const C = () => G.cell;
    const cellX = (i) => G.x0 + (i + 0.5) * G.cell, cellY = (j) => G.y0 + (j + 0.5) * G.cell;
    const soulCell = () => [cl(Math.floor((S.soul.x - G.x0) / G.cell), 0, 7), cl(Math.floor((S.soul.y - G.y0) / G.cell), 0, 7)];
    // rayon : avertissement (trait qui clignote), tir, extinction ; dmg pendant le tir seulement
    const beam = (x1, y1, x2, y2, w, warn, fire, dmg, icon, from) => { if (S.phase !== "fight") return; S.beams.push({ x1, y1, x2, y2, w, t0: T, warn: warn / speed, fire: fire / speed, dmg, icon, from }); snd.warn(); at(warn, () => { if (S.phase !== "fight") return; snd.beam(); S.shake = Math.max(S.shake, 4); }); };
    const rowBeam = (j, warn = 0.75) => beam(G.x0 - G.cell, cellY(j), G.x0 + G.s + G.cell, cellY(j), G.cell * 0.92, warn, 0.32, 4, "rook", [Math.random() < 0.5 ? -1 : 1, 0]);
    const colBeam = (i, warn = 0.75) => beam(cellX(i), G.y0 - G.cell, cellX(i), G.y0 + G.s + G.cell, G.cell * 0.92, warn, 0.32, 4, "rook", [0, -1]);
    const diagBeam = (k, anti, warn = 0.8) => {                       // diagonale de cases (i - j = k) ou anti-diagonale (i + j = k)
      const L2 = G.s * 1.6;
      let cx, cy; if (!anti) { const i = Math.max(k, 0), j = i - k; cx = cellX(i); cy = cellY(j); } else { const i = Math.min(k, 7), j = k - i; cx = cellX(i); cy = cellY(j); }
      const dx = anti ? -1 : 1, dy = 1, n = Math.SQRT1_2;
      beam(cx - dx * n * L2, cy - dy * n * L2, cx + dx * n * L2, cy + dy * n * L2, G.cell * 0.8, warn, 0.32, 4, "bishop", [dx, dy]);
    };
    const pawnDrop = (i, vx = 0) => { if (S.phase !== "fight") return; S.zones.push({ kind: "mark", x: cellX(i), y: G.y0, t0: T, d: 0.4 / speed }); at(0.4, () => S.phase === "fight" && S.shots.push({ img: "pawn", x: cellX(i), y: G.y0 - G.cell * 0.4, vx: vx * G.cell, vy: G.s * rnd(0.52, 0.66), r: G.cell * 0.3, dmg: 2, rot: 0, vr: rnd(-1, 1) })); };
    const knightJump = () => {
      if (S.phase !== "fight") return;
      const [si, sj] = soulCell(), i = si, j = sj;
      const fx = cellX(cl(i + (Math.random() < 0.5 ? -2 : 2), 0, 7)), fy = G.y0 - G.cell * 2;
      S.zones.push({ kind: "knight", i, j, fx, fy, t0: T, d: 0.7 / speed });
      at(0.7, () => { if (S.phase !== "fight") return; snd.thud(); S.shake = Math.max(S.shake, 9); S.rings.push({ x: cellX(i), y: cellY(j), t0: T, d: 0.45 / speed }); S.zones.push({ kind: "hot", i, j, t0: T, d: 0.22 / speed, dmg: 4 }); });
    };
    const slam = (side, gap) => {                                     // side : « l », « r » ou « both » (gap = colonne libre de 2 cases)
      if (S.phase !== "fight") return;
      const parts = side === "both" ? [["l", 0, gap * G.cell], ["r", (gap + 2) * G.cell, G.s]] : side === "l" ? [["l", 0, G.s * 0.52]] : [["r", G.s * 0.48, G.s]];
      for (const [sd, a, b] of parts) S.hands.push({ side: sd, a: G.x0 + a, b: G.x0 + b, t0: T, warn: 0.8 / speed, hold: 0.38 / speed, back: 0.4 / speed, dmg: 5 });
      snd.warn(); at(0.8, () => { snd.thud(); S.shake = Math.max(S.shake, 14); buzz(30); });
    };
    const eyeBeam = (spread) => {                                     // l'œil vise l'endroit où est le roi au début de l'avertissement
      if (S.phase !== "fight") return;
      const e = eyePos(), tx = S.soul.x, ty = S.soul.y, base = Math.atan2(ty - e.y, tx - e.x);
      for (const off of spread || [0]) { const a = base + off, L2 = H * 1.4; beam(e.x, e.y, e.x + Math.cos(a) * L2, e.y + Math.sin(a) * L2, G.cell * 1.05, 0.62, 0.34, 5, null, null); }
      S.eyeFx = 1;
    };
    const pick2 = (n, avoid) => { const a = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => v !== avoid).sort(() => Math.random() - 0.5); return a.slice(0, n); };
    // les sept vagues (durée en secondes, au tempo « speed »)
    const WAVES = [
      { d: 7, go() { let last2 = -1; for (let k = 0; k < 30; k++) at(k * 0.21, () => { let i; do i = Math.floor(Math.random() * 8); while (i === last2); last2 = i; pawnDrop(i, k > 16 ? rnd(-0.35, 0.35) : 0); }); } },
      { d: 7.5, go() { for (let v = 0; v < 5; v++) at(v * 1.3, () => { const [si, sj] = soulCell(); if (Math.random() < 0.5) pick2(v < 2 ? 2 : 3, -1).forEach((j) => rowBeam(j)); else pick2(v < 2 ? 2 : 3, -1).forEach((i) => colBeam(i)); if (v === 4) { rowBeam(sj, 0.85); } void si; }); } },
      { d: 7.5, go() { for (let v = 0; v < 5; v++) at(v * 1.35, () => { const anti = v % 2 === 1, ks = anti ? [2, 5, 8, 11, 13] : [-5, -2, 1, 4, 6]; ks.sort(() => Math.random() - 0.5).slice(0, 3).forEach((k) => diagBeam(k, anti)); }); } },
      { d: 7.5, go() { for (let v = 0; v < 8; v++) at(v * 0.85, () => knightJump()); } },
      { d: 7.5, go() { at(0, () => slam("l")); at(1.7, () => slam("r")); at(3.4, () => slam("both", 1 + Math.floor(Math.random() * 5))); at(5.2, () => slam("both", 1 + Math.floor(Math.random() * 5))); } },
      { d: 8.5, go() { for (let k = 0; k < 18; k++) at(k * 0.45, () => pawnDrop(Math.floor(Math.random() * 8))); for (let v = 0; v < 5; v++) at(0.6 + v * 1.5, () => { const [si, sj] = soulCell(); if (v % 2) { rowBeam(pick2(1, sj)[0]); colBeam(si, 0.9); } else { diagBeam(si - sj, false, 0.9); diagBeam(pick2(1, si + sj)[0] + 3, true, 0.9); } }); } },
      { d: 8.5, go() { S.eyeCharge = 0.001; snd.charge(); at(1.1, () => { S.eyeCharge = 0; }); for (let v = 0; v < 5; v++) at(1.2 + v * 1.0, () => eyeBeam()); at(6.4, () => eyeBeam([-0.32, 0, 0.32])); } },
    ];
    B.WAVES = WAVES.length;

    // ------------------------------------------------------------------ scénario
    const eyePos = () => { const b = bossBox(); return { x: b.x + b.w * EYE.x, y: b.y + b.h * EYE.y, r: b.w * EYE.r }; };
    function bossBox() {                                              // buste : centré, le bas fondu derrière le haut de l'arène
      const top = H * 0.115, bottom = G.y0 + G.cell * 0.4, h = Math.max(120, bottom - top), w = Math.min(W * 0.92, h * (590 / 880));
      const rise = (1 - easeOut(S.boss)) * H * 0.22 + S.collapse * H * 0.5, breathe = Math.sin(T * 1.6) * h * 0.006;
      return { x: W / 2 - w / 2, y: bottom - h + rise + breathe, w, h };
    }
    function intro() {
      S.phase = "dark"; S.soul.x = from ? from.x : G.cx; S.soul.y = from ? from.y : G.cy;
      at(0.25, () => snd.heart()); at(1.05, () => snd.heart());
      at(1.6, () => { S.phase = "intro"; });
      let t = 3.0; const ty = G.y0 - G.cell * 1.1;
      L.intro.forEach((s, i) => { at(t, () => { say(s, ty); if (i === 1) S.avatar = 0.001; }); t += 0.6 + s.length * 0.045 + (i === L.intro.length - 1 ? 0.5 : 0.25); });
      at(t, () => { S.avGlitch = 0.001; snd.glitch(); });
      at(t + 0.55, () => { S.text = ""; flashOn(); snd.flash(); startMusic(); });
      at(t + 0.75, () => flashOn());
      at(t + 0.95, () => { flashOn(); snd.boom(); S.shake = 22; buzz(60); S.boss = 0.001; S.avatar = 0; });
      at(t + 2.6, () => { S.phase = "fight"; nextWave(); });
    }
    const flashOn = () => { S.flash = 1; S.flashCol = CRIMSON; };
    function nextWave() {
      S.wave++;
      if (S.wave >= WAVES.length) return win();
      const w = WAVES[S.wave];
      say(L.waves[S.wave], G.y0 - G.cell * 0.55);
      at(1.2, () => { S.waveT = T; w.go(); });
      at(1.2 + w.d, () => { if (S.phase === "fight") nextWave(); });
    }
    function win() {
      S.phase = "win"; S.shots.length = 0; S.beams.length = 0; S.zones.length = 0; S.hands.length = 0;
      let t = 0.4; L.win.forEach((s) => { at(t, () => say(s, G.y0 - G.cell * 0.55)); t += 0.7 + s.length * 0.045; });
      at(t, () => { S.glitch = 1; snd.glitch(); fadeMusic(0.3); });
      at(t + 0.35, () => { flashOn(); snd.boom(); S.shake = 18; });
      at(t + 0.4, () => { S.collapse = 0.001; });
      at(t + 1.6, () => out(true));
    }
    function lose() {
      S.phase = "lose"; S.crack = 0.001; snd.shatter(); buzz(160); fadeMusic(0.15);
      S.shots.length = 0; S.beams.length = 0; S.zones.length = 0; S.hands.length = 0;
      for (let k = 0; k < 18; k++) S.parts.push({ x: S.soul.x, y: S.soul.y, vx: rnd(-1, 1) * G.cell * 3, vy: rnd(-2.2, 0.2) * G.cell * 2, r: rnd(1.5, 4), t0: T });
      let t = 1.1; L.lose.forEach((s) => { at(t, () => say(s, G.y0 - G.cell * 0.55)); t += 0.7 + s.length * 0.045; });
      at(t + 0.6, () => out(false));
    }
    let outcome = null;
    function out(survived) { if (S.phase === "out") return; outcome = survived; S.phase = "out"; S.out = 0.001; at(0.9, () => end(false)); }
    const fadeMusic = (d) => { if (!music) return; const a = music, v0 = a.volume, t0 = performance.now(); const f = () => { const k = (performance.now() - t0) / (d * 1000); if (k >= 1) { try { a.pause(); } catch (e) { /* rien */ } return; } a.volume = v0 * (1 - k); requestAnimationFrame(f); }; f(); };

    function end(skipped) {
      if (done) return; done = true; alive = false; cancelAnimationFrame(raf);
      removeEventListener("resize", size); removeEventListener("keydown", kd); removeEventListener("keyup", ku); document.removeEventListener("visibilitychange", vis);
      try { music && music.pause(); } catch (e) { /* rien */ }
      snd.close();
      const survived = !skipped && outcome === true;
      const st = E.settings.get("boss.stats", null) || { tries: 0, wins: 0, best: 0 };
      if (!skipped) { st.tries++; if (survived) st.wins++; st.best = Math.max(st.best, survived ? S.hp : 0); E.settings.set("boss.stats", st); }
      let reward = 0;
      if (survived && E.eco && E.eco.add) { const day = new Date().toISOString().slice(0, 10); if (E.settings.get("boss.day", "") !== day) { E.settings.set("boss.day", day); reward = E.eco.add(B.REWARD, "Survivant d'E.N.O.S.") || B.REWARD; } }
      root.classList.add("out"); setTimeout(() => root.remove(), 420);
      resolve({ survived, hp: S.hp, skipped: !!skipped, reward });
    }
    B._state = S; B._end = end;

    // ------------------------------------------------------------------ mise à jour
    function damage(n) {
      if (S.inv > 0 || S.phase !== "fight" || god) return;
      S.hp = Math.max(0, S.hp - n); S.inv = 1.0; S.hitFx = 1; S.shake = Math.max(S.shake, 10); snd.hit(); buzz(45);
      if (S.hp <= 0) lose();
    }
    function update(dt) {
      T += dt;
      S.ev.sort((a, b) => a.t - b.t); while (S.ev.length && S.ev[0].t <= T) S.ev.shift().fn();
      if (S.typed < S.text.length) { const n = Math.min(S.text.length, Math.floor((T - S.textAt) * 34 * speed)); if (n > S.typed) { S.typed = n; if (S.text[n - 1] !== " ") snd.blip(); } }
      S.inv = Math.max(0, S.inv - dt * speed); S.hitFx = Math.max(0, S.hitFx - dt * 3); S.shake *= Math.pow(0.0015, dt); S.flash = Math.max(0, S.flash - dt * 9);
      S.eyeFx = Math.max(0, S.eyeFx - dt * 1.6);
      if (S.eyeCharge > 0) S.eyeCharge = Math.min(1, S.eyeCharge + dt * speed / 1.1);
      if (S.boss > 0) S.boss = Math.min(1, S.boss + dt * speed / 1.5);
      if (S.avatar > 0) S.avatar = Math.min(1, S.avatar + dt * speed / 0.8);
      if (S.avGlitch > 0) S.avGlitch = Math.min(1, S.avGlitch + dt * speed / 0.55);
      if (S.collapse > 0) S.collapse = Math.min(1, S.collapse + dt * speed / 1.1);
      if (S.crack > 0) S.crack = Math.min(1, S.crack + dt * speed / 0.9);
      if (S.out > 0) S.out = Math.min(1, S.out + dt * speed / 0.85);
      S.glitch = Math.max(0, S.glitch - dt * 1.2);
      // le roi glisse de sa case au centre de l'arène
      if (S.phase === "intro" && !S.soulSet) { const k = easeInOut((T - 1.6) / 1.2); S.soul.x = lerp(from ? from.x : G.cx, G.cx, k); S.soul.y = lerp(from ? from.y : G.cy, G.cy, k); if (k >= 1) S.soulSet = true; }
      if (S.phase === "fight") {
        const v = G.s * 0.75 * dt; if (keys.ArrowLeft) S.soul.x -= v; if (keys.ArrowRight) S.soul.x += v; if (keys.ArrowUp) S.soul.y -= v; if (keys.ArrowDown) S.soul.y += v; clampSoul();
        const sr = G.cell * 0.17;                                     // petite zone de contact : esquiver doit rester juste
        for (const p of S.shots) { p.x += p.vx * dt * speed; p.y += p.vy * dt * speed; p.rot += p.vr * dt * speed; if (Math.hypot(p.x - S.soul.x, p.y - S.soul.y) < p.r + sr) { damage(p.dmg); p.dead = 1; } if (p.y > G.y0 + G.s + G.cell) p.dead = 1; }
        S.shots = S.shots.filter((p) => !p.dead);
        for (const b of S.beams) { const k = T - b.t0; if (k > b.warn && k < b.warn + b.fire && segDist(S.soul.x, S.soul.y, b.x1, b.y1, b.x2, b.y2) < b.w * 0.42 + sr) damage(b.dmg); }
        for (const z of S.zones) if (z.kind === "hot" && T - z.t0 < z.d && Math.abs(S.soul.x - cellX(z.i)) < G.cell * 0.5 + sr && Math.abs(S.soul.y - cellY(z.j)) < G.cell * 0.5 + sr) damage(z.dmg);
        for (const h of S.hands) { const k = T - h.t0; if (k > h.warn && k < h.warn + h.hold && S.soul.x > h.a - sr && S.soul.x < h.b + sr) damage(h.dmg); }
      }
      S.beams = S.beams.filter((b) => T - b.t0 < b.warn + b.fire + 0.25 / speed);
      S.zones = S.zones.filter((z) => T - z.t0 < z.d + 0.3 / speed);
      S.hands = S.hands.filter((h) => T - h.t0 < h.warn + h.hold + h.back);
      S.rings = S.rings.filter((r) => T - r.t0 < r.d);
      if (music && S.phase !== "out" && S.phase !== "lose" && music.volume < 0.85) music.volume = Math.min(0.85, music.volume + dt * 0.6);
    }

    // ------------------------------------------------------------------ dessin
    function draw() {
      x.setTransform(DPR, 0, 0, DPR, 0, 0);
      const darkK = S.phase === "dark" ? easeInOut(T / 1.4) : 1;
      x.clearRect(0, 0, W, H);
      x.fillStyle = `rgba(3,3,4,${darkK * (1 - S.out)})`; x.fillRect(0, 0, W, H);
      const sh = S.shake, ox = (Math.random() * 2 - 1) * sh, oy = (Math.random() * 2 - 1) * sh;
      x.save(); x.translate(ox, oy);
      const lv = level(), fightish = S.boss > 0;
      if (fightish) drawBoss(lv);
      if (S.avatar > 0 && avatar) drawAvatar();
      if (S.phase !== "dark" || T > 1.2) drawArena();
      drawHazards();
      drawSoul();
      x.restore();
      drawText();
      if (fightish && S.phase !== "out") drawHud();
      // éclairs pourpres, voile de coup, grain, lignes, fondu de sortie
      if (S.flash > 0) { x.fillStyle = S.flashCol; x.globalAlpha = S.flash * 0.92; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
      if (S.hitFx > 0) { const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, "rgba(255,0,30,0)"); g.addColorStop(1, `rgba(255,0,30,${0.45 * S.hitFx})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      if (darkK > 0.2) {
        x.globalAlpha = 0.05 * darkK * (1 - S.out); x.fillStyle = x.createPattern(grain[Math.floor(T * 24) % 4], "repeat"); x.save(); x.translate(Math.random() * 160, Math.random() * 160); x.fillRect(-160, -160, W + 320, H + 320); x.restore();
        x.globalAlpha = 0.22 * darkK * (1 - S.out); x.fillStyle = x.createPattern(scan, "repeat"); x.save(); x.translate(0, (T * 18) % 4); x.fillRect(0, -4, W, H + 8); x.restore(); x.globalAlpha = 1;
      }
    }
    function drawBoss(lv) {
      const b = bossBox(), up = easeOut(S.boss), a = cl(S.boss * 2.2) * (1 - S.collapse * 0.9) * (1 - S.out);
      // fond : halo pourpre et mur de télés presque éteint
      const g = x.createRadialGradient(W / 2, b.y + b.h * 0.25, 10, W / 2, b.y + b.h * 0.25, Math.max(W, H) * 0.7);
      g.addColorStop(0, `rgba(120,0,14,${0.38 * a})`); g.addColorStop(0.55, `rgba(40,0,6,${0.22 * a})`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      if (murs) { x.globalAlpha = 0.13 * a; const mw = W * 1.25, mh = mw * murs.height / murs.width; x.drawImage(murs, W / 2 - mw / 2, b.y - mh * 0.05 + (1 - up) * 40, mw, mh); x.globalAlpha = 1; }
      // couronne de câbles derrière la tête, mains de part et d'autre
      if (couronne) { const e0 = eyePos(), cw = b.w * 0.95, ch = cw * couronne.height / couronne.width; x.globalAlpha = a; x.drawImage(couronne, e0.x - cw / 2, b.y + b.h * 0.035 - ch * 0.78 - (1 - up) * 90 + Math.sin(T * 1.1) * 3, cw, ch); x.globalAlpha = 1; }
      drawHandsIdle(b, a, up);
      // le buste (glitch par tranches au moment où il recule)
      if (corps) {
        x.globalAlpha = a;
        if (S.glitch > 0.02 || S.collapse > 0) { const n = 14; for (let i = 0; i < n; i++) { const sy = (corps.height / n) * i, dy = b.y + (b.h / n) * i, off = (Math.random() * 2 - 1) * b.w * 0.08 * (S.glitch + S.collapse); x.drawImage(corps, 0, sy, corps.width, corps.height / n, b.x + off, dy, b.w, b.h / n + 1); } }
        else x.drawImage(corps, b.x, b.y, b.w, b.h);
        x.globalAlpha = 1;
      }
      // l'œil : lueur additive, bat avec les basses de la musique, s'embrase avant les attaques
      const e = eyePos(), k = (0.55 + 0.6 * lv + 1.2 * S.eyeFx + 2.2 * S.eyeCharge) * a;
      x.save(); x.globalCompositeOperation = "lighter";
      const r = e.r * (2.2 + 1.6 * S.eyeCharge + 0.6 * lv);
      const eg = x.createRadialGradient(e.x, e.y, 0, e.x, e.y, r * 2.4); eg.addColorStop(0, `rgba(255,80,80,${cl(0.55 * k)})`); eg.addColorStop(0.25, `rgba(255,20,40,${cl(0.35 * k)})`); eg.addColorStop(1, "rgba(255,0,20,0)");
      x.fillStyle = eg; x.beginPath(); x.arc(e.x, e.y, r * 2.4, 0, 7); x.fill();
      x.fillStyle = `rgba(255,235,230,${cl(0.5 * k)})`; x.beginPath(); x.arc(e.x, e.y, e.r * 0.28, 0, 7); x.fill();
      x.restore();
      if (S.eyeCharge > 0) { x.fillStyle = `rgba(0,0,0,${0.35 * S.eyeCharge})`; x.fillRect(0, 0, W, H); }
    }
    function drawHandsIdle(b, a, up) {
      // repos : les mains flottent de chaque côté du buste ; pendant un coup de poing, elles sont dessinées dans l'arène (drawHazards)
      const busy = S.hands.length > 0, hw = Math.min(W * 0.5, b.w * 0.75);
      for (const [img, sd] of [[mg, -1], [md, 1]]) {
        if (!img || (busy && S.hands.some((h) => h.side === (sd < 0 ? "l" : "r")))) continue;
        const hh = hw * img.height / img.width, bx = W / 2 + sd * (b.w * 0.42 + hw * 0.18) - hw / 2, by = b.y + b.h * 0.55 + Math.sin(T * 1.3 + sd) * 8 + (1 - up) * 160 * (sd < 0 ? 1 : 1.2);
        x.globalAlpha = a; x.drawImage(img, bx + sd * (1 - up) * W * 0.4, by, hw, hh); x.globalAlpha = 1;
      }
    }
    function drawAvatar() {
      // avant la transformation : le petit œil d'E.N.O.S. (son avatar de l'application), qui se dérègle
      const k = easeOut(S.avatar), s = Math.min(W * 0.26, 120), cx = W / 2, cy = G.y0 - G.cell * 3.1;
      x.globalAlpha = k;
      if (S.avGlitch > 0) { const n = 10; for (let i = 0; i < n; i++) { const off = (Math.random() * 2 - 1) * s * 0.4 * S.avGlitch; x.drawImage(avatar, 0, avatar.height / n * i, avatar.width, avatar.height / n, cx - s / 2 + off, cy - s / 2 + s / n * i, s, s / n + 1); } }
      else x.drawImage(avatar, cx - s / 2, cy - s / 2 + Math.sin(T * 2) * 3, s, s);
      x.globalAlpha = 1;
    }
    function drawArena() {
      const k = S.phase === "dark" ? 0 : easeOut((T - 1.7) / 0.9) * (1 - S.out) * (S.phase === "lose" ? 1 - S.crack * 0.5 : 1);
      if (k <= 0) return;
      const { x0, y0, s, cell } = G;
      x.globalAlpha = k;
      // cases : damier à peine visible (l'arène EST un échiquier)
      x.fillStyle = "rgba(255,255,255,0.028)"; for (let j = 0; j < 8; j++) for (let i = (j % 2); i < 8; i += 2) x.fillRect(x0 + i * cell, y0 + j * cell, cell, cell);
      // cadre : trait fin papier + équerres épaisses aux coins + lueur rouge
      x.save(); x.shadowColor = "rgba(255,30,50,0.55)"; x.shadowBlur = 16; x.strokeStyle = "rgba(239,234,223,0.75)"; x.lineWidth = 1.5; x.strokeRect(x0, y0, s, s); x.restore();
      x.strokeStyle = PAPER; x.lineWidth = 3.5; const c = cell * 0.7;
      for (const [px, py, dx, dy] of [[x0, y0, 1, 1], [x0 + s, y0, -1, 1], [x0, y0 + s, 1, -1], [x0 + s, y0 + s, -1, -1]]) { x.beginPath(); x.moveTo(px + dx * c, py); x.lineTo(px, py); x.lineTo(px, py + dy * c); x.stroke(); }
      x.globalAlpha = 1;
    }
    function drawHazards() {
      const cell = G.cell;
      // marques et cases visées
      for (const z of S.zones) {
        const k = (T - z.t0) / z.d;
        if (z.kind === "mark" && k < 1) { x.fillStyle = `rgba(255,34,54,${0.4 + 0.4 * Math.sin(T * 40)})`; x.fillRect(z.x - cell * 0.32, z.y - 3, cell * 0.64, 3); }
        if (z.kind === "knight") {
          const cx = cellX(z.i), cy = cellY(z.j);
          if (k < 1) {
            x.strokeStyle = `rgba(255,34,54,${0.35 + 0.5 * k})`; x.lineWidth = 2; x.setLineDash([5, 4]); x.strokeRect(cx - cell / 2 + 2, cy - cell / 2 + 2, cell - 4, cell - 4); x.setLineDash([]);
            x.fillStyle = `rgba(255,34,54,${0.12 * k})`; x.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
            // le cavalier saute en L (arc) depuis le haut
            const e = easeIn(k), px = lerp(z.fx, cx, e), py = lerp(z.fy, cy, e) - Math.sin(Math.PI * e) * cell * 1.6, sp = SPR.knight;
            x.drawImage(sp, px - sp.width / 2, py - sp.height / 2);
          } else if (k < 1.5) { const sp = SPR.knight; x.globalAlpha = 1 - (k - 1) * 2; x.drawImage(sp, cx - sp.width / 2, cy - sp.height / 2); x.globalAlpha = 1; }
        }
        if (z.kind === "hot" && k < 1) { x.fillStyle = `rgba(255,60,70,${0.55 * (1 - k)})`; x.fillRect(cellX(z.i) - cell / 2, cellY(z.j) - cell / 2, cell, cell); }
      }
      for (const r of S.rings) { const k = (T - r.t0) / r.d; x.strokeStyle = `rgba(255,60,70,${1 - k})`; x.lineWidth = 3 * (1 - k) + 0.5; x.beginPath(); x.arc(r.x, r.y, cell * (0.4 + 1.6 * easeOut(k)), 0, 7); x.stroke(); }
      // rayons (tours, fous, œil)
      for (const b of S.beams) {
        const k = T - b.t0, ang = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
        if (b.icon && SPR[b.icon]) {                               // la pièce qui tire, au bord de l'arène
          const sp = SPR[b.icon], inK = easeOut(k / 0.25), outK = 1 - cl((k - b.warn - b.fire) / 0.25);
          let px, py; if (b.icon === "rook") { if (b.from[1] === 0) { px = b.from[0] < 0 ? G.x0 - cell * 0.75 : G.x0 + G.s + cell * 0.75; py = b.y1; } else { px = b.x1; py = G.y0 - cell * 0.75; } }
          else { px = b.x1 + Math.cos(ang) * (G.s * 1.6 - G.s * 0.55 * Math.SQRT2 * 0.62); py = b.y1 + Math.sin(ang) * (G.s * 1.6 - G.s * 0.55 * Math.SQRT2 * 0.62); px = cl(px, G.x0 - cell * 0.7, G.x0 + G.s + cell * 0.7); py = cl(py, G.y0 - cell * 0.7, G.y0 + G.s + cell * 0.7); }
          x.globalAlpha = inK * outK; x.drawImage(sp, px - sp.width / 2, py - sp.height / 2); x.globalAlpha = 1;
        }
        if (k < b.warn) {                                           // avertissement : trait qui clignote de plus en plus vite
          const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(k * (10 + 40 * k / b.warn)));
          x.strokeStyle = `rgba(255,34,54,${a})`; x.lineWidth = 1.5; x.setLineDash([10, 7]); x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke(); x.setLineDash([]);
          x.strokeStyle = `rgba(255,34,54,${0.08 + 0.1 * k / b.warn})`; x.lineWidth = b.w * (k / b.warn); x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke();
        } else {
          const f = k - b.warn, grow = easeOut(f / 0.05), fade = f > b.fire ? 1 - cl((f - b.fire) / 0.22) : 1, w = b.w * grow * (f > b.fire ? fade : 1 + 0.06 * Math.sin(T * 60));
          x.save(); x.globalCompositeOperation = "lighter"; x.lineCap = "butt";
          for (const [lw, col] of [[1.6, `rgba(255,0,30,${0.22 * fade})`], [1.0, `rgba(255,30,50,${0.55 * fade})`], [0.45, `rgba(255,170,170,${0.8 * fade})`], [0.16, `rgba(255,255,255,${0.95 * fade})`]]) { x.strokeStyle = col; x.lineWidth = Math.max(0.5, w * lw); x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke(); }
          x.restore();
        }
      }
      // pions qui tombent
      for (const p of S.shots) { const sp = SPR[p.img]; x.save(); x.translate(p.x, p.y); x.rotate(p.rot * 0.25); x.drawImage(sp, -sp.width / 2, -sp.height / 2); x.restore(); }
      // coups de poing : ombre d'avertissement puis la main qui traverse l'arène
      for (const h of S.hands) {
        const k = T - h.t0, img = h.side === "l" ? mg : md; if (!img) continue;
        if (k < h.warn) { const a = 0.1 + 0.2 * (0.5 + 0.5 * Math.sin(k * 30)); x.fillStyle = `rgba(255,34,54,${a})`; x.fillRect(h.a, G.y0, h.b - h.a, G.s); }
        const inK = k < h.warn ? 0 : k < h.warn + 0.09 ? easeIn((k - h.warn) / 0.09) : k < h.warn + h.hold ? 1 : 1 - easeInOut((k - h.warn - h.hold) / h.back);
        const hw = Math.max(h.b - h.a, G.s * 0.5) * 1.25, hh = hw * img.height / img.width, y = G.cy - hh / 2;
        const xIn = h.side === "l" ? h.b - hw : h.a, xOut = h.side === "l" ? -hw - 10 : W + 10;
        if (inK > 0) { x.drawImage(img, lerp(xOut, xIn, inK), y, hw, hh); if (k > h.warn && k < h.warn + h.hold) { x.fillStyle = "rgba(255,40,60,0.14)"; x.fillRect(h.a, G.y0, h.b - h.a, G.s); } }
      }
    }
    function drawSoul() {
      const sp = S.inv > 0 && Math.floor(T * 14) % 2 ? SPR.kingHit : SPR.king;
      if (S.phase === "dark") { const k = from ? from.s / (G.cell * 0.78) : 1, a = easeInOut(T / 1.2); x.globalAlpha = a; x.drawImage(sp, S.soul.x - sp.width * k / 2, S.soul.y - sp.height * k / 2, sp.width * k, sp.height * k); x.globalAlpha = 1; return; }
      if (S.phase === "intro" && !S.soulSet) { const k0 = from ? from.s / (G.cell * 0.78) : 1, k = lerp(k0, 1, easeInOut((T - 1.6) / 1.2)); x.drawImage(sp, S.soul.x - sp.width * k / 2, S.soul.y - sp.height * k / 2, sp.width * k, sp.height * k); return; }
      if (S.phase === "lose") {                                     // le roi se fend en deux, des éclats tombent
        const c = easeOut(S.crack), half = sp.width / 2;
        x.save(); x.globalAlpha = 1 - cl((S.crack - 0.6) / 0.4);
        x.drawImage(sp, 0, 0, half, sp.height, S.soul.x - half - c * G.cell * 0.5, S.soul.y - sp.height / 2 + c * c * G.cell, half, sp.height);
        x.drawImage(sp, half, 0, half, sp.height, S.soul.x + c * G.cell * 0.5, S.soul.y - sp.height / 2 + c * c * G.cell * 1.3, half, sp.height);
        x.restore();
        x.fillStyle = PAPER; for (const p of S.parts) { const t = T - p.t0; x.globalAlpha = cl(1 - t / 1.2); x.fillRect(p.x + p.vx * t, p.y + p.vy * t + 900 * t * t * (G.cell / 50), p.r, p.r); } x.globalAlpha = 1;
        return;
      }
      if (S.out > 0) x.globalAlpha = 1 - S.out;
      x.drawImage(sp, S.soul.x - sp.width / 2, S.soul.y - sp.height / 2); x.globalAlpha = 1;
    }
    function drawText() {
      if (!S.text) return;
      const fs = Math.round(Math.min(24, W * 0.052)), maxW = Math.min(W - 32, G.s + G.cell * 1.5);
      x.font = `600 ${fs}px Inter, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      // coupure en lignes sur le texte ENTIER (les lignes ne sautent pas pendant la frappe), puis on n'affiche que ce qui est tapé
      const lines = []; let cur = "";
      for (const w of S.text.split(" ")) { const t = cur ? cur + " " + w : w; if (cur && x.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
      lines.push(cur);
      const lh = fs * 1.3, jit = S.phase === "intro" || S.wave === WAVES.length - 1 ? 0.6 : 0;
      let left = S.typed, y0 = S.textY - (lines.length - 1) * lh;
      lines.forEach((ln, i) => {
        const part = ln.slice(0, Math.max(0, left)); left -= ln.length + 1; const y = y0 + i * lh;
        if (!part) return;
        x.fillStyle = "rgba(0,0,0,0.7)"; x.fillText(part, W / 2 + 2, y + 2);
        x.fillStyle = PAPER; x.fillText(part, W / 2 + (Math.random() - 0.5) * jit, y + (Math.random() - 0.5) * jit);
      });
    }
    function drawHud() {
      const y = G.y0 + G.s + Math.max(26, G.cell * 0.55), w = G.s, x0 = G.x0, fs = Math.round(Math.min(17, W * 0.04));
      x.font = `700 ${fs}px Rajdhani, Inter, sans-serif`; x.textBaseline = "middle"; x.textAlign = "left";
      x.fillStyle = PAPER; x.fillText("ROI", x0, y);
      const bx = x0 + fs * 2.4, bw = w * 0.52, bh = Math.max(9, fs * 0.6);
      x.fillStyle = "rgba(255,255,255,0.08)"; x.fillRect(bx, y - bh / 2, bw, bh);
      const k = S.hp / B.HP; x.fillStyle = k > 0.35 ? PAPER : RED; x.fillRect(bx, y - bh / 2, bw * k, bh);
      x.fillStyle = PAPER; x.fillText(`${S.hp} / ${B.HP}`, bx + bw + fs * 0.6, y);
      x.textAlign = "right"; x.fillStyle = RED; x.fillText("E.N.O.S.", x0 + w, y);
      // progression : sept segments, un par vague
      const py = y + Math.max(18, fs * 1.3), n = WAVES.length, gap = 4, sw = (w - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) { const done2 = i < S.wave || S.phase === "win" ? 1 : i === S.wave ? cl((T - S.waveT) / (WAVES[i].d / speed)) : 0; x.fillStyle = "rgba(255,255,255,0.10)"; x.fillRect(x0 + i * (sw + gap), py, sw, 2); x.fillStyle = "rgba(239,234,223,0.75)"; x.fillRect(x0 + i * (sw + gap), py, sw * done2, 2); }
    }

    // ------------------------------------------------------------------ boucle
    function loop() {
      if (!alive || paused) return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000) * speed; last = now;
      update(dt); draw();
      if (S.phase === "out" && S.out >= 1 && !done) { end(false); return; }
      raf = requestAnimationFrame(loop);
    }
    setTimeout(() => skip.classList.add("on"), 2200);
    if (o._wave != null) { S.phase = "fight"; S.boss = 1; S.soulSet = true; S.soul.x = G.cx; S.soul.y = G.cy; S.wave = o._wave - 1; T = 2; nextWave(); }   // tests : directement à une vague
    else intro();
    loop();
  }
})();
