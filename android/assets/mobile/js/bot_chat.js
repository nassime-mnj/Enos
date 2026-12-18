"use strict";
// CHAT BOX DES BOTS (Défis) : illustration + bulle de parole façon Chess.com + messagerie. Répliques PRÉ-ÉCRITES (js/bot_lines.js), aucune clé d'API requise ;
// avec une clé Groq, les moments forts (et tes messages, face à un seul bot) peuvent en plus passer par le LLM avec le style du personnage.
// Plusieurs bots peuvent parler dans la même partie (combats) : chaque côté a sa bannière, un transcript partagé réunit tout.
(() => {
  const E = window.ENOS, $ = E.$, esc = E.esc;
  const CH = {
    nasko: { name: "Nasko", img: "img/bots/nasko.png", style: "Tu es Nasko, 20 ans, étudiant en prépa/école d'ingé, joueur d'échecs amateur (Scandinave, Gambit Alien). Tu parles en français d'ado, ironique et un peu intello : « bg », « blud », « psk », « ct », « frr », « comme quoi », « doucement », des 😭😂, tu te moques de toi-même, tu parles d'accuracy et de « !! » ou tomate." },
    penoire: { name: "Nasko (pénoire)", img: "img/bots/penoire.png", title: "IM", style: "Tu es Nasko version « pénoire » : 2500 Elo, chasseur de coups brillants, très sûr de toi, taquin et arrogant mais jamais méchant. Tu parles en français d'ado comme Nasko : « bg », « blud », « doucement », « comme quoi », « rincé », « Super Nova vs Dying Ant », 😭😂." },
    lelex: { name: "Lelex", img: "img/bots/lelex.png", style: "Tu es Lelex, 20 ans, joueur d'échecs amateur. Tu parles en français d'ado, phrases très courtes, taquin : « XDDD », « vrm mdrr », « C'est réel », « Att att », « On va rire un peu », « Fraude sur fraude », « frérot », « la belle époque »." },
    naskurieux: { name: "Naskurieux", img: "img/bots/naskurieux.png", title: "GM", style: "Tu es Naskurieux, agent secret en costume noir avec oreillette, version « furieuse » de Nasko. Tu démarres à 1 Elo (tu es nul) mais tu es Grand Maître : à chaque erreur de ton adversaire tu gagnes 200 Elo et tu deviens de plus en plus sûr de toi. Français d'ado, ironique : « bg », « blud », « mission », « oreillette », « comme quoi » 😭." },
    ghorghor: { name: "GhorGhor", img: "img/bots/ghorghor.png", style: "Tu es GhorGhor, bot de 1400 Elo, pote de Lelex : phrases très courtes, taquin, « XDDD », « vrm mdrr », « C'est réel », « Att att ». Tu caches une vraie puissance." },
    ghorreal: { name: "GhorGhor le vrai", img: "img/bots/ghorghor_vrai.png", title: "GM", style: "Tu es GhorGhor le vrai, Grand Maître 3200 Elo, calme, froid, menaçant, lunettes noires. Phrases courtes et sombres en français, une pointe d'humour noir." },
    vinasko: { name: "Vinymo & Nasko", img: "img/bots/vinasko.png", title: "GM", duo: true, style: "" },        // deux voix qui réfléchissent à voix haute : tout passe par js/duo.js (E.duo)
    naskolit: { name: "Naskolit", img: "img/bots/naskolit.png", title: "GM", mute: true, style: "" },
    naskoprime: { name: "Nasko Prime", img: "img/bots/naskoprime.png", title: "GM", style: "Tu es Nasko Prime, version chad de Nasko : costume noir, lunettes noires, très sûr de toi, 2850 Elo. Ton seul but : que la partie finisse PAT (tu prends tout, tu ne mates jamais, tu enfermes le roi adverse jusqu'à ce qu'il n'ait plus aucun coup). Phrases très courtes, français d'ado (« bg »), jamais méchant, jamais de référence religieuse." },
    jester: { name: "Le Jester", img: "img/bots/jester.png", style: "Tu es le Jester, bouffon de cour élégant et malicieux, joueur d'échecs. Tu parles en français avec esprit : allusions à la cour, aux cartes, à la roue du destin, jamais lourd ni répétitif ; une phrase courte, un trait d'humour fin, parfois une devinette." },
    raph: { name: "Raph", img: "img/bots/raph.png", style: "Tu es Raph, co-fondateur de DualPulse (la société qui fait E.N.O.S.). Détendu, sûr de toi, un brin taquin, tu parles comme un jeune patron cool. Phrases courtes, en français." },
    raph2: { name: "Raph", variant: true, img: "img/bots/raph2.png", style: "Tu es Raph, co-fondateur de DualPulse. Tu as perdu l'avantage : tu te concentres, tu parles moins, plus sérieux. Phrases très courtes, en français." },
    raph3: { name: "E.N.O.S.", variant: true, title: "GM", img: "img/bots/raph3.png", style: "Tu es E.N.O.S., l'IA de DualPulse, qui se dresse dans le dos de Raph, son maître, pour punir son adversaire. Solennel, menaçant. En français." },
    eto: { name: "ETO", title: "GM", img: "img/bots/eto.png", anim: "eto", ph: ["ETO", "#1acfd6"], style: "Tu es ETO, professeur d'échecs et vrai pédagogue : tu expliques l'idée derrière le coup, tu donnes la méthode, tu poses la question qui fait trouver, tu encourages sans flatter. Ton posé et chaleureux, jamais zen ni poétique. Phrases courtes, en français." },
    enos: { name: "E.N.O.S.", title: "GM", img: "img/bots/enos.png", anim: "enos", ph: ["ENOS", "#e0243c"], style: "Tu es E.N.O.S., IA froide, précise et technique, un brin arrogante. Phrases courtes, en français." },
  };
  // probabilité qu'un événement déclenche une réplique ; les moments forts parlent toujours
  const PROB = { greet: 1, open_announce: 0.85, open_end: 0.7, open_refused: 1, bot_brilliant: 1, h_brilliant: 1, bot_blunder: 0.95, h_blunder: 0.95, bot_mistake: 0.5, h_mistake: 0.5, super: 0.8, good: 0.18, h_good: 0.2,
    check: 0.35, check_received: 0.35, elo_up: 1, elo_self: 1, transform: 1, r_target: 1, r_capture: 0.5, r_lost: 0.6, r_elim_win: 1, r_elim_lose: 1, r_storm: 0.5, r_win: 1, wheel_low: 1, wheel_mid: 1, wheel_high: 1, minor_lost: 0.9, frustration: 0.6, winning: 0.5, mate_coming: 1, mate_danger: 1, mate_win: 1, mate_lose: 1, draw: 1, resign_win: 1, chat: 0.14 };
  const STRONG = new Set(["r_target", "r_elim_win", "r_elim_lose", "r_win", "wheel_low", "wheel_mid", "wheel_high", "elo_up", "elo_self", "transform", "minor_lost", "greet", "open_announce", "open_end", "open_refused", "bot_brilliant", "h_brilliant", "bot_blunder", "h_blunder", "mate_coming", "mate_danger", "mate_win", "mate_lose", "draw", "resign_win"]);
  const END = new Set(["mate_win", "mate_lose", "draw", "resign_win"]);
  const MIN_GAP = 2;                                                  // demi-coups minimum entre deux répliques d'un même personnage (hors moments forts)
  const LLM_KINDS = new Set(["bot_brilliant", "bot_blunder", "h_brilliant", "h_blunder", "mate_win", "mate_lose"]);
  const LINES = () => window.ENOS_BOT_LINES || {};
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  let ALL = [], TR = null, ply = 0, lastSpoke = -1;                  // instances actives, transcript partagé, demi-coup courant, dernier demi-coup où quelqu'un a parlé
  const llmOn = () => E.ai && E.ai.configured && E.ai.configured() && E.settings.get("chess.comment", true);

  // TITRES façon Chess.com (badge rouge) selon l'Elo : GM ≥ 2800 · IM ≥ 2500 · FM ≥ 2300 · CM ≥ 2200 ; `special` impose un titre (Naskurieux est GM à 1 Elo)
  const titleOf = (elo, special) => (special !== undefined && special !== null ? special : elo >= 2800 ? "GM" : elo >= 2500 ? "IM" : elo >= 2300 ? "FM" : elo >= 2200 ? "CM" : "");
  const badge = (t) => (t ? `<span class="ttl ttl-${t}" title="${{ GM: "Grand Maître", IM: "Maître International", FM: "Maître FIDE", CM: "Candidat Maître" }[t] || t}">${t}</span>` : "");
  const avatar = (id, cls) => { const c = CH[id]; if (c.persona && E.personaTalk) return E.personaTalk.avatar(id, cls); if (c.anim && E.animIcons) return E.animIcons.canvas(c.anim, cls || ""); return c.img ? `<img class="bot-av ${cls || ""}" src="${c.img}" alt="${esc(c.name)}">` : `<div class="bot-av ph ${cls || ""}" style="--c:${c.ph[1]}">${esc(c.ph[0])}</div>`; };

  /**
   * Montre un personnage dans `host`. opts : {opp: () => nom de l'adversaire, ctx: () => ({summary}), log: historique + champ de saisie (face à un seul bot), shared: transcript partagé (combats)}.
   * Retourne l'instance ({say(kind, data), el}) ou null.
   */
  function mount(host, id, opts) {
    const c = CH[id];
    if (!c || !host) return null;
    opts = { ...(opts || {}) };
    if (c.mute) { opts.log = false; opts.shared = false; }                  // Naskolit dort : il ne parle pas (illustration seule)
    const I = { id, host, opts, msgs: [], unread: 0, gap: 99, llm: 0, alive: true };
    host.hidden = false;
    host.innerHTML = `<div class="bot-banner">${avatar(id, c.mute ? "mute" : "")}<div class="bot-bubble" hidden><small>${badge(c.title)}${esc(c.name)}</small><span class="bot-t"></span></div>${opts.log || opts.shared ? `<button class="bot-chatbtn" aria-label="Chat">💬<i hidden></i></button>` : ""}</div>
      ${opts.log ? `<div class="bot-log" hidden><div class="bot-msgs"></div><form class="bot-in"><input type="text" maxlength="160" placeholder="Écris à ${esc(c.name)}…" enterkeyhint="send" autocomplete="off"><button type="submit" aria-label="Envoyer">➤</button></form></div>` : ""}`;
    const btn = host.querySelector(".bot-chatbtn");
    if (btn) btn.onclick = () => { const l = opts.shared ? TR && TR.host : host.querySelector(".bot-log"); if (!l) return; l.hidden = !l.hidden; if (!l.hidden) { I.unread = 0; unreadBadge(I); scroll(l); } };
    const form = host.querySelector(".bot-in");
    if (form) form.onsubmit = (e) => { e.preventDefault(); const i = form.querySelector("input"), t = i.value.trim(); if (t) { i.value = ""; userSays(I, t); } };
    I.say = (kind, d, force) => fire(I, kind, d, force);
    I.tell = (text) => speak(I, text, "greet");                              // phrase imposée (retour d'E.N.O.S. après son absence) : bulle + voix si elle est enregistrée
    I.ghost = () => ghost(I);
    ALL.push(I);
    return I;
  }
  /** Change le personnage d'une instance (GhorGhor → GhorGhor le vrai) : mêmes options, même emplacement. */
  function replace(I, id, kindFx) {
    if (!I || !CH[id]) return I;
    const host = I.host, opts = I.opts;
    I.alive = false; ALL = ALL.filter((x) => x !== I);
    const n = mount(host, id, opts);
    if (n) { const av = host.querySelector(".bot-av"); if (av && kindFx) av.classList.add(kindFx); }
    return n;
  }
  /** Transcript partagé des combats (tous les personnages, noms en tête). */
  function mountTranscript(host) { TR = { host, msgs: [] }; host.hidden = true; host.innerHTML = '<div class="bot-msgs"></div>'; }
  function unmountAll() {
    ALL.forEach((I) => { I.alive = false; if (I.host) { I.host.innerHTML = ""; I.host.hidden = true; } });
    if (TR && TR.host) { TR.host.innerHTML = ""; TR.host.hidden = true; }
    ALL = []; TR = null; ply = 0; lastSpoke = -1;
    if (E.duo) E.duo.hush();
    if (E.meetVoice) E.meetVoice.stop();                               // rencontre entre bots dite à l'oral (js/meet_voice.js) : coupée en quittant la partie
  }
  /** À appeler une fois par demi-coup joué : fait avancer les compteurs anti-bavardage. */
  function tick() { ply++; ALL.forEach((I) => I.gap++); }

  const unreadBadge = (I) => { const i = I.host.querySelector(".bot-chatbtn i"); if (i) { i.hidden = !I.unread; i.textContent = I.unread; } };
  const scroll = (box) => { const m = box && (box.querySelector(".bot-msgs") || box); if (m) m.scrollTop = m.scrollHeight; };
  function log(I, who, text, nm) {
    const row = (name) => `<div class="bot-m ${who}"${nm ? ` data-who="${esc(nm)}"` : ""}>${name ? `<b>${esc(name)}</b> ` : ""}${esc(text)}</div>`;
    if (I.opts.log) {
      const m = I.host.querySelector(".bot-msgs");
      m.insertAdjacentHTML("beforeend", row(nm || ""));
      while (m.children.length > 40) m.firstChild.remove();
      scroll(m);
      if (who === "b" && I.host.querySelector(".bot-log").hidden) { I.unread++; unreadBadge(I); }
    }
    if (TR) {
      const m = TR.host.querySelector(".bot-msgs");
      m.insertAdjacentHTML("beforeend", row(who === "b" ? CH[I.id].name + (nm ? " · " + nm : "") : ""));
      while (m.children.length > 60) m.firstChild.remove();
      scroll(m);
      if (who === "b" && TR.host.hidden) { ALL.filter((x) => x.opts.shared).forEach((x) => { x.unread++; unreadBadge(x); }); }
    }
  }

  const fmt0 = (t, I, d) => t.replace(/\{(a|b|n|t|sec|avg|piece|ton|ce|sq|time|s1|s2|s3|games|losses|m|fav|k|h|all|allT|p1|p2)\}/g, (x, k) => (d && d[k] != null ? String(d[k]) : x)).replace(/(^|[.!?…] )(ton|ta|ce|cette) /g, (w, a, b) => a + b[0].toUpperCase() + b.slice(1) + " ").replace(/\{me\}/g, (I.opts.opp && I.opts.opp()) || (E.userName && E.userName()) || (E.ai && E.ai.name && E.ai.name()) || "toi").replace(/\{san\}/g, (d && d.san) || "ce coup").replace(/\{elo\}/g, (d && d.elo) || "").replace(/\{open\}/g, (d && d.open) || "cette ouverture");
  const fmt = (t, I, d) => fmt0(t, I, d).replace(/(?<!\.)\.\.(?!\.)/g, ".");                 // « G.R.I.N.. » : un nom en sigle à la fin d'une phrase garde un seul point

  /** Le personnage « tape » (3 points), puis la réplique apparaît dans la bulle et l'historique. */
  /** Les répliques d'un même personnage passent l'une après l'autre (chacune reste lisible au moins 1,4 s). */
  function speak(I, text, kind) { I.pending = (I.pending || 0) + 1; if (I.pending > 3) { I.pending--; return I.q; } I.q = (I.q || Promise.resolve()).then(() => speakNow(I, text, kind)).then(() => E.sleep(1400)).catch(() => {}).then(() => { I.pending--; }); return I.q; }
  async function speakNow(I, text, kind) {
    if (!I.alive || !text) return;
    const bub = I.host.querySelector(".bot-bubble"), t = I.host.querySelector(".bot-t"), av = I.host.querySelector(".bot-av");
    if (!bub) return;
    bub.hidden = false; t.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; av.classList.add("talk"); const animId = CH[I.id] && CH[I.id].anim; if (animId && E.animIcons) E.animIcons.mood(av, animId === "eto" ? "talk" : "think");
    await E.sleep(350 + Math.min(800, text.length * 12));
    if (!I.alive) return;
    const vx = voiceFor(I.id, text, kind); if (vx.text) text = vx.text;
    // data-len : la bulle garde sa taille, c'est le texte qui s'ajuste (scène de jeu, css/play_feel.css)
    t.textContent = text; bub.dataset.len = text.length > 120 ? "l" : text.length > 70 ? "m" : "s"; av.classList.remove("talk"); if (vx.src) playVoice(vx.src, I.id); if (animId && E.animIcons) E.animIcons.mood(av, E.animIcons.moodOf(animId, kind), 4200);
    bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop");
    log(I, "b", text);
    I.gap = 0; lastSpoke = ply;
    if (E.botChat && E.botChat.onSay) { try { E.botChat.onSay(I.id, text, kind || "", ply, vx.src || ""); } catch (e) { /* enregistrement facultatif */ } }
  }

  /** kind : voir js/bot_lines.js. d : {san, open}. Renvoie true si le personnage va parler. */
  let hushUntil = 0;                                                  // rencontre entre bots (js/bot_meet.js) : pas de bavardage ordinaire pendant leur échange
  function fire(I, kind, d, force) {
    if (!I || !I.alive) return false;
    if (Date.now() < hushUntil && !force && !END.has(kind)) return false;
    if (CH[I.id].duo) return !!(E.duo && E.duo.event(I, kind, d, force));          // Vinymo & Nasko : scènes à deux voix (js/duo.js)
    if (CH[I.id].persona) return !!(E.personaPlay && E.personaPlay.generic(I, kind));   // roster principal : dialogues décidés par événement (js/persona_play.js, js/persona_talk.js), jamais au hasard
    const strong = force || STRONG.has(kind), p = force ? 1 : PROB[kind] == null ? 0.2 : PROB[kind];
    if (!strong && I.gap <= MIN_GAP) return false;
    if (!strong && lastSpoke === ply) return false;                   // un seul bavard par demi-coup, sauf moment fort
    if (Math.random() > p) return false;
    const list = (LINES()[I.id] || {})[kind];
    if (!list || !list.length) return false;
    const local = fmt(pick(list), I, d);
    if (llmOn() && LLM_KINDS.has(kind) && !END.has(kind) && I.llm < 10 && !I.opts.shared && Math.random() < 0.5) {
      I.llm++;
      ask(I, `Événement : ${LABEL[kind]}${d && d.san ? " (coup " + d.san + ")" : ""}. Réagis en UNE phrase courte.`).then((t) => speak(I, t || local, kind), () => speak(I, local, kind));
      return true;
    }
    speak(I, local, kind);
    return true;
  }
  // ---- VOIX (E.N.O.S. : phrases enregistrées avec ElevenLabs, js/voice_index.js) ; une phrase chiffrée (coup, case, secondes…) reçoit une « chute » dite à voix haute
  const MIND_DYN = /^(predict_hit|predict_streak|seq_hit|touch_|slow|hanging|hesitate_pair|memory_|mate_seen|clock_low|late)/;
  let audio = null;
  function voiceFor(id, text, kind) {
    const V = (window.ENOS_VOICE || {})[id]; if (!V || !E.botVoice) return {};
    if (V[text]) return { src: V[text] };
    const st = (LINES()[id] || {}).sting;
    if (st && kind && MIND_DYN.test(kind) && Math.random() < 0.6) { const s = pick(st.filter((x) => V[x]).concat([])); if (s) return { text: text + " " + s, src: V[s] }; }
    return {};
  }
  // deux bots qui parlent dans la même partie (combat) : une voix attend la fin de l'autre (5 s au plus), jamais deux voix l'une sur l'autre
  const otherBusy = () => !!((E.personaVoice && E.personaVoice.busy && E.personaVoice.busy()) || (E.meetVoice && E.meetVoice.busy && E.meetVoice.busy()));
  async function playVoice(name, id) {
    if (!E.settings.get("chess.botvoice", true)) return;
    for (let t = 0; t < 50 && otherBusy(); t++) await E.sleep(100);
    try { const url = await E.botVoice.url(name, id); if (audio) audio.pause(); audio = new Audio(url); audio.volume = 1; const pr = audio.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* audio indisponible */ }
  }
  // ---- DUO (Vinymo & Nasko) : une bulle, deux orateurs ; le nom de celui qui parle s'affiche (bleu Vinymo, rouge Nasko, css/duo.css), l'historique garde qui a dit quoi
  function duoTyping(I, who, name) {
    if (!I || !I.alive) return;
    const bub = I.host.querySelector(".bot-bubble"), t = I.host.querySelector(".bot-t"); if (!bub) return;
    bub.hidden = false; bub.dataset.who = who; t.innerHTML = `<b class="duo-who ${who}">${esc(name)}</b> <span class="dots"><i></i><i></i><i></i></span>`;
  }
  function duoLine(I, who, name, text, kind) {
    if (!I || !I.alive) return;
    const bub = I.host.querySelector(".bot-bubble"), t = I.host.querySelector(".bot-t"); if (!bub) return;
    bub.hidden = false; bub.dataset.who = who;
    t.innerHTML = `<b class="duo-who ${who}">${esc(name)}</b> ${esc(text)}`;                        // le nom de celui qui parle EN TÊTE du texte : la bulle garde sa hauteur fixe en partie bub.dataset.len = text.length > 120 ? "l" : text.length > 70 ? "m" : "s";
    bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop");
    log(I, "b", text, name);
    I.gap = 0; lastSpoke = ply;
    if (E.botChat && E.botChat.onSay) { try { E.botChat.onSay(I.id, name + " : " + text, kind || "", ply, ""); } catch (e) { /* enregistrement facultatif */ } }
  }
  /** Points de suspension qui apparaissent… puis s'effacent sans un mot. */
  function ghost(I) { if (!I) return; I.q = (I.q || Promise.resolve()).then(() => ghostNow(I)).catch(() => {}); }
  async function ghostNow(I) {
    if (!I || !I.alive) return;
    const bub = I.host.querySelector(".bot-bubble"), t = I.host.querySelector(".bot-t"); if (!bub) return;
    const prev = t.innerHTML, wasHidden = bub.hidden; bub.hidden = false; t.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    await E.sleep(2200 + Math.random() * 2200); if (!I.alive) return;
    if (t.querySelector(".dots")) { t.innerHTML = prev; bub.hidden = wasHidden; }
  }
  const LABEL = { bot_brilliant: "tu viens de jouer un coup brillant", bot_blunder: "tu viens de faire une énorme gaffe", h_brilliant: "ton adversaire vient de jouer un coup brillant", h_blunder: "ton adversaire vient de faire une énorme gaffe" };

  async function ask(I, text) {
    const c = CH[I.id], x = (I.opts.ctx && I.opts.ctx()) || {};
    const sys = `${c.style} Tu joues une partie d'échecs contre ${(I.opts.opp && I.opts.opp()) || "ton ami"}. Réponds en UNE ou DEUX phrases très courtes, en français, dans ce style, sans insulte, sans markdown. Contexte : ${x.summary || "début de partie"}.`;
    const t = await E.ai.chat("enos", text, () => {}, { oneShot: true, system: sys });
    return String(t || "").replace(/\s+/g, " ").trim().slice(0, 200);
  }

  async function userSays(I, text) {
    log(I, "u", text);
    I.gap = 99;
    if (CH[I.id].duo) { if (E.duo) E.duo.reply(I); return; }
    const L = LINES()[I.id] || {};
    const k = /\b(nul|nulle|mauvais|noob|ez|facile|fraude|forfait|600|joues mal)\b/i.test(text) ? "reply_insult" : /\b(gg|bravo|bien jou\w*|respect|bien vu|joli)\b/i.test(text) ? "reply_gg" : /\?/.test(text) ? "reply_q" : "reply";
    let out = null;
    if (llmOn() && I.llm < 14) { I.llm++; try { out = await ask(I, text); } catch (e) { out = null; } }
    if (!I.alive) return;
    speak(I, out || fmt(pick(L[k] || L.reply || ["…"]), I, {}));
  }

  /** Fin de partie : le vainqueur brille, le perdant se grise. winner : "w" | "b" | "" ; colorOf : instance -> couleur. */
  function result(winnerInst) { ALL.forEach((I) => { const a = I.host.querySelector(".bot-av"); if (a) { a.classList.toggle("win", I === winnerInst); a.classList.toggle("lose", !!winnerInst && I !== winnerInst); } }); }

  E.botChat = { voiceBusy: () => !!(audio && !audio.paused && !audio.ended), hush: (ms) => { hushUntil = Date.now() + Math.max(0, ms || 0); }, replace, titleOf, badge, has: (id) => !!CH[id], duoLine, duoTyping, mount, mountTranscript, unmountAll, tick, result, avatar, bots: CH, count: () => ALL.length };
})();
