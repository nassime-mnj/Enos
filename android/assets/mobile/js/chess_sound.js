"use strict";
// EFFETS SONORES DES ÉCHECS (Web Audio) : déplacement, échec, promotion, mat = vrais sons Chess.com embarqués (chess_sounds_data.js, mp3 en base64) ;
// prise = synthétisée (claquement grave + souffle). Le contexte audio démarre au premier geste de l'utilisateur (règle d'Android).
(() => {
  const E = window.ENOS;
  const S = (E.chessSound = {});
  let ctx = null;
  const bufs = {};

  S.ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());        // contexte partagé (Chess Edit Studio y programme ses sons à la frame près)
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  // 1.177 (chauffe) : application cachée = contexte audio suspendu (le fil audio ne tourne plus à vide), repris au retour s'il tournait
  let wasOn = false;
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) { wasOn = ctx.state === "running"; if (wasOn) ctx.suspend().catch(() => {}); } else if (wasOn && ctx.state === "suspended") ctx.resume().catch(() => {}); });
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
  const load = (k) => (bufs[k] ??= ac().decodeAudioData(bytes((window.ENOS_CHESS_SND || {})[k] || "")).catch(() => null));

  function capture(a) {
    const t = a.currentTime, g = a.createGain();
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); g.connect(a.destination);
    const o = a.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12); o.connect(g); o.start(t); o.stop(t + 0.17);
    const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.06), a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), ng = a.createGain();
    f.type = "bandpass"; f.frequency.value = 1800; ng.gain.value = 0.5; src.buffer = n; src.connect(f); f.connect(ng); ng.connect(a.destination); src.start(t);
  }

  S.buffer = (kind) => load(kind);                                                      // AudioBuffer décodé d'un son embarqué (move | check | promote | mate | brilliant) ou null

  // TERRAIN ROCKET LEAGUE (skin « rocket », pack privé 1.175 : js/rl.js) : les pièces glissent sur le gazon (son fourni par le propriétaire,
  // audio/rl/gazon.mp3) ; hauteur et vitesse légèrement variées à chaque coup. Absent sur PC (pas de skins).
  // pack Rocket League (skin « rocket ») : gazon sous chaque pièce, touches de balle sur les prises, boost au roque (sons du pack : réglage « pack.sound »)
  const turf = () => !!(E.rl && E.rl.active ? E.rl.active() && E.rl.snd() : E.skins && E.skins.cur && E.skins.cur().id === "rocket");
  function grass(vol) {
    try {
      const g = new Audio((E.assetBase || "") + "audio/rl/gazon.mp3"); g.preservesPitch = false; g.playbackRate = 0.9 + Math.random() * 0.25; g.volume = vol;
      const p = g.play(); if (p && p.catch) p.catch(() => {});
      S.lastGrass = Date.now();
    } catch (e) { /* audio indisponible */ }
  }

  /** kind : move | capture | check | promote | mate | brilliant ; m (facultatif) = le coup ({ san, captured }) */
  S.play = async (kind, m) => {
    if (!E.settings.get("chess.sound", true)) return;
    if (turf() && (kind === "move" || kind === "capture" || kind === "check" || kind === "promote")) {
      grass(kind === "move" ? 1 : 0.7);                                                          // déplacement simple : le gazon seul
      const cap = m ? m.captured : kind === "capture" ? "?" : "";
      if (cap && E.rl && E.rl.hit) { E.rl.hit(m ? m.captured : ""); if (kind === "capture") return; }   // prise : touche de balle (dame : démolition)
      if (m && /^O-O/.test(m.san || "") && E.rl && E.rl.castle) E.rl.castle();                    // roque : boost
      if (kind === "move") return;
    }
    try {
      const a = ac();
      if (a.state === "suspended") await a.resume();
      if (kind === "capture") { const cb = await load("capture"); if (!cb) return capture(a); }
      const b = await load(kind === "capture" || kind === "check" || kind === "promote" || kind === "mate" || kind === "brilliant" ? kind : "move");
      if (!b) return;
      const s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.start();
    } catch (e) { /* audio indisponible : le jeu continue en silence */ }
  };

  /** Son d'un coup d'après sa notation SAN (# mat, + échec, = promotion, x prise). */
  S.forSan = (san, m) => S.play(/#/.test(san) ? "mate" : /\+/.test(san) ? "check" : /=/.test(san) ? "promote" : /x/.test(san) ? "capture" : "move", m);

  /** Son d'un coup : `before` = carte des pièces avant, `uci` le coup, `r` = {check, over} de la position obtenue. */
  S.forMove = (before, uci, r) => {
    const from = uci.slice(0, 2), to = uci.slice(2, 4), p = before[from] || "";
    const cap = !!before[to] || (p.toLowerCase() === "p" && from[0] !== to[0]);
    S.play(r && /mat/i.test(r.over || "") ? "mate" : r && r.check ? "check" : uci[4] ? "promote" : cap ? "capture" : "move");
  };
})();
