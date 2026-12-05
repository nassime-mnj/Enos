"use strict";
// DIALOGUES CONTEXTUELS, RÉACTIONS VISUELLES ET IDENTITÉ SONORE du roster principal (répliques : js/persona_bots.js ; partie : js/persona_play.js).
//
// Gestionnaire CENTRALISÉ : la partie émet des ÉVÉNEMENTS (PT.emit) ; à chaque demi-coup, un seul est retenu, le plus prioritaire :
//   fin (100) > accueil (95) > mat vérifié (90) > sacrifice vérifié (85) > piège réussi (80) > prédiction (75-76) > coup brillant (71-72) > piège déjoué (68)
//   > gaffe (65-66) > renversement de l'évaluation (61-62) > (sous-)promotion (55-57) > entrée en finale (50) > signatures (39-45 : ouverture, restriction, blocus, paradoxe).
// Événements MAJEURS (≥ 60) : toujours dits (sauf probabilité propre au personnage). Événements MINEURS : seulement si `gap` demi-coups (tiré entre 4 et 8) se sont écoulés
// depuis la dernière réplique, et selon la loquacité du personnage (T.I.T.A.N. parle peu). Aucune réplique sans événement : le silence fait partie du personnage.
// Anti-répétition : chaque (personnage, événement) a un SAC de répliques tirées sans remise, gardé entre les parties (réglage persona.bags).
// Réglages : persona.talk (dialogues), persona.voice (voix), persona.vol (volume 0-1). Voix : fichiers préenregistrés par identifiant stable (js/persona_voice.js),
// jamais d'appel à ElevenLabs pendant une partie.
(() => {
  const E = window.ENOS, PT = (E.personaTalk = {});
  const B = () => (E.personaBots ? E.personaBots.BOTS : {}), LN = () => (E.personaBots ? E.personaBots.LINES : {});
  const PRIO = { end: 100, start: 95, mate: 90, sac: 85, trap_hit: 80, predict_hit: 76, predict_miss: 75, brilliant_me: 72, brilliant_you: 71, trap_dodged: 68, blunder_you: 66, blunder_me: 65,
    reversal_up: 62, reversal_down: 61, under_me: 57, under_you: 57, promo_me: 55, promo_you: 55, endgame: 50, endgame_weak: 50, opening: 45, level: 44, squeeze: 42, sig: 41, lock: 40 };
  const MAJOR = 60;
  // probabilités propres (un événement majeur peut être tu : T.I.T.A.N. ne commente pas tout)
  const PROB = { titan: { blunder_you: 0.6, brilliant_you: 0.6, promo_you: 0.5, under_you: 0.6, reversal_down: 0.6, blunder_me: 0.7 },
    grin: { trap_dodged: 0.45, brilliant_you: 0.8 }, echo: { blunder_you: 0.6, trap_dodged: 0.5, brilliant_me: 0.7 } };
  // réactions visuelles par personnage (data-mood sur le portrait, css/persona.css) : [humeur, durée ms, humeur suivante, durée]
  const MOOD = {
    grin: { sac: ["laugh", 1100, "still", 2600], trap_hit: ["laugh", 1300, "still", 3000], blunder_you: ["laugh", 1200, "still", 2600], mate: ["laugh", 900, "still", 3200], "end.win": ["laugh", 1300, "still", 4000],
      "end.win_combo": ["laugh", 1300, "still", 4000], blunder_me: ["still", 3500], "end.loss": ["still", 6000], reversal_down: ["still", 3000], brilliant_you: ["still", 2400], "sig.hang": ["laugh", 700, "still", 1800] },
    titan: { squeeze: ["lock", 1500], lock: ["lock", 1500], mate: ["lock", 1800], blunder_you: ["lock", 1200], "end.win": ["lock", 2000], start: ["lock", 1200] },
    echo: { start: ["learn", 1000], level: ["learn", 900], opening: ["learn", 1000], blunder_you: ["learn", 900], trap_hit: ["learn", 900], trap_dodged: ["learn", 900], brilliant_you: ["learn", 900],
      endgame_weak: ["tilt", 1400], reversal_up: ["tilt", 1200], reversal_down: ["tilt", 1200], "end.loss": ["learn", 1200] },
  };
  const SOUND = { grin: { laugh: "bells" }, titan: { lock: "thud" }, echo: { learn: "ping" } };
  const ONCE = new Set(["start", "endgame", "endgame_weak", "opening", "level", "lock", "mate"]);
  const evBase = (ev) => ev.split(".")[0];
  const prioOf = (ev) => (PRIO[ev] != null ? PRIO[ev] : PRIO[evBase(ev)] != null ? PRIO[evBase(ev)] : 30);
  const cfg = () => ({ talk: E.settings.get("persona.talk", true), voice: E.settings.get("persona.voice", true), vol: Math.max(0, Math.min(1, +E.settings.get("persona.vol", 0.8))) });
  PT.cfg = cfg;
  PT.PRIO = PRIO;

  // ------------------------------------------------------------------ état d'un personnage dans une partie
  /** nouvel état (un par personnage du roster présent dans la partie) */
  PT.state = (id, col) => ({ id, col, ply: 0, last: -99, gap: 4 + Math.floor(Math.random() * 5), buf: [], timer: 0, I: null, said: {}, log: [] });
  /** un demi-coup vient d'être joué */
  PT.tick = (st) => { if (st) st.ply++; };
  /** émet un événement ; data : valeurs des {champs} de la réplique. Les événements d'un même demi-coup sont départagés par priorité. */
  PT.emit = (st, ev, data) => {
    if (!st || !LN()[st.id]) return;
    if (ONCE.has(evBase(ev)) && st.said[evBase(ev)]) return;
    st.buf.push({ ev, data: data || {}, prio: prioOf(ev) });
    if (!st.timer) st.timer = setTimeout(() => flush(st), 30);
  };
  /** départage immédiat (fin de partie) */
  PT.flush = (st) => { if (st) { clearTimeout(st.timer); flush(st); } };
  function flush(st) {
    st.timer = 0;
    const buf = st.buf.sort((a, b) => b.prio - a.prio); st.buf = [];
    for (const x of buf) {
      const lines = (LN()[st.id] || {})[x.ev];
      if (!lines) continue;
      const major = x.prio >= MAJOR, bot = B()[st.id] || {}, p = (PROB[st.id] || {})[x.ev];
      if (!major && st.ply - st.last < st.gap) return;                                       // trop tôt depuis la dernière réplique : silence
      const roll = Math.random();
      if (major ? p != null && roll > p : roll > (p != null ? p : bot.talk == null ? 0.6 : bot.talk)) { mood(st, x.ev); return; }   // il se tait, mais son visage réagit
      const pick = choose(st.id, x.ev, lines, x.data);
      if (!pick) continue;
      say(st, x.ev, pick.key, pick.text, !pick.dyn);
      return;
    }
  }
  const fill = (t, d) => t.replace(/\{(\w+)\}/g, (m, k) => { const v = d[k] != null ? d[k] : d[k.toLowerCase()] != null && /^[A-Z]/.test(k) ? String(d[k.toLowerCase()]).replace(/^./, (c) => c.toUpperCase()) : null; return v == null ? "\u0000" : String(v); });
  /** réplique tirée SANS REMISE (sac par personnage + événement, conservé entre les parties) ; une réplique dont un {champ} manque est écartée (jamais de chiffre inventé) */
  function choose(id, ev, lines, data) {
    const keys = Object.keys(lines), bagKey = id + "." + ev;
    let bags = E.settings.get("persona.bags", {}) || {};
    let bag = (bags[bagKey] || []).filter((k) => keys.includes(k));
    const usable = (k) => fill(lines[k], data).indexOf("\u0000") < 0;
    if (!bag.some(usable)) { bag = keys.slice().sort(() => Math.random() - 0.5); const last = (bags[bagKey + "!"] || ""); if (bag.length > 1 && bag[0] === last) bag.push(bag.shift()); }
    const k = bag.find(usable);
    if (!k) return null;
    bag = bag.filter((x) => x !== k);
    bags = { ...bags, [bagKey]: bag, [bagKey + "!"]: k };
    E.settings.set("persona.bags", bags);
    return { key: k, text: fill(lines[k], data), dyn: /\{\w+\}/.test(lines[k]) };
  }
  PT._choose = choose;
  function say(st, ev, key, text, voiced) {
    st.last = st.ply; st.gap = 4 + Math.floor(Math.random() * 5);
    if (ONCE.has(evBase(ev))) st.said[evBase(ev)] = 1;
    const id = st.id + "." + ev + "." + key, c = cfg();
    st.log.push({ ply: st.ply, ev, id, text });
    mood(st, ev);
    if (!c.talk) return;                                                                      // mode silencieux : aucune bulle, aucune voix (les réactions du visage restent)
    if (st.I && st.I.tell) st.I.tell(text);
    if (c.voice && voiced && E.personaVoice) setTimeout(() => E.personaVoice.play(id, c.vol, text), 350 + Math.min(800, text.length * 12));
  }
  PT.say = say;

  // ------------------------------------------------------------------ portrait animé (propre à chaque personnage)
  /** portrait du chat des bots (remplace l'image simple) : image + effets (LED, yeux) positionnés sur l'illustration */
  PT.avatar = (id, cls) => {
    const b = B()[id];
    if (!b) return "";
    const fx = b.fx || {}, esc = E.esc || ((s) => s);
    const led = fx.led ? `<i class="pv-led${fx.wide ? " wide" : ""}" style="left:${fx.led[0]}%;top:${fx.led[1]}%;--s:${fx.led[2]}%;--c:${fx.led[3]}"></i>` : "";
    const eyes = (fx.eyes || []).map((e, i) => `<i class="pv-eye e${i}" style="left:${e[0]}%;top:${e[1]}%;--c:${e[2]}"></i>`).join("");
    return `<div class="bot-av pv pv-${id} ${cls || ""}" data-mood=""><img src="${b.img}" alt="${esc(b.name)}">${led}${eyes}<i class="pv-scan"></i></div>`;
  };
  /** réaction visuelle : humeur puis humeur suivante, coupures NETTES (pas de transition : G.R.I.N. passe du rire à l'immobilité d'un coup) */
  function mood(st, ev) {
    const M = (MOOD[st.id] || {})[ev] || (MOOD[st.id] || {})[evBase(ev)];
    if (!M) return;
    const els = [...document.querySelectorAll(".pv-" + st.id)];
    if (!els.length) return;
    clearTimeout(st.moodT1); clearTimeout(st.moodT2);
    const set = (m) => els.forEach((el) => { el.dataset.mood = m; });
    set(M[0]); sound(st.id, M[0]);
    st.moodT1 = setTimeout(() => { if (M[2]) { set(M[2]); st.moodT2 = setTimeout(() => set(""), M[3]); } else set(""); }, M[1]);
  }
  PT.mood = (st, ev) => mood(st, ev);

  // ------------------------------------------------------------------ identité sonore (synthétisée, aucun fichier) : grelots, impact sourd, écho
  let ac = null;
  function sound(id, m) {
    const kind = (SOUND[id] || {})[m];
    if (!kind || !E.settings.get("chess.sound", true)) return;
    const vol = cfg().vol;
    if (!vol) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      const t = ac.currentTime, out = ac.createGain(); out.gain.value = 0.32 * vol; out.connect(ac.destination);
      const tone = (f, t0, dur, type, g0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(g0 || 0.5, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.02); return o; };
      if (kind === "bells") [0, 0.11, 0.2, 0.34].forEach((d, i) => { tone(2350 + (i % 2) * 380, t + d, 0.22, "triangle", 0.35); tone(4700 + (i % 2) * 760, t + d, 0.12, "sine", 0.12); });
      else if (kind === "thud") { const o = tone(70, t, 0.5, "sine", 0.9); o.frequency.exponentialRampToValueAtTime(38, t + 0.45); tone(140, t, 0.08, "square", 0.08); }
      else if (kind === "ping") [0, 0.18, 0.36, 0.54].forEach((d, i) => tone(1320, t + d, 0.3, "sine", 0.45 * Math.pow(0.45, i)));
    } catch (e) { /* audio indisponible */ }
  }
  PT.sound = sound;
})();
