"use strict";
// GAMBLING : partie d'échecs « casino » contre un bot, le Croupier (moteur local E.chessLocal, niveau de 400 à 3200 Elo comme « Cours avec ETO »).
// À son tour, au lieu de jouer un coup, on peut MISER une de ses pièces : la roue tourne et la remplace sur sa case par Rien, un Pion, un Cavalier,
// un Fou, une Tour ou une Dame (jackpot). Le Croupier mise lui aussi, rarement (plutôt un pion, plutôt quand il est mal). Plateau rouge et or, musique
// LUXURY en boucle pendant la partie (audio/gamble/luxury.mp3, extrait de 10 min — usage personnel). Styles : css/gamble.css.
//
// RÈGLES DE LA MISE (garde-fous : une position illégale ferait planter chess.js ou Stockfish) — logique pure dans E.gambleRules :
//   - jamais le roi (ni misé, ni gagné) ; pas de mise quand son roi est en échec ;
//   - pas de mise d'une pièce dont la disparition mettrait son roi en échec (pièce clouée) : « Rien » doit toujours rester un tirage possible ;
//   - une pièce sur la 1re ou la 8e rangée ne peut pas devenir un pion : les cases « Pion » sont retirées de la roue pour cette mise ;
//   - une tour misée sur sa case d'origine (a1, h1, a8, h8) fait perdre le roque de ce côté, même si la roue redonne une tour ; la prise en passant
//     est effacée ; le compteur des 50 coups repart à zéro ; miser consomme le tour ;
//   - après la mise, la fin de partie est vérifiée comme après un coup (mat, pat, matériel insuffisant, triple répétition).
// LA ROUE : 20 cases, une case tirée au hasard (uniforme) -> Rien 6/20 (30 %), Pion 5/20 (25 %), Cavalier 3/20 (15 %), Fou 3/20 (15 %), Tour 2/20 (10 %),
//   Dame 1/20 (5 %, jackpot). Sans « Pion » (pièce sur la 1re / 8e rangée) : 15 cases -> Rien 40 %, Cavalier 20 %, Fou 20 %, Tour 13,3 %, Dame 6,7 %.
//   Espérance d'un tirage : 2,1 points (2,47 sans pion) : miser un pion rapporte en moyenne, miser une pièce coûte — la maison gagne sur les grosses mises.
(() => {
  const E = window.ENOS, esc = E.esc;
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const ELOS = [400, 600, 800, 1000, 1200, 1500, 1800, 2200, 2600, 3200];
  const powerOfElo = (e) => Math.max(1, Math.min(100, Math.round(e <= 1500 ? 1 + (e - 250) / 1250 * 49 : 50 + (e - 1500) / 1700 * 50)));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const VAL = { "": 0, p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NAME = { "": "Rien", p: "Pion", n: "Cavalier", b: "Fou", r: "Tour", q: "Dame", k: "Roi" };
  const LET = { n: "C", b: "F", r: "T", q: "D", k: "R" };                                  // notation française (C, F, T, D, R)
  const frSan = (san) => String(san).replace(/[NBRQK]/g, (c) => LET[c.toLowerCase()]);
  // ordre des cases sur la roue : la Dame (or) en haut, les autres alternent rouge / noir
  const WHEEL = ["q", "", "p", "n", "", "b", "p", "r", "", "n", "p", "b", "", "p", "r", "", "n", "p", "b", ""];
  const MUSIC = "audio/gamble/luxury.mp3";
  const pimg = (t, c) => (E.assetBase || "") + (E.skins ? E.skins.of(c || "w", t) : "img/chess/" + (c || "w") + t + ".png");   // skin choisi
  const sgn = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + -n : "0");

  // ------------------------------------------------------------------ règles (pures)
  const R = (E.gambleRules = { WHEEL, VAL, NAME });
  const grid = (fen) => fen.split(" ")[0].split("/").map((row) => { const r = []; for (const ch of row) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) r.push(""); else r.push(ch); } return r; });
  const pack = (b) => b.map((r) => { let s = "", n = 0; r.forEach((c) => { if (!c) n++; else { if (n) s += n; n = 0; s += c; } }); return s + (n ? n : ""); }).join("/");
  /** fen avec `piece` (lettre FEN, "" = case vide) posée sur `sq` ; les autres champs ne changent pas */
  R.put = (fen, sq, piece) => { const b = grid(fen); b[8 - +sq[1]][sq.charCodeAt(0) - 97] = piece || ""; return [pack(b)].concat(fen.split(" ").slice(1)).join(" "); };
  /** cases de la roue pour une mise sur `sq` : pas de « Pion » sur la 1re / 8e rangée */
  R.segments = (sq) => (/[18]$/.test(sq) ? WHEEL.filter((x) => x !== "p") : WHEEL.slice());
  R.odds = (segs) => { const o = {}; segs.forEach((x) => (o[x] = (o[x] || 0) + 1)); return o; };
  /** "" si le camp au trait peut miser la pièce de `sq`, sinon la raison du refus */
  R.check = (fen, sq) => {
    let ch; try { ch = new Chess(fen); } catch (e) { return "Position illisible."; }
    const p = ch.get(sq), turn = ch.turn();
    if (!p) return "Touche une de tes pièces.";
    if (p.color !== turn) return "Ce n'est pas ta pièce.";
    if (p.type === "k") return "Le roi ne se mise jamais.";
    if (ch.in_check()) return "Ton roi est en échec : pare d'abord, la mise attendra.";
    if (ch.game_over()) return "La partie est finie.";
    const t = new Chess(); if (!t.load(R.put(fen, sq, ""))) return "Mise impossible ici.";
    if (t.in_check()) return "Pièce clouée : sans elle, ton roi serait en échec.";
    return "";
  };
  /** position après la mise sur `sq` (résultat `res` : "", p, n, b, r, q) : trait à l'adversaire, roque et prise en passant mis à jour */
  R.apply = (fen, sq, res) => {
    const f = fen.split(" "), turn = f[1], piece = res ? (turn === "w" ? res.toUpperCase() : res) : "";
    const board = R.put(fen, sq, piece).split(" ")[0], g = grid(board + " w"), at = (s) => g[8 - +s[1]][s.charCodeAt(0) - 97];
    const lost = { a1: "Q", h1: "K", a8: "q", h8: "k" }[sq] || "";                         // la tour d'origine est partie au casino : roque perdu de ce côté
    const ok = { K: () => at("e1") === "K" && at("h1") === "R", Q: () => at("e1") === "K" && at("a1") === "R", k: () => at("e8") === "k" && at("h8") === "r", q: () => at("e8") === "k" && at("a8") === "r" };
    const cr = [..."KQkq"].filter((c) => (f[2] || "").includes(c) && c !== lost && ok[c]()).join("") || "-";
    return [board, turn === "w" ? "b" : "w", cr, "-", "0", String((+f[5] || 1) + (turn === "b" ? 1 : 0))].join(" ");
  };
  /** tirage : indice d'une case de `segs` (uniforme). R._force = "q" | "" | … impose le prochain résultat (tests). */
  R.draw = (segs) => {
    if (R._force != null) { const want = R._force; R._force = null; const ids = segs.map((x, i) => (x === want ? i : -1)).filter((i) => i >= 0); if (ids.length) return ids[Math.floor(Math.random() * ids.length)]; }
    return Math.floor(Math.random() * segs.length);
  };
  R.label = (type, sq, res) => "🎰 " + (type === "p" ? "" : LET[type]) + sq + " → " + (res ? NAME[res] : "rien");

  // ------------------------------------------------------------------ sons (Web Audio, synthétisés : tic de la roue, jackpot, perdu)
  let AC = null, MASTER = null;
  const actx = () => {
    if (!E.settings.get("chess.sound", true)) return null;
    try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); MASTER = AC.createGain(); MASTER.gain.value = 0.9; MASTER.connect(AC.destination); } if (AC.state === "suspended") AC.resume(); return AC; } catch (e) { return null; }
  };
  const tone = (ac, type, f0, f1, t, dur, vol, dest) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || MASTER); o.start(t); o.stop(t + dur + 0.02);
  };
  let lastTick = 0;
  const SFX = {
    tick() {                                                                               // le cliquet de la roue frappe le pointeur
      const ac = actx(); if (!ac) return; const now = performance.now(); if (now - lastTick < 22) return; lastTick = now;
      const t = ac.currentTime, f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 1.4; f.connect(MASTER);
      tone(ac, "square", 2300 + Math.random() * 400, 1500, t, 0.03, 0.22, f); tone(ac, "triangle", 900, 600, t, 0.025, 0.08);
    },
    chip() {                                                                               // jeton posé sur le tapis
      const ac = actx(); if (!ac) return; const t = ac.currentTime;
      [0, 0.06].forEach((d) => { tone(ac, "triangle", 1900, 1200, t + d, 0.05, 0.16); tone(ac, "square", 4200, 3000, t + d, 0.02, 0.05); });
    },
    jackpot() {                                                                            // arpège de machine à sous + pluie de pièces
      const ac = actx(); if (!ac) return; const t = ac.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093].forEach((fq, i) => { tone(ac, "triangle", fq, fq, t + i * 0.085, 0.32, 0.2); tone(ac, "square", fq * 2, fq * 2, t + i * 0.085, 0.12, 0.035); });
      for (let i = 0; i < 18; i++) { const d = 0.65 + i * 0.07 + Math.random() * 0.03, fq = 2400 + Math.random() * 1800; tone(ac, "sine", fq, fq * 0.9, t + d, 0.09, 0.07); }
      [1046.5, 1318.5, 1567.98].forEach((fq) => tone(ac, "triangle", fq, fq, t + 0.7, 1.3, 0.09));
    },
    win() { const ac = actx(); if (!ac) return; const t = ac.currentTime; tone(ac, "triangle", 1046.5, 1046.5, t, 0.25, 0.18); tone(ac, "triangle", 1568, 1568, t + 0.11, 0.42, 0.18); },
    meh() { const ac = actx(); if (!ac) return; const t = ac.currentTime; tone(ac, "triangle", 740, 740, t, 0.2, 0.14); tone(ac, "triangle", 587, 587, t + 0.12, 0.3, 0.12); },
    lose() {                                                                               // « wah wah wah waaah » de trombone, filtré
      const ac = actx(); if (!ac) return; const t = ac.currentTime, lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1300; lp.connect(MASTER);
      [[392, 0, 0.3], [370, 0.34, 0.3], [349, 0.68, 0.3], [330, 1.02, 0.9]].forEach(([fq, d, dur]) => {
        const o = ac.createOscillator(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(fq, t + d);
        if (dur > 0.5) { v.frequency.value = 6; vg.gain.value = 7; v.connect(vg); vg.connect(o.frequency); v.start(t + d + 0.2); v.stop(t + d + dur); o.frequency.exponentialRampToValueAtTime(fq * 0.94, t + d + dur); }
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d + dur);
        o.connect(g); g.connect(lp); o.start(t + d); o.stop(t + d + dur + 0.05);
      });
    },
  };

  // ------------------------------------------------------------------ musique LUXURY (élément <audio> local, comme les thèmes d'E.N.O.S. et d'ETO)
  let music = null, musFade = 0;
  const musicWanted = () => E.settings.get("gamble.music", true);
  function musicOn() {
    if (!musicWanted()) return musicOff();
    try {
      if (!music) { music = new Audio((E.assetBase || "") + MUSIC); music.loop = true; music.preload = "auto"; music.volume = 0; E._gambleMusic = music; }
      clearInterval(musFade); if (music.paused) { const pr = music.play(); if (pr && pr.catch) pr.catch(() => {}); }
      musFade = setInterval(() => { const v = Math.min(0.55, music.volume + 0.03); music.volume = v; if (v >= 0.55) clearInterval(musFade); }, 70);
    } catch (e) { /* audio indisponible */ }
  }
  function musicOff(reset) {
    if (!music) return; clearInterval(musFade);
    const a = music; musFade = setInterval(() => { const v = Math.max(0, a.volume - 0.06); a.volume = v; if (v <= 0) { clearInterval(musFade); a.pause(); if (reset) a.currentTime = 0; } }, 50);
  }

  let STAGE = () => {};
  E.suite.register({
    id: "gamble", group: "chess", title: "Gambling", sub: "Mise tes pièces · roue du casino",
    icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21M5.6 5.6l2.5 2.5M15.9 15.9l2.5 2.5M5.6 18.4l2.5-2.5M15.9 8.1l2.5-2.5"/>',
    onShow() { STAGE(); },
    build(el) {
      const B = E.board, L = E.chessLocal, $ = (s) => el.querySelector(s);
      let g = null, wheelCur = null;
      let elo = E.settings.get("gamble.elo", 1000), color = E.settings.get("gamble.color", "w");
      const stats = () => E.settings.get("gamble.stats", { games: 0, wins: 0, losses: 0, draws: 0, bets: 0, net: 0, jackpots: 0, zero: 0 });
      const toast = (m, k) => (E.ui && E.ui.toast ? E.ui.toast(m, k || "warn", 2400) : console.log(m));
      const vib = (p) => E.vibrate && E.vibrate(p);
      const O = R.odds(WHEEL), pct = (n, tot) => Math.round(n / tot * 1000) / 10;
      const oddsRow = (t) => `<div class="gb-orow${t === "q" ? " jp" : ""}"><span class="gb-oic">${t ? `<img src="${pimg(t)}" alt="">` : "∅"}</span><b>${NAME[t]}</b><i class="gb-obar"><u style="width:${O[t] / 6 * 100}%"></u></i><small>${String(pct(O[t], WHEEL.length)).replace(".", ",")} %</small></div>`;
      const bulbs = (n) => Array.from({ length: n }, (_, i) => `<i style="--i:${i}"></i>`).join("");

      el.classList.add("gb-root");
      el.innerHTML = `
        <div id="gb-home">
          <div class="gb-hero"><div class="gb-lights">${bulbs(22)}</div>
            <h3><small>CHESS CASINO</small><span>GAMBLING</span></h3>
            <p>À ton tour, au lieu de jouer un coup, <b>mise une de tes pièces</b> : la roue décide ce qu'elle devient. <b>Rien</b> fait partie des lots… et la <b>Dame</b> est le jackpot.</p>
            <div class="gb-odds">${["", "p", "n", "b", "r", "q"].map(oddsRow).join("")}</div>
          </div>
          <div class="gb-card">
            <label class="gb-lab">Le Croupier joue à</label><div class="gb-elos" id="gb-elos">${ELOS.map((e) => `<button data-e="${e}">${e}</button>`).join("")}</div>
            <label class="gb-lab">Tu joues</label><div class="gb-pills" id="gb-col"><button data-c="w">BLANCS</button><button data-c="b">NOIRS</button><button data-c="r">AU HASARD</button></div>
            <label class="gb-tog"><input type="checkbox" id="gb-mus"><span>Musique <b>LUXURY</b> pendant la partie</span></label>
            <button class="gb-go" id="gb-go"><i class="gb-chipi"></i>JOUER</button>
          </div>
          <div class="gb-card gb-rules"><h4>Règles de la maison</h4><ul>
            <li>Bouton <b>Miser</b>, puis touche une de tes pièces : la roue la remplace sur sa case. <b>Rien</b> = la pièce disparaît. Miser <b>consomme ton tour</b>.</li>
            <li>Le <b>roi</b> ne se mise jamais et ne se gagne pas. Pas de mise quand tu es <b>en échec</b>, ni d'une pièce <b>clouée</b> devant ton roi.</li>
            <li>Sur ta 1re ou ta 8e rangée, une pièce ne peut pas devenir un <b>pion</b> : la roue tourne sans les cases Pion.</li>
            <li>Une tour misée depuis son coin fait perdre le <b>roque</b> de ce côté. Le Croupier mise aussi… parfois.</li></ul></div>
          <div class="gb-card"><h4>Ton bilan au casino</h4><div id="gb-stats" class="gb-stats"></div></div>
        </div>
        <div id="gb-game" hidden>
          <div class="gb-bar"><button class="gb-back" id="gb-back">◂ CASINO</button><b class="gb-title">GAMBLING</b><button class="gb-mute" id="gb-mute" aria-label="Couper la musique"></button></div>
          <div class="gb-pl" id="gb-top"></div>
          <div class="gb-felt"><div id="gb-board"></div></div>
          <div class="gb-pl" id="gb-bot"></div>
          <div class="gb-info"><div class="gb-moves" id="gb-moves"></div><span class="gb-status" id="gb-status"></span></div>
          <div class="gb-acts"><button class="gb-chip" id="gb-bet"><i class="gb-chipi"></i><span>MISER</span></button><button class="gb-btn" id="gb-flip" aria-label="Retourner le plateau">⇅</button><button class="gb-btn" id="gb-res">ABANDONNER</button></div>
        </div>`;

      // ---- accueil
      function paintHome() {
        el.querySelectorAll("#gb-elos button").forEach((b) => b.classList.toggle("on", +b.dataset.e === elo));
        el.querySelectorAll("#gb-col button").forEach((b) => b.classList.toggle("on", b.dataset.c === color));
        $("#gb-mus").checked = musicWanted();
        const s = stats();
        $("#gb-stats").innerHTML = s.games ? `<div><b>${s.games}</b><small>parties</small></div><div><b>${s.wins}–${s.draws}–${s.losses}</b><small>V–N–D</small></div><div><b>${s.bets}</b><small>mises</small></div><div class="${s.net > 0 ? "up" : s.net < 0 ? "down" : ""}"><b>${sgn(s.net)}</b><small>points au casino</small></div><div><b>${s.jackpots}</b><small>jackpots</small></div>`
          : `<p class="muted">Aucune partie encore. La table t'attend.</p>`;
      }
      $("#gb-elos").onclick = (e) => { const b = e.target.closest("button[data-e]"); if (!b) return; elo = +b.dataset.e; E.settings.set("gamble.elo", elo); vib(6); paintHome(); };
      $("#gb-col").onclick = (e) => { const b = e.target.closest("button[data-c]"); if (!b) return; color = b.dataset.c; E.settings.set("gamble.color", color); vib(6); paintHome(); };
      $("#gb-mus").onchange = () => { E.settings.set("gamble.music", $("#gb-mus").checked); };
      $("#gb-go").onclick = () => { actx(); SFX.chip(); launch({ color, elo }); };
      paintHome();

      // ---- scène : en partie, le téléphone passe en plein écran (css/gamble.css) et la musique joue ; elle s'arrête dès qu'on quitte la table ou le module
      const stage = () => {
        const on = !!g && !$("#gb-game").hidden && !el.closest("[hidden]") && (!E.ui || !E.ui.tab || E.ui.tab() === "tools") && !document.hidden;
        const H = document.documentElement, was = H.classList.contains("gbgame");
        H.classList.toggle("gbgame", on && !!el.closest(".subview"));                       // plein écran : téléphone seulement (sur PC, la page a sa propre mise en page)
        if (on && !was) { const sc = el.closest(".scroll"); if (sc) sc.scrollTop = 0; }
        if (on) musicOn(); else musicOff();
        paintMute();
      };
      STAGE = stage;
      try { const mo = new MutationObserver(stage); mo.observe($("#gb-game"), { attributes: true, attributeFilter: ["hidden"] }); const host = el.closest(".subview") || el.parentElement; if (host) mo.observe(host, { attributes: true, attributeFilter: ["hidden"] }); if (E.on) E.on("tab", stage); } catch (e) { /* page sans observateur */ }
      document.addEventListener("visibilitychange", stage);
      const paintMute = () => { const b = $("#gb-mute"); if (!b) return; const on = musicWanted(); b.classList.toggle("off", !on); b.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>'; b.setAttribute("aria-label", on ? "Couper la musique" : "Remettre la musique"); };
      $("#gb-mute").onclick = () => { E.settings.set("gamble.music", !musicWanted()); vib(6); stage(); };

      // ------------------------------------------------------------------ partie
      function launch(o) {
        if (g) { g.token++; if (L && L.abort) L.abort(); }
        if (wheelCur) wheelCur.kill();
        const me = o.color === "r" ? (Math.random() < 0.5 ? "w" : "b") : o.color === "b" ? "b" : "w";
        const ch = new Chess(); if (!o.fen || !ch.load(o.fen)) ch.reset();
        g = { token: (g ? g.token : 0) + 1, ch, fen: ch.fen(), me, bot: me === "w" ? "b" : "w", elo: o.elo || 1000, botName: "Le Croupier", flip: me === "b", hist: [], sel: "", betMode: false, busy: false, over: "",
          last: null, lastBet: "", seen: L ? L.startSeen(ch.fen()) : {}, cas: { w: 0, b: 0 }, gain: { w: 0, b: 0 }, loss: { w: 0, b: 0 }, bets: { w: 0, b: 0 }, jack: { w: 0, b: 0 }, botLastBet: -99, botCp: null, o };
        $("#gb-home").hidden = true; $("#gb-game").hidden = false;
        if (E.raphFish) E.raphFish(false);                                               // une autre musique d'échecs jouait encore : elle s'efface
        if (E.botChat && E.botChat.unmountAll) { try { E.botChat.unmountAll(); } catch (e) { /* facultatif */ } }
        stage(); paint();
        const tok = g.token;
        setTimeout(() => after(tok), 250);
      }
      function leave() {
        if (g) { g.token++; if (L && L.abort) L.abort(); }
        if (wheelCur) wheelCur.kill();
        g = null; $("#gb-game").hidden = true; $("#gb-home").hidden = false; musicOff(true); stage(); paintHome();
      }
      $("#gb-back").onclick = leave;
      $("#gb-flip").onclick = () => { if (!g) return; g.flip = !g.flip; paint(); };
      $("#gb-res").onclick = async () => {
        if (!g || g.over) return;
        const ok = E.ui && E.ui.confirm ? await E.ui.confirm("Abandonner ?", "Le Croupier ramasse la mise : la partie est perdue.", "ABANDONNER", true) : true;
        if (ok && g && !g.over) { g.token++; if (L && L.abort) L.abort(); finish({ txt: "Abandon — le Croupier gagne", win: g.bot }); }
      };
      $("#gb-bet").onclick = () => {
        if (!g || g.over || g.busy || wheelCur || g.ch.turn() !== g.me) return;
        if (g.betMode) { g.betMode = false; status(myTurnText()); paint(); return; }
        if (g.ch.in_check()) { toast("Ton roi est en échec : pare d'abord, la mise attendra."); return; }
        if (!betSquares(g.me).length) { toast("Aucune pièce misable : roi seul ou pièces clouées."); return; }
        g.betMode = true; g.sel = ""; actx(); SFX.chip(); vib(10); status("Touche la pièce à miser"); paint();
      };

      const status = (t) => { $("#gb-status").textContent = t; };
      const myTurnText = () => "À toi : joue… ou mise";
      const squaresOf = (c) => { const out = []; g.ch.board().forEach((row, r) => row.forEach((q, f) => { if (q && q.color === c) out.push("abcdefgh"[f] + (8 - r)); })); return out; };
      const betSquares = (c) => (g.ch.turn() !== c ? [] : squaresOf(c).filter((sq) => !R.check(g.fen, sq)));
      const material = (c) => { let s = 0; g.ch.board().forEach((row) => row.forEach((q) => { if (q && q.color === c) s += VAL[q.type]; })); return s; };

      function paint(anim) {
        if (!g) return;
        const pos = B.parse(g.fen), turn = pos.turn, ch = g.ch, bd = $("#gb-board");
        const targets = g.sel && !g.betMode ? ch.moves({ square: g.sel, verbose: true }).map((m) => m.to) : [];
        B.render(bd, pos.m, { flip: g.flip, last: g.last, sel: g.betMode ? "" : g.sel, targets, check: ch.in_check() ? B.kingSquare(pos.m, turn) : "", onTap, anim, drag: !g.betMode,
          end: ch.in_checkmate() ? { sq: B.kingSquare(pos.m, turn), id: g.hist.length } : null });
        bd.classList.toggle("gb-betting", !!g.betMode);
        if (g.betMode) squaresOf(g.me).forEach((sq) => { const q = bd.querySelector(`.sq[data-sq="${sq}"]`); if (q) q.classList.add(R.check(g.fen, sq) ? "gb-no" : "gb-ok"); });
        if (g.lastBet) { const q = bd.querySelector(`.sq[data-sq="${g.lastBet}"]`); if (q) q.classList.add("gb-lastbet"); }
        const strip = (c) => {
          const mine = c === g.me, on = !g.over && turn === c, cl = g.cas[c] > 0 ? "up" : g.cas[c] < 0 ? "down" : "";
          return `<span class="gb-dot ${c}"></span><b>${mine ? "Toi" : esc(g.botName)}</b><small>${mine ? (c === "w" ? "Blancs" : "Noirs") : g.elo + " Elo"}</small>${on ? '<span class="gb-turn">au trait</span>' : ""}`
            + `<span class="gb-cas ${cl}" title="Gains et pertes au casino (valeur des pièces)"><i class="gb-chipi"></i><em class="g">▲${g.gain[c]}</em><em class="l">▼${g.loss[c]}</em><b>${sgn(g.cas[c])}</b></span>`;
        };
        const top = g.flip ? "w" : "b", bot = g.flip ? "b" : "w";
        $("#gb-top").innerHTML = strip(top); $("#gb-bot").innerHTML = strip(bot);
        $("#gb-top").classList.toggle("on", !g.over && turn === top); $("#gb-bot").classList.toggle("on", !g.over && turn === bot);
        $("#gb-moves").innerHTML = g.hist.map((h) => `<span class="${h.t === "bet" ? "bet " + (h.to === "q" ? "jp" : !h.to ? "zero" : h.delta > 0 ? "up" : h.delta < 0 ? "down" : "") : ""}">${h.c === "w" ? h.n + "." : h.i === 0 ? h.n + "…" : ""}${esc(h.t === "bet" ? h.label : frSan(h.san))}</span>`).join("");
        $("#gb-moves").scrollLeft = 1e5;
        const my = !g.over && !g.busy && !wheelCur && turn === g.me, btn = $("#gb-bet");
        btn.disabled = !my; btn.classList.toggle("on", !!g.betMode); btn.classList.toggle("lock", my && ch.in_check());
        btn.querySelector("span").textContent = g.betMode ? "ANNULER" : "MISER";
        $("#gb-res").disabled = !!g.over;
      }

      // ---- entrée du joueur
      function onTap(sq) {
        if (!g || g.over || g.busy || wheelCur || g.ch.turn() !== g.me) return;
        if (g.betMode) {
          const why = R.check(g.fen, sq);
          if (why) { toast(why); vib([10, 30, 10]); const q = $("#gb-board").querySelector(`.sq[data-sq="${sq}"]`); if (q) { q.classList.remove("gb-deny"); void q.offsetWidth; q.classList.add("gb-deny"); } return; }
          g.betMode = false; return bet(sq, g.token);
        }
        if (g.sel && g.ch.moves({ square: g.sel, verbose: true }).some((m) => m.to === sq)) return humanMove(g.sel, sq);
        const p = g.ch.get(sq);
        g.sel = p && p.color === g.me ? sq : ""; if (g.sel) vib(6);
        paint();
      }
      async function humanMove(from, to) {
        const mv = g.ch.moves({ square: from, verbose: true }).find((m) => m.to === to); if (!mv) return;
        let promo = "";
        if (mv.promotion) promo = await new Promise((res) => (E.ui && E.ui.sheet ? E.ui.sheet({ title: "Promotion", options: [["q", "Dame"], ["r", "Tour"], ["b", "Fou"], ["n", "Cavalier"]].map(([c, n]) => ({ label: n, fn: () => res(c) })), onClose: () => res("q") }) : res("q")));
        g.sel = "";
        commit(from + to + promo, g.token);
      }

      // ---- un coup (joueur ou Croupier)
      function commit(uci, tok) {
        if (!g || tok !== g.token || g.over) return;
        const turn = g.ch.turn(), n = +g.fen.split(" ")[5] || 1, i = g.hist.length;
        const m = g.ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
        if (!m) { g.busy = false; status("Coup illégal"); paint(); return; }
        g.fen = g.ch.fen(); g.last = [m.from, m.to]; g.lastBet = ""; g.sel = ""; g.betMode = false; if (L) g.seen = L.addSeen(g.seen, g.fen);
        g.hist.push({ t: "mv", c: turn, n, i, san: m.san, uci });
        if (E.chessSound) E.chessSound.forSan(m.san);
        g.busy = false; paint(uci);
        after(tok);
      }
      function after(tok) {
        if (!g || tok !== g.token) return;
        const end = overState(); if (end) return finish(end);
        if (g.ch.turn() === g.me) { status(myTurnText()); paint(); return; }
        botTurn(tok);
      }
      function overState() {
        const c = g.ch, other = (x) => (x === "w" ? "b" : "w");
        if (c.in_checkmate()) { const win = other(c.turn()); return { txt: "Échec et mat — " + (win === g.me ? "tu gagnes" : "le Croupier gagne"), win }; }
        if (c.in_stalemate()) return { txt: "Pat — partie nulle", win: "" };
        if (c.insufficient_material()) return { txt: "Matériel insuffisant — nulle", win: "" };
        if (L && (g.seen[L.keyOf(g.fen)] || 0) >= 3) return { txt: "Triple répétition — nulle", win: "" };
        if (c.in_draw()) return { txt: "Règle des 50 coups — nulle", win: "" };
        return null;
      }

      // ---- la mise
      async function bet(sq, tok) {
        if (!g || tok !== g.token || g.over) return;
        const why = R.check(g.fen, sq); if (why) { toast(why); return; }
        const turn = g.ch.turn(), p = g.ch.get(sq), segs = R.segments(sq), k = R.draw(segs), res = segs[k], n = +g.fen.split(" ")[5] || 1, i = g.hist.length;
        g.busy = true; g.sel = ""; g.betMode = false;
        status(turn === g.me ? "Rien ne va plus…" : "Le Croupier mise : rien ne va plus…"); paint();
        await spin({ segs, k, type: p.type, sq, color: turn, mine: turn === g.me });
        if (!g || tok !== g.token) return;
        const fen = R.apply(g.fen, sq, res);
        if (!g.ch.load(fen)) { g.busy = false; toast("Mise impossible ici."); return after(tok); }       // garde-fou : ne doit jamais arriver (R.check)
        const delta = VAL[res] - VAL[p.type];
        g.fen = g.ch.fen(); g.last = null; g.lastBet = sq; if (L) g.seen = L.addSeen(g.seen, g.fen);
        g.cas[turn] += delta; if (delta > 0) g.gain[turn] += delta; else g.loss[turn] -= delta; g.bets[turn]++; if (res === "q") g.jack[turn]++;
        g.hist.push({ t: "bet", c: turn, n, i, sq, from: p.type, to: res, delta, label: R.label(p.type, sq, res) });
        g.busy = false; paint();
        B.burst($("#gb-board"), sq, res === "q" ? "brilliant" : !res ? "blunder" : "great");
        const bd = $("#gb-board"), q = bd.querySelector(`.sq[data-sq="${sq}"]`); if (q) q.classList.add("gb-flash", res === "q" ? "jp" : !res ? "zero" : "x");
        if (g.ch.in_check() && E.chessSound) E.chessSound.play("check");
        const quip = res === "q" ? (turn === g.me ? "La maison paie. Profite." : "Jackpot pour la maison.") : !res ? (turn === g.me ? "La maison garde ta mise." : "Même la maison perd, parfois.") : "";
        after(tok);
        if (quip && g && tok === g.token && !g.over) status("Le Croupier : « " + quip + " »");
      }

      // ---- LA ROUE : SVG (20 ou 15 cases), rotation qui ralentit (requestAnimationFrame), un « tic » à chaque case qui passe sous le pointeur
      function wheelSvg(segs) {
        const n = segs.length, A = 360 / n, Rr = 96, rad = (d) => (d - 90) * Math.PI / 180, pt = (d, r) => [(Math.cos(rad(d)) * r).toFixed(2), (Math.sin(rad(d)) * r).toFixed(2)];
        let red = 0;
        const paths = segs.map((t, i) => {
          const [x0, y0] = pt(i * A, Rr), [x1, y1] = pt((i + 1) * A, Rr), fill = t === "q" ? "url(#gbw-gold)" : (red++ % 2 === 0 ? "url(#gbw-red)" : "url(#gbw-blk)");
          const mid = i * A + A / 2, lab = t ? `<image href="${pimg(t)}" x="-11.5" y="-11.5" width="23" height="23"/>` : `<g class="gbw-rien"><circle r="8.5"/><path d="M-6 6L6 -6"/></g>`;
          return `<path d="M0 0L${x0} ${y0}A${Rr} ${Rr} 0 0 1 ${x1} ${y1}Z" fill="${fill}" class="gbw-seg${t === "q" ? " q" : ""}" data-r="${t}"/><g transform="rotate(${mid.toFixed(2)}) translate(0 -68)">${lab}</g>`;
        }).join("");
        return `<svg class="gb-wsvg" viewBox="-100 -100 200 200" aria-hidden="true"><defs>
          <radialGradient id="gbw-red" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5c0610"/><stop offset=".7" stop-color="#b3121f"/><stop offset="1" stop-color="#d42a35"/></radialGradient>
          <radialGradient id="gbw-blk" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#050406"/><stop offset=".7" stop-color="#17121a"/><stop offset="1" stop-color="#2c2430"/></radialGradient>
          <linearGradient id="gbw-gold" x1="0" y1="-100" x2="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff1b0"/><stop offset=".45" stop-color="#e3b341"/><stop offset="1" stop-color="#8a5f0c"/></linearGradient></defs>
          <circle r="99" fill="#1a1014"/>${paths}${segs.map((_, i) => { const [x, y] = pt(i * A, Rr); return `<line x1="0" y1="0" x2="${x}" y2="${y}" class="gbw-sep"/>`; }).join("")}
          <circle r="${Rr}" class="gbw-edge"/><circle r="40" class="gbw-inner"/></svg>`;
      }
      function spin(o) {
        return new Promise((resolve) => {
          const n = o.segs.length, A = 360 / n, res = o.segs[o.k], fast = !E.settings.get("anim", true) || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
          const od = R.odds(o.segs), oddsTxt = ["", "p", "n", "b", "r", "q"].filter((t) => od[t]).map((t) => `${NAME[t]} ${String(pct(od[t], n)).replace(".", ",")} %`).join(" · ");
          const ov = document.createElement("div"); ov.className = "gb-wheel-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Roue du casino");
          ov.innerHTML = `<div class="gb-wbox">
              <div class="gb-whead"><small>${o.mine ? "TA MISE" : "LE CROUPIER MISE"}</small><b><img src="${pimg(o.type, o.color)}" alt="">${NAME[o.type]} ${o.sq}</b></div>
              <div class="gb-wwrap"><div class="gb-rays"></div><div class="gb-wrim">${bulbs(24)}</div>${wheelSvg(o.segs)}<div class="gb-hubcap"><i class="gb-chipi"></i></div><i class="gb-ptr"></i></div>
              <div class="gb-wres"><b>Rien ne va plus…</b><span>&nbsp;</span></div>
              <p class="gb-wodds">${oddsTxt}${od.p ? "" : '<br><em>Pas de pion sur la 1re / 8e rangée : cases « Pion » retirées</em>'}</p>
              <div class="gb-coins"></div></div>`;
          document.body.appendChild(ov);
          const svg = ov.querySelector(".gb-wsvg"), ptr = ov.querySelector(".gb-ptr"), out = ov.querySelector(".gb-wres");
          const target = 360 * (fast ? 2 : 6) - (o.k * A + A / 2) + (Math.random() - 0.5) * A * 0.7, D = fast ? 700 : 5200 + Math.random() * 600;
          let t0 = 0, raf = 0, lastSeg = 0, done = false, holdT = 0;
          const finish = () => { if (done) return; done = true; cancelAnimationFrame(raf); clearTimeout(holdT); ov.classList.add("out"); setTimeout(() => ov.remove(), 260); wheelCur = null; resolve(); };
          wheelCur = { kill: finish, el: ov };
          actx(); vib([15, 30, 15]);
          const frame = (now) => {
            if (done) return; if (!t0) t0 = now;
            const t = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - t, 4), rot = target * e;
            svg.style.transform = `rotate(${rot.toFixed(2)}deg)`;
            const s = Math.floor(rot / A);
            if (s !== lastSeg) { lastSeg = s; SFX.tick(); if (ptr.animate) ptr.animate([{ transform: "translateX(-50%) rotate(-24deg)" }, { transform: "translateX(-50%) rotate(0deg)" }], { duration: 120, easing: "ease-out" }); }
            if (t < 1) { raf = requestAnimationFrame(frame); return; }
            land();
          };
          const land = () => {
            const delta = VAL[res] - VAL[o.type], kind = res === "q" ? "jackpot" : !res ? "lose" : delta > 0 ? "win" : delta < 0 ? "meh" : "even";
            ov.classList.add("landed", kind); ov.dataset.res = res;
            const segEl = ov.querySelectorAll(".gbw-seg")[o.k]; if (segEl) segEl.classList.add("hit");
            out.innerHTML = kind === "jackpot" ? `<b>JACKPOT !</b><span>${NAME[o.type]} → <strong>Dame</strong> · ${sgn(delta)}</span>`
              : kind === "lose" ? `<b>RIEN</b><span>${o.mine ? "La maison garde ton " + NAME[o.type].toLowerCase() : "Le Croupier perd son " + NAME[o.type].toLowerCase()} · ${sgn(delta)}</span>`
              : `<b>${NAME[res].toUpperCase()}</b><span>${NAME[o.type]} → ${NAME[res]} · ${delta ? sgn(delta) + " point" + (Math.abs(delta) > 1 ? "s" : "") : "on rejoue la même"}</span>`;
            if (kind === "jackpot") { SFX.jackpot(); vib([40, 40, 40, 40, 120]); const c = ov.querySelector(".gb-coins"); c.innerHTML = Array.from({ length: 28 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;animation-delay:${(Math.random() * 0.9).toFixed(2)}s;animation-duration:${(1.3 + Math.random() * 0.9).toFixed(2)}s;--s:${(0.6 + Math.random() * 0.7).toFixed(2)}"></i>`).join(""); }
            else if (kind === "lose") { SFX.lose(); vib([80, 50, 160]); }
            else if (kind === "win") { SFX.win(); vib(25); } else { SFX.meh(); vib(15); }
            holdT = setTimeout(finish, fast ? 650 : kind === "jackpot" ? 2900 : kind === "lose" ? 2300 : 1700);
          };
          ov.onclick = () => { if (ov.classList.contains("landed")) finish(); };
          SFX.chip();
          raf = requestAnimationFrame(frame);
        });
      }

      // ---- le Croupier
      async function botTurn(tok) {
        if (!g || tok !== g.token || g.over) return;
        g.busy = true; status(g.botName + " réfléchit…"); paint();
        await sleep(300);
        if (!g || tok !== g.token) return;
        const bs = botBetSquare();
        if (bs) { g.botLastBet = g.hist.filter((h) => h.c === g.bot).length; status(g.botName + " pose un jeton…"); await sleep(450); if (!g || tok !== g.token) return; return bet(bs, tok); }
        let uci = "";
        try { uci = await botMove(g.fen); } catch (e) { uci = ""; }
        if (!g || tok !== g.token) return;
        const legal = g.ch.moves({ verbose: true }), ok = legal.some((m) => m.from + m.to + (m.promotion || "") === uci || (m.from + m.to === uci.slice(0, 4) && !m.promotion));
        if (!ok) { const m = legal[Math.floor(Math.random() * legal.length)]; if (!m) return after(tok); uci = m.from + m.to + (m.promotion || ""); }
        commit(uci, tok);
      }
      async function botMove(fen) {
        const ch = new Chess(fen), er = g.elo, legal = ch.moves({ verbose: true }), rnd = () => { const m = legal[Math.floor(Math.random() * legal.length)]; return m ? m.from + m.to + (m.promotion || "") : ""; };
        if (er < 1300 && Math.random() < Math.max(0, (1300 - er) / 1050 * 0.6)) return rnd();           // bas niveau : un coup au hasard de temps en temps (comme les bots des Défis)
        if (!L) return rnd();
        const r = await L.choose(fen, powerOfElo(er), g.seen, {});
        if (r && r.cp != null) g.botCp = g.bot === "w" ? r.cp : -r.cp;                                   // évaluation du point de vue du Croupier : il mise plus volontiers quand il est mal
        return r && r.uci ? r.uci : rnd();
      }
      /** Le Croupier mise RAREMENT : jamais avant son 4e coup ni deux fois en 5 coups ; 6 % de chances par tour, 25 % s'il est en difficulté
       *  (3 points de matériel de retard ou −2,5 à l'évaluation). Il mise surtout un pion ; en difficulté, parfois un cavalier ou un fou. */
      function botBetSquare() {
        const c = g.bot, cands = betSquares(c); if (!cands.length) return "";
        const type = (sq) => g.ch.get(sq).type, pawns = cands.filter((sq) => type(sq) === "p"), minors = cands.filter((sq) => /[nb]/.test(type(sq))), any = (l) => l[Math.floor(Math.random() * l.length)];
        if (g.forceBotBet) { g.forceBotBet = false; return pawns.length ? any(pawns) : any(cands); }            // tests
        if (g.o && g.o.botBets === false) return "";
        const own = g.hist.filter((h) => h.c === c).length; if (own < 3 || own - g.botLastBet < 5) return "";
        const trouble = material(c) - material(g.me) <= -3 || (g.botCp != null && g.botCp <= -250);
        if (Math.random() >= (trouble ? 0.25 : 0.06)) return "";
        if (pawns.length && (!trouble || Math.random() < 0.6)) return any(pawns);
        if (trouble && minors.length) return any(minors);
        return pawns.length ? any(pawns) : "";
      }

      // ---- fin de partie
      function finish(end) {
        if (!g || g.over) return;
        g.over = end.txt; g.busy = false; g.betMode = false; status(end.txt); paint();
        const me = g.me, s = stats();
        s.games++; if (end.win === me) s.wins++; else if (end.win) s.losses++; else s.draws++;
        s.bets += g.bets[me]; s.net += g.cas[me]; s.jackpots += g.jack[me]; s.zero = (s.zero || 0) + g.hist.filter((h) => h.t === "bet" && h.c === me && !h.to).length;
        E.settings.set("gamble.stats", s); if (E.eco) E.eco.chess({ res: end.win === me ? "win" : end.win ? "lose" : "draw", moves: Math.ceil(g.hist.length / 2), mate: /mat/i.test(end.txt) });
        if (end.win === me) { if (E.chessSound) E.chessSound.play("mate"); SFX.win(); }
        const tok = g.token, row = (c, who) => `<tr><th>${who}</th><td>${g.bets[c]}</td><td class="up">▲${g.gain[c]}</td><td class="down">▼${g.loss[c]}</td><td class="${g.cas[c] > 0 ? "up" : g.cas[c] < 0 ? "down" : ""}"><b>${sgn(g.cas[c])}</b></td><td>${g.jack[c]}</td></tr>`;
        setTimeout(() => {
          if (!g || g.token !== tok || !E.ui || !E.ui.sheet) return;
          E.ui.sheet({ title: end.win === me ? "Tu fais sauter la banque" : end.win ? "La maison gagne" : "Partie nulle", html: `<div class="gb-end"><p class="gb-endres">${esc(end.txt)}</p>
            <table class="gb-endt"><tr><th></th><th>Mises</th><th>Gains</th><th>Pertes</th><th>Net</th><th>Jackpots</th></tr>${row(me, "Toi")}${row(g.bot, "Croupier")}</table>
            <p class="muted">Valeur des pièces : pion 1, cavalier 3, fou 3, tour 5, dame 9.</p></div>`,
            options: [{ label: "🎰 REJOUER", cls: "pri", fn: () => { actx(); launch({ color: g ? g.o.color : color, elo: g ? g.elo : elo }); } }, { label: "RETOUR AU CASINO", fn: leave }, { label: "VOIR LE PLATEAU" }] });
        }, 900);
      }

      el._api = { get g() { return g; }, launch, leave, bet: (sq) => (g ? bet(sq, g.token) : null), rules: R, wheel: () => wheelCur, paint };
    },
  });
})();
