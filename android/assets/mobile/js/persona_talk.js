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
    reversal_up: 62, reversal_down: 61, "sig.narrow": 58, under_me: 57, under_you: 57, promo_me: 55, promo_you: 55, endgame: 50, endgame_weak: 50, opening: 45, level: 44, squeeze: 42, sig: 41, lock: 40 };
  const MAJOR = 60;
  // probabilités propres (un événement majeur peut être tu : T.I.T.A.N. ne commente pas tout)
  const PROB = { titan: { blunder_you: 0.6, brilliant_you: 0.6, promo_you: 0.5, under_you: 0.6, reversal_down: 0.6, blunder_me: 0.7 },
    grin: { trap_dodged: 0.45, brilliant_you: 0.8 }, echo: { blunder_you: 0.6, trap_dodged: 0.5, brilliant_me: 0.7 } };
  // réactions visuelles par personnage (data-mood sur le portrait, css/persona.css) : [humeur, durée ms, humeur suivante, durée]
  const MOOD = {
    // G.R.I.N. CONTRARIÉ OU FURIEUX (« rage ») : il sort de son personnage — plus rien ne bouge, l'œil rouge flambe (HDR), voix plus grave (gen_persona_voice.py, fx_rage)
    grin: { sac: ["laugh", 1100, "still", 2600], trap_hit: ["laugh", 1300, "still", 3000], blunder_you: ["laugh", 1200, "still", 2600], mate: ["laugh", 900, "still", 3200], "end.win": ["laugh", 1300, "still", 4000],
      "end.win_combo": ["laugh", 1300, "still", 4000], blunder_me: ["rage", 3800], "end.loss": ["rage", 6500], "end.draw": ["rage", 3200], reversal_down: ["rage", 3400], brilliant_you: ["rage", 3000],
      "start.revenge": ["rage", 4200], trap_dodged: ["rage", 2400], "sig.hang": ["laugh", 700, "still", 1800] },
    titan: { squeeze: ["lock", 1500], lock: ["lock", 1500], mate: ["lock", 1800], blunder_you: ["lock", 1200], "end.win": ["lock", 2000], start: ["lock", 1200] },
    // GLORIUS : « command » = l'œil d'or s'embrase, le casque se redresse ; « wrath » = l'œil vire au rouge-or, le casque se fige dans l'ombre
    glorius: { start: ["command", 1600], mate: ["command", 3200], sac: ["command", 1800], "sig.narrow": ["command", 1400], brilliant_me: ["command", 1800], blunder_you: ["command", 1200],
      "end.win": ["command", 4500], blunder_me: ["wrath", 2600], reversal_down: ["wrath", 3000], brilliant_you: ["wrath", 2200], "end.loss": ["wrath", 6000], "end.draw": ["wrath", 2500] },
    echo: { start: ["learn", 1000], level: ["learn", 900], opening: ["learn", 1000], blunder_you: ["learn", 900], trap_hit: ["learn", 900], trap_dodged: ["learn", 900], brilliant_you: ["learn", 900],
      endgame_weak: ["tilt", 1400], reversal_up: ["tilt", 1200], reversal_down: ["tilt", 1200], "end.loss": ["learn", 1200] },
  };
  const SOUND = { grin: { laugh: "bells", rage: "growl", hysteria: "bells" }, titan: { lock: "thud" }, echo: { learn: "ping" }, glorius: { command: "clash", wrath: "horn" } };
  // commentaires ordinaires : au moins 20 s entre deux répliques (direction d'écriture : 20 à 35 s) ; les événements majeurs passent toujours
  const GAP_MS = 20000;
  PT.GAP_MS = GAP_MS;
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
      if (!major && (st.ply - st.last < st.gap || Date.now() - (st.lastT || 0) < GAP_MS)) return;   // trop tôt depuis la dernière réplique (demi-coups ET secondes) : silence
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
    st.last = st.ply; st.lastT = Date.now(); st.gap = 4 + Math.floor(Math.random() * 5);
    if (ONCE.has(evBase(ev))) st.said[evBase(ev)] = 1;
    const id = st.id + "." + ev + "." + key, c = cfg();
    st.log.push({ ply: st.ply, ev, id, text });
    mood(st, ev);
    if (!c.talk) return;                                                                      // mode silencieux : aucune bulle, aucune voix (les réactions du visage restent)
    if (st.I && st.I.tell) st.I.tell(text);
    if (c.voice && voiced && E.personaVoice) setTimeout(async () => {
      for (let t = 0; t < 50 && ((E.botChat && E.botChat.voiceBusy && E.botChat.voiceBusy()) || E.personaVoice.busy() || (E.meetVoice && E.meetVoice.busy && E.meetVoice.busy())); t++) await new Promise((r) => setTimeout(r, 100));   // l'autre bot (ou G.R.I.N. contre T.I.T.A.N.) finit sa phrase : pas de coupure
      E.personaVoice.play(id, c.vol, text);
    }, 350 + Math.min(800, text.length * 12));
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
    const at = fx.led ? ` style="--lx:${fx.led[0]}%;--ly:${fx.led[1]}%"` : "";
    return `<div class="bot-av pv pv-${id} ${cls || ""}" data-mood=""${at}><img src="${b.img}" alt="${esc(b.name)}">${led}${eyes}<i class="pv-scan"></i></div>`;
  };
  /** réaction visuelle : humeur puis humeur suivante, coupures NETTES (pas de transition : G.R.I.N. passe du rire à l'immobilité d'un coup) */
  function mood(st, ev) {
    const M = (MOOD[st.id] || {})[ev] || (MOOD[st.id] || {})[evBase(ev)];
    if (!M) return;
    const els = [...document.querySelectorAll(".pv-" + st.id)];
    if (!els.length) return;
    clearTimeout(st.moodT1); clearTimeout(st.moodT2);
    const set = (m) => els.forEach((el) => { el.dataset.mood = m; });
    set(M[0]); sound(st.id, M[0]); if (PT.onMood) try { PT.onMood(st.id, M[0], M[1]); } catch (e) { /* musique facultative */ }
    st.moodT1 = setTimeout(() => { if (M[2]) { set(M[2]); st.moodT2 = setTimeout(() => set(""), M[3]); } else set(""); }, M[1]);
  }
  PT.mood = (st, ev) => mood(st, ev);

  /**
   * FOU RIRE de G.R.I.N. dans la scène de la gaffe (js/enos_peek.js : E.N.O.S. vient voir, G.R.I.N. ne peut plus s'arrêter, E.N.O.S. roaste le joueur).
   * Réplique « hysteria » tirée sans remise, dite tout de suite (hors délai : c'est la scène) ; le portrait reste secoué pendant toute la scène (PT.calm pour finir).
   * Résout quand la voix est finie (ou après un temps de lecture). -> false si le personnage n'a pas de fou rire.
   */
  PT.hysteria = async (st) => {
    const lines = st && (LN()[st.id] || {}).hysteria;
    if (!lines) return false;
    const pick = choose(st.id, "hysteria", lines, {});
    if (!pick) return false;
    st.last = st.ply; st.lastT = Date.now();
    const id = st.id + ".hysteria." + pick.key, c = cfg();
    st.log.push({ ply: st.ply, ev: "hysteria", id, text: pick.text });
    const els = [...document.querySelectorAll(".pv-" + st.id)];
    clearTimeout(st.moodT1); clearTimeout(st.moodT2);
    els.forEach((el) => { el.dataset.mood = "hysteria"; }); sound(st.id, "hysteria");
    st.moodT1 = setTimeout(() => PT.calm(st), 14000);                                         // filet : jamais un rire sans fin
    if (c.talk && st.I && st.I.tell) st.I.tell(pick.text);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    if (c.talk && c.voice && E.personaVoice && E.personaVoice.sayWait) { const ok = await E.personaVoice.sayWait(id, c.vol, pick.text); if (ok) return true; }
    await wait(Math.min(3600, 1200 + pick.text.length * 40));
    return true;
  };
  /** fin de la scène : le rire retombe (secousses courtes) puis plus rien */
  PT.calm = (st) => {
    if (!st) return;
    clearTimeout(st.moodT1); clearTimeout(st.moodT2);
    const els = [...document.querySelectorAll(".pv-" + st.id)], set = (m) => els.forEach((el) => { el.dataset.mood = m; });
    set("laugh"); st.moodT1 = setTimeout(() => { set("still"); st.moodT2 = setTimeout(() => set(""), 1800); }, 900);
  };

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
      else if (kind === "growl") { const o = tone(92, t, 0.9, "sawtooth", 0.22); o.frequency.exponentialRampToValueAtTime(41, t + 0.85); const o2 = tone(46, t, 0.9, "square", 0.08); o2.frequency.exponentialRampToValueAtTime(30, t + 0.85); }   // servo qui descend : il quitte son rôle
      else if (kind === "clash") { [1, 2.76, 5.4, 8.93].forEach((m, i) => tone(196 * m, t, 0.9 - i * 0.15, "triangle", 0.4 / (i + 1)));   // bouclier de bronze frappé : partiels inharmoniques + souffle
        const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2200; const ng = ac.createGain(); ng.gain.value = 0.35; n.buffer = b; n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); }
      else if (kind === "horn") { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1400, t + 0.5); lp.frequency.linearRampToValueAtTime(500, t + 1.3); lp.connect(out);   // cor de guerre grave
        [110, 110.6, 55].forEach((f) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sawtooth"; o.frequency.value = f; g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4); o.connect(g); g.connect(lp); o.start(t); o.stop(t + 1.45); }); }
      else if (kind === "ping") [0, 0.18, 0.36, 0.54].forEach((d, i) => tone(1320, t + d, 0.3, "sine", 0.45 * Math.pow(0.45, i)));
    } catch (e) { /* audio indisponible */ }
  }
  PT.sound = sound;
})();
