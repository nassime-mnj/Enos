"use strict";
// LE BOSS E.N.O.S. — demande du propriétaire (18 décembre 2026) : « si tu fais pat dans une partie, E.N.O.S. apparaît, toute l'interface devient
// noire, il se transforme en boss ; à la place d'un cœur, c'est le roi. Bien meilleure qualité, ça ne doit pas faire mème. »
// Retour du propriétaire sur la première version (buste à tête-télé) : « utilise juste l'asset d'E.N.O.S. qui te rend visite quand tu gaffes, upgrade
// les VFX et la logique ; les lasers sortent de canons sci-fi qui se PROJETTENT ». Donc :
//
//   E.enosBoss.run({ board, sq, color }) → Promise<{ survived, hp, skipped, reward }>
//     board : l'échiquier (#df-board), sq : la case du ROI DU JOUEUR (il s'en détache), color : « w » / « b » (ses pièces = son skin).
//   Le boss = l'œil d'E.N.O.S. de sa visite (js/enos_peek.js), dessiné par E.animIcons.draw (cadre d'origine + œil vivant : humeurs scan / lock /
//   alert / talk, regard qui suit le roi), en grand, entouré de ses effets : halo qui bat sur la musique, anneaux segmentés, coque hexagonale,
//   particules en orbite (aspirées pendant les charges), arcs électriques, onde de choc.
//   Déroulé : l'interface s'éteint autour du roi → le roi glisse au centre → E.N.O.S. glisse depuis le bord droit comme quand il vient voir une gaffe,
//   regarde le roi, regarde le joueur, parle → il se dérègle, trois éclairs pourpres, il monte au centre et grandit, ses anneaux se déploient
//   → combat : le roi = l'âme qu'on déplace au doigt (déplacement RELATIF, on ne cache jamais le roi sous le doigt) dans l'arène 8 × 8 ;
//   8 vagues CALÉES SUR LA MUSIQUE (grille BPM / M0 ci-dessous, horloge = position réelle de la piste) : pions qui tombent, canons des rangées /
//   colonnes (ils chargent pendant la montée et tirent sur le drop), fous qui RICOCHENT, cavaliers qui sautent sur ta case, murs de TOURS à un seul
//   passage (+ ronde des canons), le DAMIER sur la pause (« Respire » : une case sur deux s'embrase en rythme), la dame (toutes les pièces, 2e drop),
//   l'œil (il tire lui-même ; triple tir sur l'accent final). Bloom « HDR ». Canons : ils se PROJETTENT (apparition holographique), pivotent, chargent, s'ouvrent et tirent
//   (recul), puis s'effacent ; dessinés en vectoriel en attendant les dessins commandés à ChatGPT (android/art/boss/BRIEF_canons_laser_GPT.md ;
//   à l'arrivée : img/boss/canon_ferme.webp, canon_ouvert.webp, CANON_IMG ci-dessous). 20 points de vie.
//   Fin : victoire (il se dérègle et se retire, « je m'en souviendrai ») ou défaite (le roi se fend). Le résultat de la partie ne change JAMAIS.
//   Mécanique d'esquive en « âme » = un genre de jeu ; personnage, attaques, effets, sons et textes sont à nous.
//   Musique : audio/boss/enos_boss.mp3 (remix fourni par le propriétaire, usage perso : À REMPLACER avant toute publication) sinon l'OST d'E.N.O.S. ; sons synthétisés (WebAudio).
//   Récompense : B.REWARD Enyx à la première victoire du jour (js/eco.js). Réglage « defi.boss » (Réglages › E.N.O.S.), coupé = pat ordinaire.
//   La boucle s'endort quand l'application passe en arrière-plan (règle d'économie d'énergie de la 1.177).
(() => {
  const E = (window.ENOS = window.ENOS || {});
  const B = (E.enosBoss = {});
  const A = (p) => (E.assetBase || "") + p;
  // canons dessinés par ChatGPT (android/art/boss/canons/ : originaux 1024 px ; ici 512 px), pointés vers la DROITE ; anneau et étincelles sur fond noir = lumière additive
  const CANON_IMG = { ferme: "img/boss/canon_ferme.webp", charge: "img/boss/canon_charge.webp", ouvert: "img/boss/canon_ouvert.webp", anneau: "img/boss/canon_anneau_projection.webp", etincelles: "img/boss/canon_etincelles.webp" };
  // GRILLE DE LA MUSIQUE (audio/boss/enos_boss.mp3), mesurée sur le signal : 190 BPM fixe, premier temps à 0,03 s ; mesure = 4 temps (1,263 s).
  // Sections (mesures) : 0-5 intro, 6 premier coup, 14-17 montée calme, 18-41 DROP 1, 42-55 pause, 56-77 DROP 2 (accent fort mesure 72), 78 pause.
  // Changer de musique = refaire cette grille ET la table des vagues (WAVES : mesures de début et de fin).
  const BPM = 190, BEAT = 60 / BPM, BAR = 4 * BEAT, M0 = 0.03;
  const bt = (bar, beat = 0) => M0 + bar * BAR + beat * BEAT;
  B.GRID = { BPM, M0, bt };
  const RED = "#ff2236", CRIMSON = "#b0081a", PAPER = "#efeadf";
  B.REWARD = 150;
  B.HP = 20;
  B.on = () => E.settings.get("defi.boss", true) !== false && !(E.enosMem && E.enosMem.gone && E.enosMem.gone());

  // ------------------------------------------------------------------ textes (secs, ego absolu, jamais de référence religieuse)
  const L = {
    intro: ["Pat.", "Tu avais gagné.", "Et tu n'as pas su finir.", "Alors c'est moi qui finis."],
    introPrime: ["Pat.", "Nasko Prime t'a enfermé.", "Plus une case. Plus un coup.", "Maintenant, c'est moi."],      // pat donné PAR Nasko Prime (o.by = "prime")
    waves: ["Les pions d'abord. Comme toi.", "Une rangée. Une colonne. Aucune sortie.", "Les fous. Ils rebondissent. Toi, non.", "Le cavalier. Tu ne l'as pas vu venir non plus.", "Les tours. Un seul passage.", "Respire. Une case sur deux.", "La dame. Tout à la fois.", "Regarde-moi."],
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
  const back = (t) => { t = cl(t); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const load = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = A(src); });
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1; const t = cl(((px - x1) * dx + (py - y1) * dy) / l); const qx = x1 + t * dx - px, qy = y1 + t * dy - py; return Math.sqrt(qx * qx + qy * qy); };
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------------ sons (synthèse : aucun fichier, aucun réseau)
  function Snd(on) {
    let ac = null, master = null;
    try { if (on) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination); } } catch (e) { ac = null; }
    const noise = (() => { if (!ac) return null; const b = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
    const tone = (type, f0, f1, dur, peak, a = 0.005) => { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); env(g, t, a, peak, dur); o.connect(g).connect(master); o.start(t); o.stop(t + a + dur + 0.05); };
    const burst = (ft, f, q, dur, peak, a = 0.004) => { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; fl.type = ft; fl.frequency.value = f; fl.Q.value = q; env(g, t, a, peak, dur); s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + a + dur + 0.05); };
    const syn = {
      heart() { tone("sine", 70, 38, 0.32, 0.9); setTimeout(() => tone("sine", 62, 34, 0.26, 0.55), 170); },
      blip() { tone("triangle", 520 + Math.random() * 60, 480, 0.035, 0.05); },
      whoosh() { burst("bandpass", 700, 0.8, 0.35, 0.35, 0.08); },
      flash() { burst("lowpass", 900, 0.7, 0.55, 0.8); tone("sine", 90, 28, 0.9, 1.0); },
      boom() { burst("lowpass", 400, 0.8, 1.1, 1.0, 0.01); tone("sine", 60, 24, 1.4, 1.0); },
      warp() { tone("sine", 1400, 300, 0.16, 0.06, 0.01); burst("highpass", 5000, 0.7, 0.1, 0.08); },
      charge() { tone("sawtooth", 90, 520, 0.5, 0.05, 0.4); },
      beam() { burst("bandpass", 1800, 0.9, 0.28, 0.35); tone("square", 140, 70, 0.3, 0.08); },
      big() { burst("lowpass", 1200, 0.7, 0.7, 0.7); tone("sawtooth", 110, 40, 0.8, 0.2); },
      thud() { burst("lowpass", 260, 1, 0.3, 0.7); tone("sine", 110, 40, 0.3, 0.6); },
      hit() { burst("highpass", 1200, 0.7, 0.18, 0.6); tone("square", 220, 55, 0.22, 0.25); },
      eye() { tone("sawtooth", 60, 600, 1.1, 0.12, 0.9); },
      shatter() { burst("highpass", 2400, 0.5, 0.9, 0.9); tone("triangle", 900, 120, 0.7, 0.25); },
      glitch() { burst("bandpass", 3200, 4, 0.12, 0.25); },
      slide() { burst("lowpass", 600, 0.7, 0.5, 0.5, 0.05); tone("sawtooth", 80, 50, 0.5, 0.15); },
      bounce() { tone("triangle", 760, 380, 0.08, 0.12); },
      tile() { burst("bandpass", 900, 2, 0.18, 0.45); tone("square", 180, 90, 0.15, 0.12); },
    };
    // SFX ElevenLabs (audio/boss/sfx.js, android/tools/gen_boss_sfx.py) : même clé que la synthèse ; absents → la synthèse joue
    const buf = {};
    if (ac) {
      const decode = () => { const d = E.bossSfx || {}; Object.keys(d).forEach((k) => { try { const b = atob(d[k]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); ac.decodeAudioData(u.buffer, (ab) => { buf[k] = ab; }, () => {}); } catch (e) { /* synthèse */ } }); };
      if (E.bossSfx) decode();
      else { const sc = document.createElement("script"); sc.src = A("audio/boss/sfx.js"); sc.onload = decode; sc.onerror = () => sc.remove(); document.head.appendChild(sc); }
    }
    const out = {
      ac,
      resume() { try { ac && ac.state === "suspended" && ac.resume(); } catch (e) { /* rien */ } },
      close() { try { ac && ac.close(); } catch (e) { /* rien */ } },
      has: (k) => !!buf[k],
    };
    Object.keys(syn).forEach((k) => { out[k] = () => { if (!ac) return; if (!buf[k]) return syn[k](); const s = ac.createBufferSource(); s.buffer = buf[k]; s.connect(master); s.start(); }; });
    return out;
  }

  // ------------------------------------------------------------------ sprites des pièces (préparés une fois : lueurs comprises, jamais de shadowBlur par image)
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
    const AI = E.animIcons;
    const of = (c, k) => (E.skins && E.skins.of ? E.skins.of(c, k) : `img/chess/${c}${k}.png`);
    let from = null;                                                // où est le roi au départ (il se détache de l'échiquier)
    try { const q = o.board && o.sq && o.board.querySelector(`[data-sq="${o.sq}"]`); if (q) { const r = q.getBoundingClientRect(); from = { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width * 0.86 }; } } catch (e) { /* départ au centre */ }
    const KC = Object.keys(CANON_IMG);
    const [enosImg, king, pawn, knight, rook, bishop, ...ci] = await Promise.all([(AI && AI.IDS.enos.img) || "img/bots/enos.png", of(color, "k"), of("b", "p"), of("b", "n"), of("b", "r"), of("b", "b"), ...KC.map((k) => CANON_IMG[k])].map(load));
    const CI = {}; KC.forEach((k, i) => { CI[k] = ci[i]; });
    const hasCI = !!(CI.ferme && CI.charge && CI.ouvert);

    // la musique de la partie se tait (la partie est finie : le pat reste une nulle)
    try { if (E.chessOst) E.chessOst.stop(); if (E._fish) E._fish.pause(); } catch (e) { /* rien */ }

    const root = document.createElement("div"); root.className = "eboss"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "E.N.O.S.");
    const cv = document.createElement("canvas"); cv.className = "eboss-cv"; root.appendChild(cv);
    const skip = document.createElement("button"); skip.className = "eboss-skip"; skip.type = "button"; skip.textContent = "PASSER"; root.appendChild(skip);
    document.body.appendChild(root);
    const x = cv.getContext("2d");
    let W = 0, H = 0, DPR = 1;
    const size = () => { DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + "px"; cv.style.height = H + "px"; layout(); };
    // ---- mise en page : E.N.O.S. en haut, l'arène carrée 8 × 8 en bas, la vie dessous
    const G = { s: 0, cx: 0, cy: 0, x0: 0, y0: 0, cell: 0, ox: 0, oy: 0, os: 0 };
    let SPR = {};
    function layout() {
      G.s = Math.round(Math.min(W * 0.74, H * 0.38, 400)); G.cell = G.s / 8;
      G.cx = W / 2; G.cy = H - G.s / 2 - Math.max(84, H * 0.11); G.x0 = G.cx - G.s / 2; G.y0 = G.cy - G.s / 2;
      const top = Math.max(18, H * 0.04), bottom = G.y0 - G.cell * 1.9;               // place du texte entre E.N.O.S. et l'arène
      G.os = Math.max(110, Math.min(W * 0.5, (bottom - top) * 0.66)); G.ox = W / 2; G.oy = top + (bottom - top) / 2;
      const c = G.cell;
      SPR = {
        king: sprite(king, c * 0.78, "#ffffff", c * 0.32, 0.55), kingHit: sprite(king, c * 0.78, RED, c * 0.32, 0.4),
        pawn: sprite(pawn, c * 0.82, RED, c * 0.18, 0.6), knight: sprite(knight, c * 1.15, RED, c * 0.24, 0.6),
        rook: sprite(rook, c * 0.84, RED, c * 0.18, 0.6), bishop: sprite(bishop, c * 0.8, RED, c * 0.18, 0.6),
      };
    }
    // ---- « HDR » : bloom par réduction (1/4 puis 1/12) recomposé en lumière additive ; ce qui brille déborde, le noir reste noir
    const bl1 = document.createElement("canvas"), bl2 = document.createElement("canvas"), b1 = bl1.getContext("2d"), b2 = bl2.getContext("2d");
    const sizeBloom = () => { bl1.width = Math.max(8, Math.round(W / 4)); bl1.height = Math.max(8, Math.round(H / 4)); bl2.width = Math.max(4, Math.round(W / 12)); bl2.height = Math.max(4, Math.round(H / 12)); };
    size(); sizeBloom();
    addEventListener("resize", size); addEventListener("resize", sizeBloom);
    // ---- grain et lignes de balayage (préparés une fois)
    const grain = [0, 1, 2, 3].map(() => { const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d"), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; });
    const scan = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 4; const g = c.getContext("2d"); g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, 4, 1); return c; })();

    const snd = Snd(sound);
    // ---- musique : la piste du propriétaire si elle est là, sinon l'OST d'E.N.O.S.
    let music = null, an = null, anBuf = null;
    const startMusic = (off) => {
      if (!sound || music) return;
      try {
        music = new Audio(A("audio/boss/enos_boss.mp3") + "#t=" + off.toFixed(3)); music.loop = true; music.volume = 0;
        music.addEventListener("loadedmetadata", () => { try { if (!music._fb && music.currentTime < off - 0.4) music.currentTime = off; } catch (e) { /* rien */ } });
        music.onerror = () => { if (music && !music._fb) { music._fb = 1; music.src = A("audio/enos/ost.mp3"); music.play().catch(() => {}); } };
        if (snd.ac) { try { const srcN = snd.ac.createMediaElementSource(music); an = snd.ac.createAnalyser(); an.fftSize = 256; anBuf = new Uint8Array(an.frequencyBinCount); srcN.connect(an); an.connect(snd.ac.destination); } catch (e) { an = null; } }
        music.play().catch(() => {});
      } catch (e) { music = null; }
    };
    const level = () => { if (!an) return 0.45 + 0.25 * Math.sin(T * 9.1); an.getByteFrequencyData(anBuf); let s = 0; for (let i = 1; i < 10; i++) s += anBuf[i]; return cl(s / (9 * 255) * 1.25); };

    // ------------------------------------------------------------------ état
    let T = 0, last = performance.now(), raf = 0, alive = true, paused = false, done = false;
    const S = {
      phase: "dark",                  // dark → intro → fight → win | lose → out
      soul: { x: 0, y: 0 }, hp: B.HP, inv: 0, hitFx: 0, shake: 0, flash: 0, flashCol: CRIMSON,
      // E.N.O.S. : peek (0 → 1 : il glisse depuis la droite), tr (0 → 1 : il monte au centre et grandit), humeur et regard
      peek: 0, tr: 0, mood: "scan", moodAt: 0, look: "free", charge: 0, fire: 0, glitch: 0, retreat: 0,
      text: "", typed: 0, textAt: 0, textY: 0, textOff: 0,
      shots: [], beams: [], cannons: [], zones: [], rings: [], parts: [], sparks: [], bolts: [],
      wave: -1, waveT: 0, ev: [], evM: [], m0T: null, mOff: 0, crack: 0, out: 0, boltAt: 0,
    };
    const at = (dt, fn) => S.ev.push({ t: T + dt / speed, fn });
    // horloge MUSICALE : position dans la piste (réelle quand la musique joue, sinon déduite du temps du jeu) ; les attaques tombent sur les temps
    const mnow = () => (S.m0T == null ? -1 : S.mOff + (T - S.m0T));
    const atM = (m, fn) => S.evM.push({ m, fn });
    const atB = (bar, beat, fn) => atM(bt(bar, beat), fn);
    const clock = (off) => { S.mOff = off; S.m0T = T; startMusic(off); };
    const say = (s, y) => { S.text = s; S.typed = 0; S.textAt = T; S.textY = y; S.textOff = 0; };
    const mood = (m) => { if (S.mood !== m) { S.mood = m; S.moodAt = T; } };
    const textY = () => G.y0 - G.cell * 0.6;

    // ------------------------------------------------------------------ commandes : déplacement RELATIF de l'âme (doigt, souris, flèches, ZQSD / WASD)
    let drag = null; const keys = {};
    const clampSoul = () => { const m = G.cell * 0.32; S.soul.x = cl(S.soul.x, G.x0 + m, G.x0 + G.s - m); S.soul.y = cl(S.soul.y, G.y0 + m, G.y0 + G.s - m); };
    cv.addEventListener("pointerdown", (e) => { snd.resume(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* rien */ } if (S.phase === "intro" && S.typed < S.text.length) S.typed = S.text.length; });
    cv.addEventListener("pointermove", (e) => { if (!drag && e.pointerType === "mouse" && S.phase === "fight") { S.soul.x += (e.movementX || 0) * 1.15; S.soul.y += (e.movementY || 0) * 1.15; return clampSoul(); }   // souris (PC) : elle déplace l'âme sans clic
      if (!drag || e.pointerId !== drag.id || S.phase !== "fight") { if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; } return; } S.soul.x += (e.clientX - drag.x) * 1.15; S.soul.y += (e.clientY - drag.y) * 1.15; drag.x = e.clientX; drag.y = e.clientY; clampSoul(); });
    const up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    // flèches + ZQSD / WASD : position physique (e.code, vaut pour AZERTY et QWERTY), sinon la lettre tapée
    const KCODE = { KeyW: "ArrowUp", KeyA: "ArrowLeft", KeyS: "ArrowDown", KeyD: "ArrowRight" }, KL = { z: "ArrowUp", w: "ArrowUp", q: "ArrowLeft", a: "ArrowLeft", s: "ArrowDown", d: "ArrowRight" };
    const dir = (e) => (/^Arrow/.test(e.key) ? e.key : KCODE[e.code] || KL[String(e.key || "").toLowerCase()] || null);
    const kd = (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = dir(e); if (k) { keys[k] = 1; e.preventDefault(); } if (e.key === "Escape") end(true); };
    const ku = (e) => { const k = dir(e); if (k) delete keys[k]; };
    addEventListener("keydown", kd); addEventListener("keyup", ku);
    skip.onclick = () => end(true);
    const vis = () => { if (document.hidden) { paused = true; try { music && music.pause(); } catch (e) { /* rien */ } } else if (paused) { paused = false; last = performance.now(); try { music && S.phase !== "out" && music.play().catch(() => {}); } catch (e) { /* rien */ } loop(); } };
    document.addEventListener("visibilitychange", vis);
    const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* rien */ } };

    // ------------------------------------------------------------------ E.N.O.S. : où il est, sa taille
    function orb() {
      const p = easeOut(S.peek), k = back(S.tr), s0 = Math.min(150, W * 0.36);
      const px = W - s0 * 0.45 + (1 - p) * s0 * 1.2, py = G.y0 - G.cell * 2.6;                   // comme sa visite : au bord droit
      const xx = lerp(px, G.ox, easeInOut(S.tr)), yy = lerp(py, G.oy, easeInOut(S.tr)) + S.retreat * -H * 0.5 + Math.sin(T * 1.3) * G.os * 0.012 * S.tr;
      return { x: xx, y: yy, s: lerp(s0, G.os, k) };
    }

    // ------------------------------------------------------------------ canons : projetés, ils pivotent, chargent, s'ouvrent, tirent, s'effacent
    const CL = () => G.cell * 1.9;                                  // longueur d'un canon (à l'échelle 1)
    function cannon(mx, my, ang, warn, fire, dmg, sc = 1.15, w = G.cell * 0.92) {
      if (S.phase !== "fight") return;
      const L2 = CL() * sc, dx = Math.cos(ang), dy = Math.sin(ang);
      const c = { x: mx - dx * L2 * 0.55, y: my - dy * L2 * 0.55, ang, ang0: ang + (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 0.9), sc, t0: T, warn: warn / speed, fire: fire / speed, rs: rnd(0, TAU), fireM: mnow() + warn };   // fireM : moment du tir dans la piste (sur un temps)
      S.cannons.push(c);
      const far = Math.max(W, H) * 1.5, bk = hasCI ? L2 * 0.46 : 0;
      S.beams.push({ x1: mx - dx * bk, y1: my - dy * bk, x2: mx + dx * far, y2: my + dy * far, w, t0: T, warn: warn / speed, fire: fire / speed, dmg, c });
      snd.warp(); at(warn * 0.4, () => S.phase === "fight" && snd.charge());
      at(warn, () => { if (S.phase !== "fight") return; snd.beam(); S.shake = Math.max(S.shake, 5); for (let i = 0; i < 8; i++) S.sparks.push({ x: mx, y: my, vx: (dx * rnd(0.2, 1) + rnd(-0.6, 0.6)) * G.cell * 6, vy: (dy * rnd(0.2, 1) + rnd(-0.6, 0.6)) * G.cell * 6, t0: T, d: rnd(0.2, 0.4) }); });
    }
    const cellX = (i) => G.x0 + (i + 0.5) * G.cell, cellY = (j) => G.y0 + (j + 0.5) * G.cell;
    const soulCell = () => [cl(Math.floor((S.soul.x - G.x0) / G.cell), 0, 7), cl(Math.floor((S.soul.y - G.y0) / G.cell), 0, 7)];
    const rowCannon = (j, warn = 0.8) => { const lft = Math.random() < 0.5; cannon(lft ? G.x0 - G.cell * 0.25 : G.x0 + G.s + G.cell * 0.25, cellY(j), lft ? 0 : Math.PI, warn, BEAT, 4); };
    const colCannon = (i, warn = 0.8) => cannon(cellX(i), G.y0 - G.cell * 0.25, Math.PI / 2, warn, BEAT, 4);
    const diagCannon = (cx, cy, dx, dy, warn = 0.85) => {          // ligne passant par (cx, cy) de direction (dx, dy) : le canon se pose juste hors de l'arène
      const n = Math.hypot(dx, dy); dx /= n; dy /= n;
      let tmax = Infinity;
      for (const [d, p, lo, hi] of [[-dx, cx, G.x0, G.x0 + G.s], [-dy, cy, G.y0, G.y0 + G.s]]) if (Math.abs(d) > 1e-6) tmax = Math.min(tmax, d > 0 ? (hi - p) / d : (lo - p) / d);
      const t = tmax + G.cell * 0.3; cannon(cx - dx * t, cy - dy * t, Math.atan2(dy, dx), warn, BEAT, 4, 1.0, G.cell * 0.8);
    };
    const aimedCannon = (th, warn = 0.75) => {                       // la ronde : posé sur un cercle autour de l'arène, il vise le roi
      const R = G.s * 0.5 + G.cell * 1.7, Rx = Math.min(R, W / 2 - G.cell * 0.8), Ry = Math.min(R, H - G.cy - G.cell * 0.8), px = G.cx + Math.cos(th) * Rx, py = G.cy + Math.sin(th) * (Math.sin(th) > 0 ? Ry : R), ang = Math.atan2(S.soul.y - py, S.soul.x - px), L2 = CL() * 1.15;
      cannon(px + Math.cos(ang) * L2 * 0.55, py + Math.sin(ang) * L2 * 0.55, ang, warn, BEAT, 4);
    };
    const eyeBeam = (spread) => {                                   // l'œil vise l'endroit où est le roi au début de l'avertissement (0,65 s : il tire sur le temps)
      if (S.phase !== "fight") return;
      const e = orb(), base = Math.atan2(S.soul.y - e.y, S.soul.x - e.x);
      for (const off of spread || [0]) { const a = base + off, far = H * 1.6; S.beams.push({ x1: e.x + Math.cos(a) * e.s * 0.2, y1: e.y + Math.sin(a) * e.s * 0.2, x2: e.x + Math.cos(a) * far, y2: e.y + Math.sin(a) * far, w: G.cell * 1.1, t0: T, warn: 0.65 / speed, fire: 0.36 / speed, dmg: 5, eye: true }); }
      mood("lock"); S.look = "soul"; S.charge = 1; snd.charge();
      at(0.65, () => { if (S.phase !== "fight") return; snd.big(); S.fire = 1; S.shake = Math.max(S.shake, 12); mood("alert"); buzz(35); });
    };
    const pawnDrop = (i, vx = 0) => { if (S.phase !== "fight") return; S.zones.push({ kind: "mark", x: cellX(i), y: G.y0, t0: T, d: 0.4 / speed }); at(0.4, () => S.phase === "fight" && S.shots.push({ img: "pawn", x: cellX(i), y: G.y0 - G.cell * 0.4, vx: vx * G.cell, vy: G.s * rnd(0.52, 0.66), r: G.cell * 0.3, dmg: 2, rot: 0, vr: rnd(-1, 1) })); };
    const knightJump = () => {
      if (S.phase !== "fight") return;
      const [i, j] = soulCell(), fx = cellX(cl(i + (Math.random() < 0.5 ? -2 : 2), 0, 7)), fy = G.y0 - G.cell * 2;
      S.zones.push({ kind: "knight", i, j, fx, fy, t0: T, d: 0.7 / speed });
      at(0.7, () => { if (S.phase !== "fight") return; snd.thud(); S.shake = Math.max(S.shake, 9); S.rings.push({ x: cellX(i), y: cellY(j), t0: T, d: 0.45 / speed }); S.zones.push({ kind: "hot", i, j, t0: T, d: 0.22 / speed, dmg: 4 }); });
    };
    // LES FOUS : lancés en diagonale depuis le haut, ils RICOCHENT sur les bords (trajectoire montrée 2 temps avant)
    const bishopAt = (bar, beat, bounces = 2) => atM(bt(bar, beat) - 2 * BEAT, () => {
      if (S.phase !== "fight") return;
      const sx = rnd(G.x0 + G.cell, G.x0 + G.s - G.cell), dir = sx < G.cx ? 1 : -1, v = G.s * 0.85, x0 = sx, y0 = G.y0 - G.cell * 0.4;
      S.zones.push({ kind: "aim", x: x0, y: y0, dx: dir * Math.SQRT1_2, dy: Math.SQRT1_2, t0: T, d: 2 * BEAT / speed });
      atM(bt(bar, beat), () => { if (S.phase !== "fight") return; snd.whoosh(); S.shots.push({ img: "bishop", x: x0, y: y0, vx: dir * v * Math.SQRT1_2, vy: v * Math.SQRT1_2, r: G.cell * 0.3, dmg: 3, rot: 0, vr: 0, bounce: bounces, t0: T, life: 4.5, trail: 1 }); });
    });
    // LES TOURS : un mur de sept tours balaie l'arène, UN passage (montré 2 temps avant) ; vertical = il traverse de côté, horizontal = il descend
    const wallAt = (bar, beat, vertical, gap) => atM(bt(bar, beat) - 2 * BEAT, () => {
      if (S.phase !== "fight") return;
      const g = gap != null ? gap : cl(soulCell()[vertical ? 1 : 0] + Math.round(rnd(-3, 3)), 0, 7), from2 = Math.random() < 0.5 ? -1 : 1;
      S.zones.push({ kind: "wall", vertical, gap: g, from: from2, t0: T, d: 2 * BEAT / speed });
      atM(bt(bar, beat), () => {
        if (S.phase !== "fight") return; snd.slide(); S.shake = Math.max(S.shake, 4);
        const span = G.s + G.cell * 1.6, v = span / (3 * BEAT);
        for (let k = 0; k < 8; k++) {
          if (k === g) continue;
          const along = G.x0 - G.cell * 0.8, p = { img: "rook", r: G.cell * 0.36, dmg: 3, rot: 0, vr: 0, t0: T, life: 3 * BEAT + 0.4, trail: 1 };
          if (vertical) { p.x = from2 < 0 ? along : G.x0 + G.s + G.cell * 0.8; p.y = cellY(k); p.vx = -from2 * v; p.vy = 0; }
          else { p.x = cellX(k); p.y = G.y0 - G.cell * 0.8; p.vx = 0; p.vy = v; }
          S.shots.push(p);
        }
      });
    });
    // LE DAMIER : des cases s'embrasent sur le temps (contour 2 temps avant) ; il reste toujours des cases sûres
    const PATTERNS = {
      even: () => (i, j) => (i + j) % 2 === 0, odd: () => (i, j) => (i + j) % 2 === 1,
      left: () => (i) => i < 4, right: () => (i) => i >= 4, top: () => (i, j) => j < 4, bottom: () => (i, j) => j >= 4,
      ring: () => (i, j) => Math.min(i, j, 7 - i, 7 - j) % 2 === 0, core: () => (i, j) => Math.min(i, j, 7 - i, 7 - j) % 2 === 1,
      stripes: () => { const o = Math.random() < 0.5 ? 0 : 1; return (i) => i % 2 === o; }, bands: () => { const o = Math.random() < 0.5 ? 0 : 1; return (i, j) => j % 2 === o; },
    };
    const tilesAt = (bar, beat, name) => atM(bt(bar, beat) - 2 * BEAT, () => {
      if (S.phase !== "fight") return;
      const f = PATTERNS[name](), cells = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (f(i, j)) cells.push([i, j]);
      S.zones.push({ kind: "tiles", cells, t0: T, warn: 2 * BEAT / speed, hot: BEAT * 0.9 / speed, d: (2 * BEAT + BEAT * 0.9) / speed, dmg: 3, hit: false });
    });
    const pickN = (n, avoid) => [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => v !== avoid).sort(() => Math.random() - 0.5).slice(0, n);
    // ---- tout tombe sur un temps : on lance chaque attaque juste assez tôt pour que son coup (tir, chute, atterrissage) soit SUR le temps
    const fireAt = (bar, beat, wb, spawn) => atM(bt(bar, beat) - wb * BEAT, () => spawn(wb * BEAT));          // canon : wb temps de charge
    const pawnAt = (bar, beat, vx) => atM(bt(bar, beat) - 0.4, () => pawnDrop(nextCol(), vx || 0));            // le pion part sur le temps
    const knightAt = (bar, beat) => atM(bt(bar, beat) - 0.7, () => knightJump());                             // il atterrit sur le temps
    const eyeAt = (bar, beat, spread) => atM(bt(bar, beat) - 0.65, () => eyeBeam(spread));                    // l'œil tire sur le temps
    let lastCol = -1; const nextCol = () => { let i; do i = Math.floor(Math.random() * 8); while (i === lastCol); lastCol = i; return i; };
    const notRow = () => pickN(1, soulCell()[1])[0], notCol = () => pickN(1, soulCell()[0])[0];
    const drop = () => { if (S.phase !== "fight") return; S.flash = 0.45; S.flashCol = CRIMSON; S.shake = Math.max(S.shake, 14); buzz(40); const e = orb(); S.rings.push({ x: e.x, y: e.y, t0: T, d: 0.7 / speed, big: true }); S.fire = 1; };
    // huit vagues : bar = mesure où la phrase apparaît, end = mesure où la vague suivante commence (voir la grille en haut)
    const WAVES = [
      { bar: 8, end: 14, go() { for (let m = 9; m < 12; m++) for (let k = 0; k < 4; k++) pawnAt(m, k); for (let m = 12; m < 14; m++) for (let k = 0; k < 8; k++) pawnAt(m, k / 2, rnd(-0.35, 0.35)); } },
      { bar: 14, end: 24, go() {
        // la montée : les canons se projettent pendant le calme et tirent PILE sur le drop (mesure 18)
        fireAt(18, 0, 8, (w) => { pickN(2, soulCell()[1]).forEach((j) => rowCannon(j, w)); colCannon(notCol(), w); });
        atB(18, 0, drop);
        for (let m = 19; m < 22; m++) fireAt(m, 0, 3, (w) => (m % 2 ? pickN(3, -1).forEach((i) => colCannon(i, w)) : pickN(3, -1).forEach((j) => rowCannon(j, w))));
        for (let m = 22; m < 24; m++) for (const k of [0, 2]) fireAt(m, k, 3, (w) => { rowCannon(soulCell()[1], w); colCannon(notCol(), w); });
      } },
      { bar: 24, end: 30, go() {
        // les fous : un lancer tous les 2 temps, puis deux à la fois ; une dernière diagonale de canon sur la fin
        for (let m = 25; m < 28; m++) for (const k of [0, 2]) bishopAt(m, k);
        for (let m = 28; m < 30; m++) for (const k of [0, 2]) { bishopAt(m, k); bishopAt(m, k + 1, 1); }
        fireAt(29, 2, 3, (w) => { const [si, sj] = soulCell(); diagCannon(cellX(si), cellY(sj), Math.random() < 0.5 ? 1 : -1, 1, w); });
      } },
      { bar: 30, end: 36, go() { for (let m = 31; m < 34; m++) for (const k of [0, 2]) knightAt(m, k); for (let m = 34; m < 36; m++) for (let k = 0; k < 4; k++) knightAt(m, k); } },
      { bar: 36, end: 42, go() {
        // les tours : un mur par mesure, puis tous les 2 temps (vertical / horizontal), et la ronde des canons pour finir
        wallAt(37, 0, true); wallAt(38, 0, false);
        for (let m = 39; m < 41; m++) { wallAt(m, 0, m % 2 === 1); wallAt(m, 2, m % 2 === 0); }
        const th0 = rnd(0, TAU); fireAt(41, 0, 4, (w) => { for (let q = 0; q < 4; q++) aimedCannon(th0 + q * TAU / 4 + 0.4, w); });
      } },
      { bar: 42, end: 55, start() { mood("think"); }, go() {
        // la pause de la musique : le damier, en rythme ; une couleur puis l'autre, puis des motifs qui changent
        const seq1 = ["even", "odd", "even", "odd"]; seq1.forEach((n, q) => tilesAt(44 + q, 0, n));
        const seq2 = ["left", "right", "ring", "core", "top", "bottom", "stripes", "bands", "even", "odd", "ring", "core", "even", "odd"];
        seq2.forEach((n, q) => tilesAt(48 + (q >> 1), (q & 1) * 2, n));
        for (let m = 51; m < 55; m++) pawnAt(m, 3);
      } },
      { bar: 55, end: 64, go() {
        fireAt(56, 0, 4, (w) => { pickN(2, soulCell()[1]).forEach((j) => rowCannon(j, w)); pickN(2, soulCell()[0]).forEach((i) => colCannon(i, w)); });
        atB(56, 0, drop);
        // la dame = toutes les pièces, une par mesure, sur des pions continus
        for (let m = 57; m < 64; m++) {
          for (const k of [1, 3]) pawnAt(m, k);
          const r = (m - 57) % 4;
          if (r === 0) fireAt(m, 0, 3, (w) => { rowCannon(notRow(), w); colCannon(soulCell()[0], w); });
          else if (r === 1) { bishopAt(m, 0); bishopAt(m, 2); }
          else if (r === 2) tilesAt(m, 0, Math.random() < 0.5 ? "even" : "odd");
          else wallAt(m, 0, Math.random() < 0.5);
        }
        for (const m of [59, 61, 63]) knightAt(m, 2);
      } },
      { bar: 64, end: 73, start() { mood("lock"); S.look = "soul"; snd.eye(); S.charge = 0.001; }, go() {
        for (let m = 65; m < 72; m++) { eyeAt(m, 0); if (m === 68 || m === 70) tilesAt(m, 2, (m === 68 ? "ring" : "core")); else if (m >= 67) fireAt(m, 2, 3, (w) => aimedCannon(rnd(0, TAU), w)); }
        eyeAt(72, 0, [-0.32, 0, 0.32]); atB(72, 0, drop);                          // l'accent le plus fort du drop
      } },
    ];
    B.WAVES = WAVES.length;

    // ------------------------------------------------------------------ scénario
    function intro() {
      S.phase = "dark"; S.soul.x = from ? from.x : G.cx; S.soul.y = from ? from.y : G.cy;
      at(0.25, () => snd.heart()); at(1.05, () => snd.heart());
      at(1.6, () => { S.phase = "intro"; });
      // il arrive comme quand il vient voir une gaffe : depuis le bord droit, il regarde le roi, te regarde, regarde le roi
      at(2.5, () => { S.peek = 0.001; snd.whoosh(); mood("scan"); });
      at(3.2, () => { S.look = "soul"; mood("idle"); });
      at(3.9, () => { S.look = "you"; });
      at(4.4, () => { S.look = "soul"; });
      let t = 4.8;
      const IN = o.by === "prime" ? L.introPrime : L.intro;
      IN.forEach((s, i) => { at(t, () => { say(s, textY()); mood(i === IN.length - 1 ? "alert" : "talk"); S.look = i % 2 ? "soul" : "you"; }); t += 0.6 + s.length * 0.045 + (i === IN.length - 1 ? 0.5 : 0.25); });
      // il se dérègle, éclairs, il monte au centre et grandit
      at(t, () => { S.glitch = 1; snd.glitch(); });
      // la musique part de la mesure 5 : éclairs sur les temps 1, 3, 4, il grandit, et l'explosion tombe sur le premier coup de la piste (mesure 6)
      at(t + 0.5, () => { S.text = ""; clock(bt(5) - 0.02); });
      atB(5, 0, () => { flashOn(); snd.flash(); S.tr = 0.001; mood("alert"); });
      atB(5, 2, () => flashOn());
      atB(5, 3, () => flashOn());
      atB(6, 0, () => { flashOn(); snd.boom(); S.shake = 22; buzz(60); const e = orb(); S.rings.push({ x: e.x, y: e.y, t0: T, d: 0.8 / speed, big: true }); });
      atB(8, 0, () => { S.phase = "fight"; mood("scan"); S.look = "soul"; });
      schedule(0);
    }
    function schedule(from) {                                          // pose toutes les vagues sur la grille ; chaque attaque vérifie qu'on est encore en combat
      for (let i = from; i < WAVES.length; i++) { const w = WAVES[i]; atB(w.bar, 0, () => startWave(i)); w.go(); }
      atB(WAVES[WAVES.length - 1].end, 0, () => { if (S.phase === "fight") win(); });
    }
    const flashOn = () => { S.flash = 1; S.flashCol = CRIMSON; };
    function startWave(i) {
      if (S.phase !== "fight") return;
      const w = WAVES[i]; S.wave = i; S.waveT = mnow();
      say(L.waves[i], textY()); mood("talk");
      if (w.start) at(0.9, () => S.phase === "fight" && w.start()); else atB(w.bar + 1, 0, () => S.phase === "fight" && mood("lock"));
      at(2.6, () => { if (S.text === L.waves[i]) S.textOff = T; });   // la phrase s'efface : les canons du haut ne passent pas dessus
    }
    function clearHazards() { S.shots.length = 0; S.beams.length = 0; S.zones.length = 0; S.cannons.length = 0; S.charge = 0; }
    function win() {
      S.phase = "win"; clearHazards(); mood("alert"); S.look = "soul";
      let t = 0.4; L.win.forEach((s) => { at(t, () => say(s, textY())); t += 0.7 + s.length * 0.045; });
      at(t, () => { S.glitch = 1; snd.glitch(); fadeMusic(0.3); });
      at(t + 0.35, () => { flashOn(); snd.boom(); S.shake = 18; S.retreat = 0.001; });
      at(t + 1.5, () => out(true));
    }
    function lose() {
      S.phase = "lose"; S.crack = 0.001; snd.shatter(); buzz(160); fadeMusic(0.15); clearHazards(); mood("lock"); S.look = "soul";
      for (let k = 0; k < 18; k++) S.parts.push({ x: S.soul.x, y: S.soul.y, vx: rnd(-1, 1) * G.cell * 3, vy: rnd(-2.2, 0.2) * G.cell * 2, r: rnd(1.5, 4), t0: T });
      let t = 1.1; L.lose.forEach((s) => { at(t, () => say(s, textY())); t += 0.7 + s.length * 0.045; });
      at(t + 0.6, () => out(false));
    }
    let outcome = null;
    function out(survived) { if (S.phase === "out") return; outcome = survived; S.phase = "out"; S.out = 0.001; at(0.9, () => end(false)); }
    const fadeMusic = (d) => { if (!music) return; const a = music, v0 = a.volume, t0 = performance.now(); const f = () => { const k = (performance.now() - t0) / (d * 1000); if (k >= 1) { try { a.pause(); } catch (e) { /* rien */ } return; } a.volume = v0 * (1 - k); requestAnimationFrame(f); }; f(); };

    function end(skipped) {
      if (done) return; done = true; alive = false; cancelAnimationFrame(raf);
      removeEventListener("resize", size); removeEventListener("resize", sizeBloom); removeEventListener("keydown", kd); removeEventListener("keyup", ku); document.removeEventListener("visibilitychange", vis);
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
    B._state = S; B._end = end; B._clock = () => ({ m: mnow(), mt: music && !music._fb ? music.currentTime : null, playing: !!(music && !music.paused) });   // tests

    // ------------------------------------------------------------------ mise à jour
    function damage(n) {
      if (S.inv > 0 || S.phase !== "fight" || god) return;
      S.hp = Math.max(0, S.hp - n); S.inv = 1.0; S.hitFx = 1; S.shake = Math.max(S.shake, 10); snd.hit(); buzz(45);
      if (S.hp <= 0) lose();
    }
    function update(dt) {
      T += dt;
      S.ev.sort((a, b) => a.t - b.t); while (S.ev.length && S.ev[0].t <= T) S.ev.shift().fn();
      if (S.m0T != null) {
        // petit écart : l'horloge se recale sur la piste ; gros écart (position de départ refusée) : on replace la piste, sinon le jeu garde son horloge
        if (music && !music._fb && !music.paused && music.readyState >= 2 && speed === 1) {
          const mt = music.currentTime, d = mt - mnow();
          if (Math.abs(d) > 0.4) { if (T - (S.seekT || -9) > 1) { S.seekT = T; try { music.currentTime = mnow(); } catch (e) { /* rien */ } } }
          else if (Math.abs(d) > 0.03) S.m0T = T - (mt - S.mOff);
        }
        const m = mnow(); S.evM.sort((a, b) => a.m - b.m); while (S.evM.length && S.evM[0].m <= m) S.evM.shift().fn();
      }
      if (S.typed < S.text.length) { const n = Math.min(S.text.length, Math.floor((T - S.textAt) * 34 * speed)); if (n > S.typed) { S.typed = n; if (S.text[n - 1] !== " ") snd.blip(); } }
      S.inv = Math.max(0, S.inv - dt * speed); S.hitFx = Math.max(0, S.hitFx - dt * 3); S.shake *= Math.pow(0.0015, dt); S.flash = Math.max(0, S.flash - dt * 9);
      S.fire = Math.max(0, S.fire - dt * 2.5); S.glitch = Math.max(0, S.glitch - dt * 1.4);
      if (S.charge > 0 && S.charge < 1) S.charge = Math.min(1, S.charge + dt * speed / 1.0); else if (S.charge >= 1 && S.fire <= 0 && !S.beams.some((b) => b.eye)) S.charge = Math.max(0, S.charge - dt * 2);
      if (S.peek > 0) S.peek = Math.min(1, S.peek + dt * speed / 0.55);
      if (S.tr > 0) S.tr = Math.min(1, S.tr + dt * speed / 1.25);
      if (S.retreat > 0) S.retreat = Math.min(1, S.retreat + dt * speed / 1.0);
      if (S.crack > 0) S.crack = Math.min(1, S.crack + dt * speed / 0.9);
      if (S.out > 0) S.out = Math.min(1, S.out + dt * speed / 0.85);
      // le roi glisse de sa case au centre de l'arène
      if (S.phase === "intro" && !S.soulSet) { const k = easeInOut((T - 1.6) / 1.2); S.soul.x = lerp(from ? from.x : G.cx, G.cx, k); S.soul.y = lerp(from ? from.y : G.cy, G.cy, k); if (k >= 1) S.soulSet = true; }
      if (S.phase === "fight") {
        const v = G.s * 0.75 * dt; if (keys.ArrowLeft) S.soul.x -= v; if (keys.ArrowRight) S.soul.x += v; if (keys.ArrowUp) S.soul.y -= v; if (keys.ArrowDown) S.soul.y += v; clampSoul();
        const sr = G.cell * 0.17;                                     // petite zone de contact : esquiver doit rester juste
        for (const p of S.shots) {
          p.x += p.vx * dt * speed; p.y += p.vy * dt * speed; p.rot += p.vr * dt * speed;
          if (p.bounce != null) {                                      // le fou ricoche sur les bords de l'arène
            if (!p.in) { if (p.y > G.y0 + p.r) p.in = true; }
            else if (p.bounce > 0) {
              let hit = false;
              if ((p.x < G.x0 + p.r && p.vx < 0) || (p.x > G.x0 + G.s - p.r && p.vx > 0)) { p.vx = -p.vx; hit = true; }
              if ((p.y < G.y0 + p.r && p.vy < 0) || (p.y > G.y0 + G.s - p.r && p.vy > 0)) { p.vy = -p.vy; hit = true; }
              if (hit) { p.bounce--; snd.bounce(); S.rings.push({ x: p.x, y: p.y, t0: T, d: 0.3 / speed }); }
            }
          }
          if (Math.hypot(p.x - S.soul.x, p.y - S.soul.y) < p.r + sr) { damage(p.dmg); p.dead = 1; }
          if (p.life ? T - p.t0 > p.life : p.y > G.y0 + G.s + G.cell) p.dead = 1;
        }
        S.shots = S.shots.filter((p) => !p.dead);
        for (const b of S.beams) { const k = T - b.t0; if (k > b.warn && k < b.warn + b.fire && segDist(S.soul.x, S.soul.y, b.x1, b.y1, b.x2, b.y2) < b.w * 0.42 + sr) damage(b.dmg); }
        for (const z of S.zones) if (z.kind === "tiles") {
          const k = T - z.t0; if (k >= z.warn && !z.hit) { z.hit = true; snd.tile(); S.shake = Math.max(S.shake, 4); }
          if (k >= z.warn && k < z.warn + z.hot) { const [si, sj] = soulCell(); if (z.cells.some(([i, j]) => i === si && j === sj)) damage(z.dmg); }
        }
        for (const z of S.zones) if (z.kind === "hot" && T - z.t0 < z.d && Math.abs(S.soul.x - cellX(z.i)) < G.cell * 0.5 + sr && Math.abs(S.soul.y - cellY(z.j)) < G.cell * 0.5 + sr) damage(z.dmg);
      }
      S.beams = S.beams.filter((b) => T - b.t0 < b.warn + b.fire + 0.25 / speed);
      S.cannons = S.cannons.filter((c) => T - c.t0 < c.warn + c.fire + 0.5 / speed);
      S.zones = S.zones.filter((z) => T - z.t0 < z.d + 0.3 / speed);
      S.rings = S.rings.filter((r) => T - r.t0 < r.d);
      S.sparks = S.sparks.filter((p) => T - p.t0 < p.d);
      // arcs électriques autour de lui, de temps en temps (plus souvent quand il charge)
      if (S.tr > 0.5 && T > S.boltAt) { S.boltAt = T + rnd(0.35, 1.1) * (S.charge > 0 ? 0.4 : 1); const a = rnd(0, TAU); S.bolts.push({ a, b: a + rnd(-0.9, 0.9), t0: T, seed: Math.random() * 1000 }); }
      S.bolts = S.bolts.filter((b) => T - b.t0 < 0.14);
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
      const lv = level();
      if (S.peek > 0) drawEnos(lv);
      if (S.phase !== "dark" || T > 1.2) drawArena();
      drawHazards();
      drawSoul();
      x.restore();
      // bloom : plus fort sur les basses, les tirs, les drops et l'apparition d'E.N.O.S.
      const firing = S.beams.some((b) => T - b.t0 > b.warn && T - b.t0 < b.warn + b.fire) ? 1 : 0;
      const bk = (0.4 + 0.35 * lv * S.tr + 0.35 * S.fire + 0.25 * firing + 0.4 * S.flash) * (1 - S.out);
      if (bk > 0.02) {
        b1.globalCompositeOperation = "copy"; b1.drawImage(cv, 0, 0, bl1.width, bl1.height);
        b2.globalCompositeOperation = "copy"; b2.drawImage(bl1, 0, 0, bl2.width, bl2.height);
        x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "lighter";
        x.globalAlpha = Math.min(1, 0.55 * bk); x.drawImage(bl1, 0, 0, cv.width, cv.height);
        x.globalAlpha = Math.min(1, 0.7 * bk); x.drawImage(bl2, 0, 0, cv.width, cv.height);
        x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.setTransform(DPR, 0, 0, DPR, 0, 0);
        x.save(); x.translate(ox, oy); for (const p of S.shots) { const sp = SPR[p.img]; x.save(); x.translate(p.x, p.y); x.rotate(p.rot * 0.25); x.drawImage(sp, -sp.width / 2, -sp.height / 2); x.restore(); } drawSoul(); x.restore();   // pièces et roi nets par-dessus leur halo
      }
      drawText();
      if (S.tr > 0 && S.phase !== "out") drawHud();
      // éclairs pourpres, voile de coup, grain, lignes, fondu de sortie
      if (S.flash > 0) { x.fillStyle = S.flashCol; x.globalAlpha = S.flash * 0.92; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
      if (S.hitFx > 0) { const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, "rgba(255,0,30,0)"); g.addColorStop(1, `rgba(255,0,30,${0.45 * S.hitFx})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      if (darkK > 0.2) {
        x.globalAlpha = 0.05 * darkK * (1 - S.out); x.fillStyle = x.createPattern(grain[Math.floor(T * 24) % 4], "repeat"); x.save(); x.translate(Math.random() * 160, Math.random() * 160); x.fillRect(-160, -160, W + 320, H + 320); x.restore();
        x.globalAlpha = 0.22 * darkK * (1 - S.out); x.fillStyle = x.createPattern(scan, "repeat"); x.save(); x.translate(0, (T * 18) % 4); x.fillRect(0, -4, W, H + 8); x.restore(); x.globalAlpha = 1;
      }
    }
    // ---- E.N.O.S. : halo, coque hexagonale, anneaux, particules, arcs, puis son œil (l'icône animée de sa visite)
    function drawEnos(lv) {
      const e = orb(), s = e.s, tr = easeOut(S.tr), a = (1 - S.out) * (1 - S.retreat * 0.6), ch = S.charge, fi = S.fire;
      x.save(); x.globalAlpha = a;
      // halo : bat avec les basses, s'embrase pendant les charges
      if (tr > 0) {
        x.globalCompositeOperation = "lighter";
        const R = s * (1.15 + 0.25 * lv + 0.5 * ch), g = x.createRadialGradient(e.x, e.y, s * 0.2, e.x, e.y, R);
        g.addColorStop(0, `rgba(255,30,40,${(0.32 + 0.3 * lv + 0.4 * ch + 0.5 * fi) * tr})`); g.addColorStop(0.45, `rgba(160,0,20,${(0.14 + 0.12 * lv) * tr})`); g.addColorStop(1, "rgba(0,0,0,0)");
        x.fillStyle = g; x.beginPath(); x.arc(e.x, e.y, R, 0, TAU); x.fill();
        x.globalCompositeOperation = "source-over";
        // coque hexagonale (champ de force), scintille
        const hr = s * (0.74 - 0.04 * ch), rot = T * 0.15;
        x.strokeStyle = `rgba(255,60,70,${(0.18 + 0.12 * Math.sin(T * 7)) * tr})`; x.lineWidth = 1.2;
        for (const r2 of [hr, hr * 1.06]) { x.beginPath(); for (let i = 0; i <= 6; i++) { const q = rot + i * TAU / 6; i ? x.lineTo(e.x + Math.cos(q) * r2, e.y + Math.sin(q) * r2) : x.moveTo(e.x + Math.cos(q) * r2, e.y + Math.sin(q) * r2); } x.stroke(); }
        // anneaux segmentés qui tournent en sens contraire (se resserrent quand il vise)
        const lock = S.mood === "lock" ? 1 : 0, r1 = s * lerp(0.62, 0.56, lock) * tr, r2 = s * lerp(0.82, 0.74, lock) * tr;
        x.lineCap = "butt";
        x.strokeStyle = `rgba(255,40,50,${0.85 * tr})`; x.lineWidth = Math.max(2, s * 0.018);
        for (let i = 0; i < 6; i++) { const q = T * 0.9 + i * TAU / 6; x.beginPath(); x.arc(e.x, e.y, r1, q, q + TAU / 6 - 0.32); x.stroke(); }
        x.strokeStyle = `rgba(239,234,223,${0.35 * tr})`; x.lineWidth = Math.max(1, s * 0.008);
        for (let i = 0; i < 3; i++) { const q = -T * 0.55 + i * TAU / 3; x.beginPath(); x.arc(e.x, e.y, r2, q, q + TAU / 3 - 0.7); x.stroke(); }
        // graduations
        x.strokeStyle = `rgba(255,60,70,${0.45 * tr})`; x.lineWidth = 1;
        for (let i = 0; i < 48; i++) { const q = i * TAU / 48 + T * 0.05, l2 = i % 4 ? s * 0.025 : s * 0.05, r3 = s * 0.9; x.beginPath(); x.moveTo(e.x + Math.cos(q) * r3, e.y + Math.sin(q) * r3); x.lineTo(e.x + Math.cos(q) * (r3 + l2), e.y + Math.sin(q) * (r3 + l2)); x.stroke(); }
        // particules en orbite (aspirées vers l'œil pendant les charges)
        x.globalCompositeOperation = "lighter";
        for (let i = 0; i < 34; i++) {
          const sd = i * 7.13, w2 = 0.4 + (sd % 1) * 0.9, q = sd + T * w2 * (i % 2 ? 1 : -1), rr = s * (0.6 + ((sd * 3.7) % 1) * 0.45) * (1 - 0.55 * ch * ((T * 2 + sd) % 1));
          const px = e.x + Math.cos(q) * rr, py = e.y + Math.sin(q) * rr * 0.82, sz = 1.2 + (i % 3);
          x.fillStyle = `rgba(255,${80 + (i % 4) * 30},${70 + (i % 3) * 20},${0.55 * tr})`; x.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
        // arcs électriques
        x.strokeStyle = `rgba(255,190,190,${0.9 * tr})`; x.lineWidth = 1.4;
        for (const b of S.bolts) { x.beginPath(); for (let i = 0; i <= 7; i++) { const u = i / 7, q = lerp(b.a, b.b, u), rr = s * (0.45 + 0.4 * u) + Math.sin(b.seed + i * 12.3) * s * 0.05; i ? x.lineTo(e.x + Math.cos(q) * rr, e.y + Math.sin(q) * rr) : x.moveTo(e.x + Math.cos(q) * rr, e.y + Math.sin(q) * rr); } x.stroke(); }
        x.globalCompositeOperation = "source-over";
      }
      // l'œil lui-même : l'icône animée de sa visite (cadre d'origine + œil vivant), regard dirigé
      if (AI && enosImg) {
        let gaze = null;
        if (S.look === "soul") { const dx = S.soul.x - e.x, dy = S.soul.y - e.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (s * 0.9)) * 0.95; gaze = { x: dx / d * k, y: dy / d * k }; }
        else if (S.look === "you") gaze = { x: 0, y: 0.15 };
        const sz = s * (0.92 + 0.04 * lv * tr) * (1 + 0.06 * fi);
        if (S.glitch > 0.02) {                                       // dérèglement : tranches décalées
          const off = document.createElement("canvas"); off.width = off.height = Math.ceil(sz); const g2 = off.getContext("2d");
          AI.draw(g2, "enos", enosImg, sz / 2, sz / 2, sz, T, S.mood, T - S.moodAt, gaze);
          const n = 9; for (let i = 0; i < n; i++) { const o2 = (Math.random() * 2 - 1) * sz * 0.18 * S.glitch; x.drawImage(off, 0, sz / n * i, sz, sz / n, e.x - sz / 2 + o2, e.y - sz / 2 + sz / n * i, sz, sz / n + 1); }
          x.globalCompositeOperation = "lighter"; x.globalAlpha = 0.35 * S.glitch * a; x.drawImage(off, e.x - sz / 2 + sz * 0.03, e.y - sz / 2); x.globalCompositeOperation = "source-over"; x.globalAlpha = a;
        } else AI.draw(x, "enos", enosImg, e.x, e.y, sz, T, S.mood, T - S.moodAt, gaze);
        if (fi > 0) { x.globalCompositeOperation = "lighter"; const g = x.createRadialGradient(e.x, e.y, 0, e.x, e.y, sz * 0.6); g.addColorStop(0, `rgba(255,230,220,${0.7 * fi})`); g.addColorStop(1, "rgba(255,0,30,0)"); x.fillStyle = g; x.beginPath(); x.arc(e.x, e.y, sz * 0.6, 0, TAU); x.fill(); x.globalCompositeOperation = "source-over"; }
      }
      x.restore();
      // onde de choc de la transformation
      for (const r of S.rings) if (r.big) { const k = (T - r.t0) / r.d; x.strokeStyle = `rgba(255,60,70,${1 - k})`; x.lineWidth = 6 * (1 - k) + 1; x.beginPath(); x.arc(r.x, r.y, G.os * (0.3 + 1.6 * easeOut(k)), 0, TAU); x.stroke(); }
    }
    function drawArena() {
      const k = S.phase === "dark" ? 0 : easeOut((T - 1.7) / 0.9) * (1 - S.out) * (S.phase === "lose" ? 1 - S.crack * 0.5 : 1);
      if (k <= 0) return;
      const { x0, y0, s, cell } = G;
      x.globalAlpha = k;
      x.fillStyle = "rgba(255,255,255,0.028)"; for (let j = 0; j < 8; j++) for (let i = (j % 2); i < 8; i += 2) x.fillRect(x0 + i * cell, y0 + j * cell, cell, cell);
      x.save(); x.shadowColor = "rgba(255,30,50,0.55)"; x.shadowBlur = 16; x.strokeStyle = "rgba(239,234,223,0.75)"; x.lineWidth = 1.5; x.strokeRect(x0, y0, s, s); x.restore();
      x.strokeStyle = PAPER; x.lineWidth = 3.5; const c = cell * 0.7;
      for (const [px, py, dx, dy] of [[x0, y0, 1, 1], [x0 + s, y0, -1, 1], [x0, y0 + s, 1, -1], [x0 + s, y0 + s, -1, -1]]) { x.beginPath(); x.moveTo(px + dx * c, py); x.lineTo(px, py); x.lineTo(px, py + dy * c); x.stroke(); }
      x.globalAlpha = 1;
    }
    // ---- un canon (vectoriel ; remplacé par les dessins de ChatGPT quand ils arrivent) : coque noire, mâchoires qui s'ouvrent, cœur rouge
    function drawCannon(c) {
      const k = T - c.t0, L2 = CL() * c.sc, h = L2 * 0.44;
      const appear = easeOut(k / (0.22 / speed)), aim = easeOut(k / (c.warn * 0.5)), charge = cl((k - c.warn * 0.3) / (c.warn * 0.7));
      const f = k - c.warn, open = f < 0 ? 0.08 * charge : f < c.fire ? easeOut(f / 0.06) : 1 - easeInOut((f - c.fire) / 0.25);
      const recoil = f < 0 ? 0 : (f < 0.05 ? easeOut(f / 0.05) : 1 - easeInOut((f - 0.05) / 0.3)) * L2 * 0.22;
      const leave = cl((f - c.fire - 0.1) / 0.35), alpha = appear * (1 - leave);
      if (alpha <= 0) return;
      const ang = lerp(c.ang0, c.ang, aim), dx = Math.cos(c.ang), dy = Math.sin(c.ang);
      const px = c.x - dx * (recoil + leave * L2 * 0.5), py = c.y - dy * (recoil + leave * L2 * 0.5);
      x.save(); x.translate(px, py); x.rotate(ang);
      const sc = 0.6 + 0.4 * appear; x.scale(sc, sc);
      // projection holographique : l'objet se construit en lignes de balayage
      if (!hasCI && (appear < 1 || leave > 0)) { x.globalAlpha = alpha; x.strokeStyle = "rgba(255,60,70,0.6)"; x.lineWidth = 1; for (let yy = -h * 0.55; yy < h * 0.55; yy += 3) { x.beginPath(); x.moveTo(-L2 * 0.5, yy); x.lineTo(-L2 * 0.5 + L2 * appear * (1 - leave), yy); x.stroke(); } }
      x.globalAlpha = alpha;
      if (hasCI) {
        // le dessin se projette de l'arrière vers la bouche, puis s'efface de même ; fermé → en charge → ouvert au tir
        const im = open > 0.35 ? CI.ouvert : charge > 0.3 ? CI.charge : CI.ferme, iw = L2 * 1.1, ih = iw * im.height / im.width, rv = cl(appear * (1 - leave));
        if (rv > 0.01) x.drawImage(im, 0, 0, im.width * rv, im.height, -iw / 2, -ih / 2, iw * rv, ih);
        if (rv > 0.01 && rv < 0.99) { x.globalCompositeOperation = "lighter"; const fx = -iw / 2 + iw * rv, g = x.createLinearGradient(fx - iw * 0.08, 0, fx + 2, 0); g.addColorStop(0, "rgba(255,30,50,0)"); g.addColorStop(1, `rgba(255,${190 + 60 * rv | 0},200,${0.9 * alpha})`); x.fillStyle = g; x.fillRect(fx - iw * 0.08, -ih * 0.45, iw * 0.08 + 2, ih * 0.9); x.globalCompositeOperation = "source-over"; }   // front de projection
        x.globalCompositeOperation = "lighter";
        if (CI.anneau) {                                             // anneau de projection devant la bouche (vu de face, écrasé dans l'axe du tir)
          const ra = f < 0 ? 0.25 + 0.75 * charge : 1 - cl(f / 0.3), rs = h * (f < 0 ? 0.7 + 0.35 * charge : 1.05 + 2.2 * cl(f / 0.3));
          if (ra > 0) { x.save(); x.translate(L2 * 0.6, 0); x.scale(0.3, 1); x.globalAlpha = alpha * ra; x.drawImage(CI.anneau, -rs, -rs, rs * 2, rs * 2); x.restore(); }
        }
        if (CI.etincelles && f >= 0 && f < 0.28) { const u = f / 0.28, r2 = h * (0.8 + 1.6 * u); x.save(); x.translate(L2 * 0.58, 0); x.rotate(c.rs); x.globalAlpha = alpha * (1 - u); x.drawImage(CI.etincelles, -r2, -r2, r2 * 2, r2 * 2); x.restore(); }
        x.globalCompositeOperation = "source-over"; x.globalAlpha = alpha;
      }
      else {
        // propulseur arrière
        x.globalCompositeOperation = "lighter"; const tg = x.createRadialGradient(-L2 * 0.52, 0, 0, -L2 * 0.52, 0, h * 0.55); tg.addColorStop(0, `rgba(255,60,70,${0.5 + 0.3 * Math.sin(T * 30)})`); tg.addColorStop(1, "rgba(255,0,30,0)"); x.fillStyle = tg; x.fillRect(-L2 * 0.52 - h * 0.6, -h * 0.6, h * 1.2, h * 1.2); x.globalCompositeOperation = "source-over";
        // coque
        const hull = x.createLinearGradient(0, -h * 0.5, 0, h * 0.5); hull.addColorStop(0, "#2a2a31"); hull.addColorStop(0.5, "#0a0a0d"); hull.addColorStop(1, "#1b1b21"); x.fillStyle = hull;
        x.beginPath(); x.moveTo(-L2 * 0.5, -h * 0.18); x.lineTo(-L2 * 0.36, -h * 0.42); x.lineTo(L2 * 0.08, -h * 0.34); x.lineTo(L2 * 0.12, h * 0.34); x.lineTo(-L2 * 0.36, h * 0.42); x.lineTo(-L2 * 0.5, h * 0.18); x.closePath(); x.fill();
        x.strokeStyle = "rgba(239,234,223,0.6)"; x.lineWidth = 1.2; x.stroke();
        x.strokeStyle = "rgba(255,40,50,0.8)"; x.lineWidth = 2; x.beginPath(); x.moveTo(-L2 * 0.44, -h * 0.1); x.lineTo(-L2 * 0.1, -h * 0.1); x.moveTo(-L2 * 0.44, h * 0.1); x.lineTo(-L2 * 0.1, h * 0.1); x.stroke();
        // mâchoires (haut / bas) qui s'ouvrent au tir
        for (const sg of [-1, 1]) {
          x.save(); x.translate(-L2 * 0.02, sg * h * 0.16); x.rotate(sg * open * 0.42);
          const jg = x.createLinearGradient(0, 0, L2 * 0.55, 0); jg.addColorStop(0, "#1d1d23"); jg.addColorStop(1, "#08080a"); x.fillStyle = jg;
          x.beginPath(); x.moveTo(0, 0); x.lineTo(0, sg * h * 0.3); x.lineTo(L2 * 0.42, sg * h * 0.2); x.lineTo(L2 * 0.56, sg * h * 0.02); x.lineTo(L2 * 0.5, 0); x.closePath(); x.fill();
          x.strokeStyle = "rgba(239,234,223,0.65)"; x.lineWidth = 1.2; x.stroke();
          x.strokeStyle = `rgba(255,40,50,${0.35 + 0.65 * charge})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(L2 * 0.06, sg * h * 0.2); x.lineTo(L2 * 0.4, sg * h * 0.13); x.stroke();
          x.restore();
        }
        // cœur rouge qui charge
        x.globalCompositeOperation = "lighter";
        const cr = h * (0.14 + 0.08 * charge), cg = x.createRadialGradient(L2 * 0.06, 0, 0, L2 * 0.06, 0, cr * 3.2);
        cg.addColorStop(0, `rgba(255,235,230,${0.4 + 0.6 * charge})`); cg.addColorStop(0.3, `rgba(255,30,50,${0.5 + 0.5 * charge})`); cg.addColorStop(1, "rgba(255,0,30,0)");
        x.fillStyle = cg; x.beginPath(); x.arc(L2 * 0.06, 0, cr * 3.2, 0, TAU); x.fill();
        x.globalCompositeOperation = "source-over";
      }
      x.restore();
    }
    function drawBeam(b) {
      const k = T - b.t0;
      if (k < b.warn) {                                             // projection : trait de visée + couloir pointillé qui se resserre
        const u = k / b.warn, a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(k * (10 + 40 * u)));
        const nx = -(b.y2 - b.y1), ny = b.x2 - b.x1, nl = Math.hypot(nx, ny) || 1, hw = b.w * 0.5 * (1.6 - 0.6 * u);
        x.strokeStyle = `rgba(255,34,54,${a})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke();
        x.setLineDash([6, 8]); x.lineDashOffset = -T * 60; x.strokeStyle = `rgba(255,34,54,${0.25 + 0.3 * u})`; x.lineWidth = 1;
        for (const sg of [-1, 1]) { x.beginPath(); x.moveTo(b.x1 + nx / nl * hw * sg, b.y1 + ny / nl * hw * sg); x.lineTo(b.x2 + nx / nl * hw * sg, b.y2 + ny / nl * hw * sg); x.stroke(); }
        x.setLineDash([]);
        x.strokeStyle = `rgba(255,34,54,${0.06 + 0.1 * u})`; x.lineWidth = b.w * u; x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke();
        return;
      }
      const f = k - b.warn, grow = easeOut(f / 0.05), fade = f > b.fire ? 1 - cl((f - b.fire) / 0.22) : 1, w = b.w * grow * (f > b.fire ? fade : 1 + 0.06 * Math.sin(T * 60));
      x.save(); x.globalCompositeOperation = "lighter"; x.lineCap = "butt";
      for (const [lw, col] of [[1.8, `rgba(255,0,30,${0.18 * fade})`], [1.0, `rgba(255,30,50,${0.55 * fade})`], [0.45, `rgba(255,170,170,${0.8 * fade})`], [0.16, `rgba(255,255,255,${0.95 * fade})`]]) { x.strokeStyle = col; x.lineWidth = Math.max(0.5, w * lw); x.beginPath(); x.moveTo(b.x1, b.y1); x.lineTo(b.x2, b.y2); x.stroke(); }
      // éclat à la bouche du canon
      const mg = x.createRadialGradient(b.x1, b.y1, 0, b.x1, b.y1, b.w * 1.6); mg.addColorStop(0, `rgba(255,240,235,${0.9 * fade})`); mg.addColorStop(0.4, `rgba(255,40,60,${0.6 * fade})`); mg.addColorStop(1, "rgba(255,0,30,0)");
      x.fillStyle = mg; x.beginPath(); x.arc(b.x1, b.y1, b.w * 1.6, 0, TAU); x.fill();
      x.restore();
    }
    function drawHazards() {
      const cell = G.cell;
      for (const z of S.zones) {
        const k = (T - z.t0) / z.d;
        if (z.kind === "mark" && k < 1) { x.fillStyle = `rgba(255,34,54,${0.4 + 0.4 * Math.sin(T * 40)})`; x.fillRect(z.x - cell * 0.32, z.y - 3, cell * 0.64, 3); }
        if (z.kind === "knight") {
          const cx = cellX(z.i), cy = cellY(z.j);
          if (k < 1) {
            x.strokeStyle = `rgba(255,34,54,${0.35 + 0.5 * k})`; x.lineWidth = 2; x.setLineDash([5, 4]); x.strokeRect(cx - cell / 2 + 2, cy - cell / 2 + 2, cell - 4, cell - 4); x.setLineDash([]);
            x.fillStyle = `rgba(255,34,54,${0.12 * k})`; x.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
            const e = easeIn(k), px = lerp(z.fx, cx, e), py = lerp(z.fy, cy, e) - Math.sin(Math.PI * e) * cell * 1.6, sp = SPR.knight;
            x.drawImage(sp, px - sp.width / 2, py - sp.height / 2);
          } else if (k < 1.5) { const sp = SPR.knight; x.globalAlpha = 1 - (k - 1) * 2; x.drawImage(sp, cx - sp.width / 2, cy - sp.height / 2); x.globalAlpha = 1; }
        }
        if (z.kind === "aim" && k < 1) {                               // trajectoire du fou : pointillés jusqu'au premier rebond
          const L3 = G.s * 1.15, a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(T * 30));
          x.setLineDash([5, 6]); x.lineDashOffset = -T * 50; x.strokeStyle = `rgba(255,34,54,${a})`; x.lineWidth = 2;
          x.beginPath(); x.moveTo(z.x, z.y); x.lineTo(z.x + z.dx * L3, z.y + z.dy * L3); x.stroke(); x.setLineDash([]);
          const sp = SPR.bishop; x.globalAlpha = 0.35 + 0.5 * k; x.drawImage(sp, z.x - sp.width / 2, z.y - sp.height / 2); x.globalAlpha = 1;
        }
        if (z.kind === "wall" && k < 1) {                              // le mur arrive de ce côté ; la case blanche = le passage
          const a = 0.4 + 0.5 * (0.5 + 0.5 * Math.sin(T * 34));
          x.fillStyle = `rgba(255,34,54,${a})`;
          if (z.vertical) x.fillRect(z.from < 0 ? G.x0 - 4 : G.x0 + G.s, G.y0, 4, G.s); else x.fillRect(G.x0, G.y0 - 4, G.s, 4);
          x.strokeStyle = `rgba(239,234,223,${0.5 + 0.4 * k})`; x.lineWidth = 2;
          const gi = z.vertical ? 0 : z.gap, gj = z.vertical ? z.gap : 0;
          if (z.vertical) x.strokeRect(G.x0 + 2, G.y0 + gj * cell + 2, G.s - 4, cell - 4); else x.strokeRect(G.x0 + gi * cell + 2, G.y0 + 2, cell - 4, G.s - 4);
        }
        if (z.kind === "tiles") {                                       // le damier : contour qui clignote, puis les cases brûlent
          const t = T - z.t0;
          if (t < z.warn) { const u = t / z.warn, a = 0.25 + 0.55 * u * (0.5 + 0.5 * Math.sin(T * (16 + 30 * u))); x.strokeStyle = `rgba(255,34,54,${a})`; x.lineWidth = 1.5; x.fillStyle = `rgba(255,34,54,${0.06 + 0.1 * u})`; for (const [i, j] of z.cells) { x.fillRect(G.x0 + i * cell + 3, G.y0 + j * cell + 3, cell - 6, cell - 6); x.strokeRect(G.x0 + i * cell + 3, G.y0 + j * cell + 3, cell - 6, cell - 6); } }
          else { const u = cl((t - z.warn) / (z.d - z.warn)); x.save(); x.globalCompositeOperation = "lighter"; for (const [i, j] of z.cells) { x.fillStyle = `rgba(255,30,50,${0.85 * (1 - u)})`; x.fillRect(G.x0 + i * cell, G.y0 + j * cell, cell, cell); x.fillStyle = `rgba(255,220,215,${0.6 * (1 - u)})`; x.fillRect(G.x0 + i * cell + cell * 0.3, G.y0 + j * cell + cell * 0.3, cell * 0.4, cell * 0.4); } x.restore(); }
        }
        if (z.kind === "hot" && k < 1) { x.fillStyle = `rgba(255,60,70,${0.55 * (1 - k)})`; x.fillRect(cellX(z.i) - cell / 2, cellY(z.j) - cell / 2, cell, cell); }
      }
      for (const r of S.rings) if (!r.big) { const k = (T - r.t0) / r.d; x.strokeStyle = `rgba(255,60,70,${1 - k})`; x.lineWidth = 3 * (1 - k) + 0.5; x.beginPath(); x.arc(r.x, r.y, cell * (0.4 + 1.6 * easeOut(k)), 0, TAU); x.stroke(); }
      for (const b of S.beams) drawBeam(b);
      for (const c of S.cannons) drawCannon(c);
      x.save(); x.globalCompositeOperation = "lighter";
      for (const p of S.sparks) { const t = T - p.t0, u = t / p.d; x.strokeStyle = `rgba(255,${120 + 100 * (1 - u)},${100 * (1 - u)},${1 - u})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(p.x + p.vx * t, p.y + p.vy * t); x.lineTo(p.x + p.vx * (t - 0.03), p.y + p.vy * (t - 0.03)); x.stroke(); }
      x.restore();
      for (const p of S.shots) {
        const sp = SPR[p.img];
        if (p.trail) for (let q = 3; q >= 1; q--) { x.globalAlpha = 0.16 * (4 - q); x.drawImage(sp, p.x - p.vx * 0.025 * q - sp.width / 2, p.y - p.vy * 0.025 * q - sp.height / 2); }   // traînée des pièces rapides
        x.globalAlpha = 1; x.save(); x.translate(p.x, p.y); x.rotate(p.rot * 0.25); x.drawImage(sp, -sp.width / 2, -sp.height / 2); x.restore();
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
      const ta = S.textOff ? 1 - cl((T - S.textOff) / 0.4) : 1; if (ta <= 0) return;
      x.globalAlpha = ta;
      const fs = Math.round(Math.min(24, W * 0.052)), maxW = Math.min(W - 32, G.s + G.cell * 1.5);
      x.font = `600 ${fs}px Inter, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      // coupure en lignes sur le texte ENTIER (les lignes ne sautent pas pendant la frappe), puis on n'affiche que ce qui est tapé
      const lines = []; let cur = "";
      for (const w of S.text.split(" ")) { const t = cur ? cur + " " + w : w; if (cur && x.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
      lines.push(cur);
      const lh = fs * 1.3, jit = S.phase === "intro" || S.wave === WAVES.length - 1 ? 0.6 : 0;
      let left = S.typed; const y0 = S.textY - (lines.length - 1) * lh;
      lines.forEach((ln, i) => {
        const part = ln.slice(0, Math.max(0, left)); left -= ln.length + 1; const y = y0 + i * lh;
        if (!part) return;
        x.fillStyle = "rgba(0,0,0,0.7)"; x.fillText(part, W / 2 + 2, y + 2);
        x.fillStyle = PAPER; x.fillText(part, W / 2 + (Math.random() - 0.5) * jit, y + (Math.random() - 0.5) * jit);
      });
      x.globalAlpha = 1;
    }
    function drawHud() {
      const y = G.y0 + G.s + Math.max(26, G.cell * 0.55), w = G.s, x0 = G.x0, fs = Math.round(Math.min(17, W * 0.04));
      x.globalAlpha = cl(S.tr * 2);
      x.font = `700 ${fs}px Rajdhani, Inter, sans-serif`; x.textBaseline = "middle"; x.textAlign = "left";
      x.fillStyle = PAPER; x.fillText("ROI", x0, y);
      const bx = x0 + fs * 2.4, bw = w * 0.52, bh = Math.max(9, fs * 0.6);
      x.fillStyle = "rgba(255,255,255,0.08)"; x.fillRect(bx, y - bh / 2, bw, bh);
      const k = S.hp / B.HP; x.fillStyle = k > 0.35 ? PAPER : RED; x.fillRect(bx, y - bh / 2, bw * k, bh);
      x.fillStyle = PAPER; x.fillText(`${S.hp} / ${B.HP}`, bx + bw + fs * 0.6, y);
      x.textAlign = "right"; x.fillStyle = RED; x.fillText("E.N.O.S.", x0 + w, y);
      const py = y + Math.max(18, fs * 1.3), n = WAVES.length, gap = 4, sw = (w - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) { const d2 = i < S.wave || S.phase === "win" ? 1 : i === S.wave ? cl((mnow() - bt(WAVES[i].bar)) / (bt(WAVES[i].end) - bt(WAVES[i].bar))) : 0; x.fillStyle = "rgba(255,255,255,0.10)"; x.fillRect(x0 + i * (sw + gap), py, sw, 2); x.fillStyle = "rgba(239,234,223,0.75)"; x.fillRect(x0 + i * (sw + gap), py, sw * d2, 2); }
      x.globalAlpha = 1;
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
    if (o._wave != null) { const w = cl(o._wave, 0, WAVES.length - 1); S.phase = "fight"; S.peek = 1; S.tr = 1; S.soulSet = true; S.soul.x = G.cx; S.soul.y = G.cy; S.look = "soul"; T = 2; clock(bt(WAVES[w].bar) - 0.05); schedule(w); }   // tests : directement à une vague
    else intro();
    loop();
  }
})();
