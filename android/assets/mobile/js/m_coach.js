"use strict";
// ETO COACH — l'objectif de l'application : « +100 Elo en 30 jours ».
//   ETO relit les VRAIES parties du joueur (jouées ici, ou importées de Chess.com / Lichess / PGN collés), en tire un DIAGNOSTIC (ses trois « fuites d'Elo »,
//   ce qu'elles coûtent, ce qu'il gagnerait à les corriger), puis un PLAN de 30 jours : chaque jour une séance d'exercices tirés de SES PROPRES erreurs
//   (retrouver le coup qu'il fallait jouer dans sa partie), révisés en répétition espacée jusqu'à ce que l'erreur soit « éliminée ».
//   Mauvaise réponse : « POURQUOI ? » — les mains hologrammes d'ETO jouent la réfutation sur le plateau (eto_mind.js).
// Tout est calculé sur le téléphone (coach_engine.js + moteur embarqué). Gratuit : diagnostic sur 10 parties, 1 séance de 5 exercices par jour.
// ETO Pro (droit « coach_plan ») : 40 parties, séances de 8, séances bonus et séances ciblées sur une fuite.
(() => {
  const E = window.ENOS, esc = E.esc, L = E.coachLib;
  const S = { get: (k, d) => E.settings.get("coach." + k, d), set: (k, v) => E.settings.set("coach." + k, v) };
  const FR = { K: "R", Q: "D", R: "T", B: "F", N: "C" }, fr = (san) => String(san || "").replace(/^[KQRBN]/, (x) => FR[x]).replace(/=([QRBN])/, (x, y) => "=" + FR[y]);
  const PIECE = { p: "un pion", n: "un cavalier", b: "un fou", r: "une tour", q: "la dame" };
  const pro = () => !E.plans || E.plans.can("coach_plan"), limit = () => (pro() ? { games: 40, ex: 8 } : { games: 10, ex: 5 });
  const pawns = (cp) => (cp >= 950 ? "la partie" : String(Math.round(cp / 10) / 10).replace(".", ",") + " pion" + (cp >= 150 ? "s" : ""));
  const C = (E.coach = {});

  // ------------------------------------------------------------------ parties et diagnostic
  const appGames = () => (E.settings.get("defi.hist", []) || []).filter((x) => x && x.me && x.mv && x.mv.length >= 16 && !x.clip && !x.teams);
  const imported = () => S.get("games", []);
  C.games = () => appGames().concat(imported()).sort((a, b) => a.t - b.t).slice(-limit().games);
  const cache = new Map();
  const scanOf = (r) => { const k = (r.id || "") + ":" + r.t + ":" + r.mv.length + ":" + r.me; if (!cache.has(k)) cache.set(k, L.scan(r)); return cache.get(k); };
  C.scans = () => C.games().map(scanOf).filter((s) => s.ok);
  C.profile = () => L.profile(C.scans());
  /** relit tout, ajoute les nouvelles fautes au paquet d'exercices -> {P (diagnostic), added} */
  C.sync = () => {
    const P = C.profile(), day = L.today(), before = S.get("deck", []), deck = L.merge(before, P.fautes, day, 300), ids = new Set(before.map((c) => c.id));
    const added = deck.filter((c) => !ids.has(c.id)).length; if (added || deck.length !== before.length) S.set("deck", deck);
    return { P, added };
  };
  C.plan = () => L.plan(S.get("start", null), S.get("log", []), L.today());

  // ------------------------------------------------------------------ import (Chess.com, Lichess, PGN collés)
  const headerOf = (pgn, k) => (new RegExp("\\[" + k + ' "([^"]*)"').exec(pgn) || [])[1] || "";
  const timeOf = (pgn) => { const d = headerOf(pgn, "UTCDate") || headerOf(pgn, "Date"), h = headerOf(pgn, "UTCTime") || headerOf(pgn, "EndTime") || "12:00:00"; const m = /(\d{4})\.(\d{2})\.(\d{2})/.exec(d), t = /(\d{2}):(\d{2}):(\d{2})/.exec(h); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], t ? +t[1] : 12, t ? +t[2] : 0, t ? +t[3] : 0) : 0; };
  const standard = (pgn) => { const v = headerOf(pgn, "Variant"); return (!v || /^standard$/i.test(v)) && !/\[FEN "/.test(pgn) && /\d\.\s*[a-hKQRBNO]/.test(pgn); };
  // téléphone : pont natif (liste blanche d'hôtes côté Java, la page n'a aucun accès réseau) ; version PC (pas de pont) : appel direct des deux API publiques
  const HOSTS = { chesscom: "https://api.chess.com", lichess: "https://lichess.org" };
  const get = async (provider, path, accept) => {
    if (E.native && E.native.fetch) return E.native.fetch({ provider, path, headers: accept ? { Accept: accept } : {} });
    const r = await fetch(HOSTS[provider] + path, { headers: accept ? { Accept: accept } : {} }); return { status: r.status, text: await r.text() };
  };
  C.fetchChessCom = async (user, want) => {
    const u = String(user || "").trim().toLowerCase(); if (!/^[a-z0-9_-]{2,40}$/.test(u)) throw new Error("Pseudo Chess.com invalide.");
    const now = new Date(), out = [];
    for (let k = 0; k < 4 && out.length < want; k++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1));
      const r = await get("chesscom", `/pub/player/${u}/games/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/pgn`);
      if (r.status === 404 && !out.length && k === 0) { const who = await get("chesscom", `/pub/player/${u}`); if (who.status === 404) throw new Error("Joueur introuvable sur Chess.com : " + u); }
      else if (r.status === 429) throw new Error("Chess.com demande de patienter. Réessaie dans une minute.");
      if (r.status === 200) out.push(...L.splitPgn(r.text));
    }
    return out;
  };
  C.fetchLichess = async (user, want) => {
    const u = String(user || "").trim(); if (!/^[A-Za-z0-9_-]{2,30}$/.test(u)) throw new Error("Pseudo Lichess invalide.");
    const r = await get("lichess", `/api/games/user/${u}?max=${want}&perfType=bullet,blitz,rapid,classical&moves=true&tags=true&clocks=false&evals=false&opening=false`, "application/x-chess-pgn");
    if (r.status === 404) throw new Error("Joueur introuvable sur Lichess : " + u);
    if (r.status === 429) throw new Error("Lichess demande de patienter. Réessaie dans une minute.");
    if (r.status !== 200) throw new Error("Lichess ne répond pas (" + r.status + ").");
    return L.splitPgn(r.text);
  };
  // ------------------------------------------------------------------ analyse RAPIDE d'une partie importée
  // E.brain.reviewGame juge chaque coup des deux camps avec confirmation : précis, mais des centaines de recherches par partie. Ici, deux passes :
  //   1. survol : une recherche courte par position (les 6 premiers demi-coups, de la théorie, sont passés ; on s'arrête quand la partie est jouée depuis 6 coups) ;
  //   2. relecture : seuls les coups DU JOUEUR qui semblent coûter cher sont réévalués plus longtemps (avant et après) ; le meilleur coup vient de cette relecture.
  // Un moteur qui ne répond pas est détecté tout de suite (délai de garde court) : on bascule sur le moteur embarqué de secours, sinon on s'arrête avec un message.
  const QUICK = 50, DEEP = 220, BOOK = 6, START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const capE = (v) => Math.max(-1000, Math.min(1000, v));
  let mute = 0, forced = false;
  async function evalPos(fen, ms) {
    const K = E.brain, ch = new Chess(fen);
    if (ch.game_over()) return { w: ch.in_checkmate() ? (ch.turn() === "w" ? -K.MAT : K.MAT) : 0, best: "", ok: true, dt: 0 };
    const t0 = performance.now(); let r = null; try { r = await E.chessLocal.analyse(fen, { movetime: ms, guard: ms + 2500 }); } catch (e) { r = null; }
    const dt = performance.now() - t0, ln = r && r.lines && r.lines[0];
    if (!ln) { mute++; return { w: 0, best: "", ok: false, dt }; }
    mute = 0; return { w: E.chessLocal.whiteScore(ln, fen), best: r.best || ln.uci, ok: true, dt };
  }
  /** le moteur répond-il vite ? sinon moteur de secours (WASM) ; sinon erreur claire */
  async function engineReady() {
    const probe = async () => { try { await E.chessLocal.start(); await evalPos(START, QUICK); const r = await evalPos(START, QUICK); return r.ok && r.dt < 1500; } catch (e) { return false; } };
    if (await probe()) return;
    if (E.chessLocal.restart && !forced) { forced = true; E.chessLocal.restart({ forceWasm: true }); if (await probe()) return; }
    throw new Error("Le moteur d'analyse ne répond pas. Ferme puis rouvre l'application, et réessaie.");
  }
  const engineRelease = () => { if (forced && E.chessLocal.restart) { forced = false; E.chessLocal.restart({ forceWasm: false }); } };   // le reste de l'application retrouve son moteur habituel
  /** -> { headers, mv:[[uci, san, jugement, perte, éval Blancs, meilleur coup]] } ; onMove(part 0..1, san, faute?) */
  C.analyseGame = async (pgn, me, onMove) => {
    const K = E.brain, g = new Chess(); if (!g.load_pgn(K.normPgn(pgn), { sloppy: true })) throw new Error("PGN illisible");
    const H = g.header(), all = g.history({ verbose: true }).slice(0, 140); if (all.length < 16) throw new Error("partie trop courte");
    const ch = new Chess(), fens = [ch.fen()], sans = [], ucis = [];
    for (const m of all) { const x = ch.move({ from: m.from, to: m.to, promotion: m.promotion }); sans.push(x.san); ucis.push(m.from + m.to + (m.promotion || "")); fens.push(ch.fen()); }
    const n = all.length, ev = new Array(n + 1).fill(null); let decided = 0, stopAt = n;
    for (let i = BOOK; i <= n; i++) {
      if (job && job.stop) throw new Error("stop");
      const r = (ev[i] = await evalPos(fens[i], QUICK));
      if (mute >= 3) { if (E.chessLocal.restart && !forced) { forced = true; E.chessLocal.restart({ forceWasm: true }); mute = 0; i--; continue; } throw new Error("Le moteur d'analyse ne répond plus."); }
      if (onMove) onMove((i / n) * 0.8, sans[i - 1], false);
      decided = Math.abs(r.w) >= 900 ? decided + 1 : 0; if (decided >= 6 && i < n) { stopAt = i; break; }
    }
    const s = me === "w" ? 1 : -1, mv = [];
    for (let i = 0; i < n; i++) {
      const color = i % 2 === 0 ? "w" : "b"; let key = "good", loss = 0, best = "", ew = ev[i + 1] && ev[i + 1].ok ? ev[i + 1].w : null;
      if (color === me && i >= BOOK && i < stopAt && ev[i] && ev[i + 1] && ev[i].ok && ev[i + 1].ok) {
        let b = ev[i], a = ev[i + 1];
        if (capE(b.w * s) - capE(a.w * s) >= 80 && b.best && b.best !== ucis[i]) {
          if (job && job.stop) throw new Error("stop");
          const b2 = await evalPos(fens[i], DEEP), a2 = await evalPos(fens[i + 1], DEEP); if (b2.ok && a2.ok) { b = b2; a = a2; ew = a.w; }
        }
        if (b.best === ucis[i]) key = "best";
        else { const q = K.quality(fens[i], ucis[i], b.w, a.w, color); key = q.key; loss = q.loss; if (b.best) best = K.san(fens[i], b.best); }
        if (onMove && loss >= 150) onMove(0.8 + (i / n) * 0.2, sans[i], true);
      }
      mv.push([ucis[i], sans[i], key, loss, ew, best]);
    }
    return { headers: H, mv };
  };

  let job = null;
  C.job = () => job;
  /** analyse et enregistre des parties PGN. o : {pgns, user, src, onProgress(job), onMove(san, faute)} -> {added, skipped, unknown} */
  C.importPgns = async (o) => {
    if (job) throw new Error("Une analyse est déjà en cours.");
    const have = new Set(imported().map((g) => g.id)), want = limit().games;
    const list = o.pgns.filter(standard).map((pgn) => ({ pgn, t: timeOf(pgn), id: "i" + L.hash((headerOf(pgn, "Link") || headerOf(pgn, "Site")) + headerOf(pgn, "White") + headerOf(pgn, "Black") + timeOf(pgn) + pgn.length) }))
      .sort((a, b) => b.t - a.t).filter((g) => !have.has(g.id)).slice(0, want);
    const res = { added: 0, skipped: o.pgns.length - list.length, unknown: 0, error: "" };
    job = { total: list.length, done: 0, p: 0, stop: false, t0: performance.now(), eta: 0 }; const tick = () => { if (o.onProgress) o.onProgress(job); E.emit("coach-job", job); }; tick();
    const keep = (on) => { try { if (E.native && E.native.keepAlive) E.native.keepAlive(on, "ETO Coach\nETO relit tes parties…\ncoach"); } catch (e) { /* pas de service */ } };
    try {
      if (list.length) { keep(true); await engineReady(); }
      let k = 0;
      for (const g of list) {
        if (job.stop) break;
        const me = L.sideOf(g.pgn, o.user) || (o.side === "w" || o.side === "b" ? o.side : "");
        if (!me) { res.unknown++; job.done++; tick(); continue; }
        try {
          const r = await C.analyseGame(g.pgn, me, (p, san, bad) => { job.p = p; const el = (performance.now() - job.t0) / 1000, part = job.done + p; job.eta = part > 0.3 ? Math.round((el / part) * (job.total - part)) : 0; tick(); if (o.onMove) o.onMove(san, bad); });
          const H = r.headers, rec = { id: g.id, t: g.t || Date.now() - (k++) * 1000, pw: H.White || "Blancs", pb: H.Black || "Noirs", me, result: H.Result || "", src: o.src || "pgn", imported: true, plies: r.mv.length, mv: r.mv };
          S.set("games", imported().concat([rec]).sort((a, b) => a.t - b.t).slice(-40)); res.added++;
        } catch (e) { if (/moteur/i.test(e.message || "")) { res.error = e.message; break; } if (e.message !== "stop") res.skipped++; }
        job.done++; job.p = 0; tick();
      }
    } catch (e) { res.error = e.message || String(e); }
    finally { keep(false); engineRelease(); job = null; E.emit("coach-job", null); }
    return res;
  };

  // ------------------------------------------------------------------ carte à partager (image dessinée : texte et formes seulement, aucun fichier externe)
  C.shareCard = (P, plan) => {
    const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#03131c"); bg.addColorStop(1, "#06080d"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#19d3e622"; g.lineWidth = 2; for (let x = 0; x <= W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y <= H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const glow = g.createRadialGradient(W * 0.8, 120, 0, W * 0.8, 120, 620); glow.addColorStop(0, "#19e6ff55"); glow.addColorStop(1, "#19e6ff00"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const T = (t, x, y, font, col, al) => { g.font = font; g.fillStyle = col; g.textAlign = al || "left"; g.fillText(t, x, y); };
    T("ETO COACH", 70, 120, "800 44px Rajdhani, sans-serif", "#19e6ff"); T("MON DIAGNOSTIC", 70, 205, "800 84px Rajdhani, sans-serif", "#fff");
    T(`${P.games} parties · ${P.moves} coups relus`, 70, 262, "600 36px Rajdhani, sans-serif", "#8fb4c4");
    T(String(P.elo), 70, 450, "800 190px Rajdhani, sans-serif", "#fff"); T("Elo de jeu", 74, 506, "700 40px Rajdhani, sans-serif", "#8fb4c4");
    T(String(P.acc).replace(".", ",") + " %", W - 70, 420, "800 110px Rajdhani, sans-serif", "#19e6ff", "right"); T("précision", W - 70, 476, "700 40px Rajdhani, sans-serif", "#8fb4c4", "right");
    T("MES FUITES D'ELO", 70, 610, "800 40px Rajdhani, sans-serif", "#19e6ff");
    (P.top || []).forEach((l, i) => { const y = 690 + i * 150; T(`${i + 1}. ${l.n}`, 70, y, "800 50px Rajdhani, sans-serif", "#fff"); T(`≈ +${l.gain} Elo`, W - 70, y, "800 46px Rajdhani, sans-serif", "#7bf0a8", "right");
      g.fillStyle = "#ffffff18"; g.fillRect(70, y + 26, W - 140, 22); const gr = g.createLinearGradient(70, 0, W - 70, 0); gr.addColorStop(0, "#19e6ff"); gr.addColorStop(1, "#7ff6ff"); g.fillStyle = gr; g.fillRect(70, y + 26, (W - 140) * Math.min(1, l.share / 100), 22);
      T(`${l.share} % de mes points perdus`, 70, y + 86, "600 32px Rajdhani, sans-serif", "#8fb4c4"); });
    g.fillStyle = "#19e6ff"; g.fillRect(70, H - 190, W - 140, 4);
    T(plan ? `Objectif : ${plan.goal} Elo · jour ${plan.day}/30` : `Objectif : ${P.elo + 100} Elo en 30 jours`, 70, H - 110, "800 54px Rajdhani, sans-serif", "#fff"); T("Mon coach connaît mes erreurs.", 70, H - 56, "600 36px Rajdhani, sans-serif", "#8fb4c4");
    return cv;
  };

  // ------------------------------------------------------------------ ETO : ce qu'il dit, son ambiance
  const meName = () => (E.userName && E.userName()) || (E.ai && E.ai.name && E.ai.name()) || "";
  const SAY = {
    hello_new: ["Bonjour{me}. Montre-moi tes parties : je te dirai ce qui te coûte des points.", "Donne-moi tes parties{me}. Je les lis, je trouve la fuite, on la referme ensemble."],
    hello_ready: ["J'ai {n} parties sous les yeux. Dis-moi quand tu veux savoir.", "{n} parties, c'est assez pour te connaître. On regarde ?"],
    reading: ["Je relis tes coups un par un. Les bons, je les jette. Les autres, je les garde pour toi.", "Laisse-moi lire. Je cherche le moment où la partie t'échappe."],
    diag: ["Voilà où partent tes points{me}. Rien de grave : ça se travaille.", "Je te connais un peu mieux. Regarde : ce sont toujours les mêmes erreurs."],
    diag_none: ["Tu joues proprement : pas d'erreur qui revienne assez pour s'appeler une fuite. Joue encore, je regarde."],
    plan: ["Jour {day}{me}. {n} exercices t'attendent : tes propres positions.", "Te revoilà{me}. On reprend là où tu t'es trompé."],
    plan_one: ["Jour {day}{me}. Un exercice t'attend : une de tes positions."],
    plan_done: ["Séance faite. Laisse reposer : c'est en dormant que ça s'imprime.", "C'est bon pour aujourd'hui{me}. Joue une partie, ça me donnera de la matière."],
    plan_empty: ["Rien à revoir aujourd'hui. Joue une partie : j'en tirerai tes prochains exercices."],
    streak: ["{s} jours d'affilée. C'est la régularité qui fait monter l'Elo, pas les longues soirées."],
    ask: ["Ici tu as joué {san} (−{loss}). Trouve mieux pour les {side}.", "Tu te souviens ? {san}, et tu perds {loss}. Qu'est-ce qu'il fallait ?", "Même position. Prends ton temps, puis dis-moi : quoi à la place de {san} ?"],
    again: ["On la refait. {san} ne marchait pas : cherche autre chose."],
    retry: ["Reprends. Les {side} ont mieux."],
    ok: ["Exactement : {move}.", "{move}. Voilà le coup que je veux voir en partie.", "Oui, {move}. Tu vois, tu le savais."],
    ok_alt: ["{move} marche aussi. Je pensais à {best}, mais je prends."],
    same: ["{move}… c'est le coup de ta partie. Celui qui t'a coûté {loss}."],
    ko: ["{move} ne suffit pas. Regarde ce que l'adversaire répond.", "Pas {move}. Cherche encore, ou demande-moi pourquoi."],
    wait: ["Je vérifie ton coup…"], why: ["Regarde mes mains."], hint: ["Regarde la pièce en {sq}."], sol: ["Il fallait {move}."],
    done_all: ["Sans faute{me}. Ces erreurs-là, tu ne les referas plus."], done_mid: ["Bien. Celles que tu as ratées reviennent demain."], done_low: ["C'est pour ça qu'on s'entraîne. On les revoit demain, calmement."],
  };
  // sa voix (ElevenLabs « ETO », js/voice_eto_index.js) : les phrases sans valeur variable sont enregistrées ; le prénom affiché n'est pas prononcé
  let etoAudio = null;
  const etoVoice = async (text) => {
    try { if (etoAudio) { etoAudio.pause(); etoAudio = null; } if (!E.botVoice || !E.settings.get("chess.botvoice", true)) return;
      const n = meName(), t = String(text || "").trim(), name = E.botVoice.name("eto", t) || (n ? E.botVoice.name("eto", t.replace(", " + n, "")) : null); if (!name) return;
      const a = (etoAudio = new Audio(await E.botVoice.url(name, "eto"))); if (etoAudio !== a) return; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* voix facultative */ }
  };
  const pickLine = (k, d) => { const l = SAY[k] || [k], n = meName(); return l[Math.floor(Math.random() * l.length)].replace(/\{me\}/g, n ? ", " + n : "").replace(/\{(\w+)\}/g, (x, y) => (d && d[y] != null ? d[y] : x)); };
  const mobile = () => !!document.getElementById("tabbar");
  let ambOn = false, musT = 0;
  /** musique d'ETO (même protocole que les Défis : E._fish, fondu) */
  function music(on) {
    if (E.raphFish) return E.raphFish(on, "audio/eto/ost.mp3");
    try { if (!on) { const a = E._fish; E._fish = null; if (!a) return; let v = a.volume; const iv = setInterval(() => { v -= 0.05; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 60); return; }
      if (E._fish || !E.settings.get("chess.sound", true)) return; const a = (E._fish = new Audio((E.assetBase || "") + "audio/eto/ost.mp3")); a.loop = true; a.volume = 0; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
      let v = 0; const iv = setInterval(() => { v += 0.03; if (v >= 0.4 || E._fish !== a) { clearInterval(iv); if (E._fish === a) a.volume = 0.4; } else a.volume = v; }, 80); } catch (e) { /* audio indisponible */ }
  }
  /** ambiance d'ETO tant que le coach est à l'écran (téléphone) : application blanche, ciel et nuages, sa musique */
  function amb(on) {
    if (!mobile() || on === ambOn) return; ambOn = on; const H = document.documentElement; clearTimeout(musT);
    if (on) { if (!H.classList.contains("etotheme")) { H.classList.add("etotheme", "et-enter"); setTimeout(() => H.classList.remove("et-enter"), 1700); } H.classList.add("incoach"); musT = setTimeout(() => music(true), 350); }
    else { H.classList.remove("etotheme", "et-enter", "incoach", "incoach-ses"); music(false); }
  }

  // ------------------------------------------------------------------ interface
  let refresh = null;
  E.suite.register({
    onShow() { if (refresh) refresh(); },                                 // retour sur le module : les parties jouées entre-temps sont relues
    id: "coach", group: "chess", title: "ETO Coach", sub: "+100 Elo en 30 jours · tes propres erreurs",
    icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/><path d="M12 3v3M21 12h-3"/>',
    build(el, A) {
      const $ = (s) => el.querySelector(s), B = E.board, K = E.brain;
      el.classList.add("coach"); el.innerHTML = '<div class="co" id="co-root"></div>';
      const root = $("#co-root"); let X = null, view = "";
      const av = (cls) => (E.animIcons ? E.animIcons.canvas("eto", "co-av " + (cls || "")) : `<img class="co-av ${cls || ""}" src="img/bots/eto.png" alt="">`);
      const anim = () => { if (E.animIcons && E.animIcons.start) E.animIcons.start(); };
      const mood = (m, ms) => { const c = root.querySelector(".co-eto .co-av"); if (c && E.animIcons && E.animIcons.mood) E.animIcons.mood(c, m, ms || 1600); };
      /** ETO et sa bulle : il présente chaque écran et commente chaque réponse */
      const eto = (html, cls) => `<div class="co-eto ${cls || ""}">${av("sm")}<div class="co-bub" id="co-say">${html}</div></div>`;
      const lock = () => (pro() ? "" : `<i class="co-lock">PRO</i>`);
      const gate = () => { if (pro()) return true; if (E.plans && E.plans.gate) E.plans.gate("coach_gate"); return false; };
      const deck = () => S.get("deck", []);
      const top = () => { try { const sc = el.closest(".scroll"); if (sc) sc.scrollTop = 0; else root.scrollIntoView({ block: "start" }); } catch (e) { /* ancien WebView */ } };
      /** scène : ambiance d'ETO tant que le coach est visible ; pendant une séance, plein écran (css/play_feel.css) */
      const stage = () => { const vis = !el.closest("[hidden]") && (!E.ui || !E.ui.tab || E.ui.tab() === "tools"); amb(vis); document.documentElement.classList.toggle("incoach-ses", vis && mobile() && view === "session"); };
      const setView = (v) => { view = v; stage(); top(); };
      try { const sub = el.closest(".subview"); if (sub) new MutationObserver(stage).observe(sub, { attributes: true, attributeFilter: ["hidden"] }); if (E.on) E.on("tab", stage); } catch (e) { /* page sans onglets (PC) */ }

      // ---------------------------------------------------------------- accueil : pas encore de diagnostic
      function onboarding(P) {
        setView("start"); const n = appGames().length, u = S.get("user", {}), imp = imported().length;
        root.innerHTML = `${C.plan() ? `<div class="co-top"><button class="co-back" id="co-home" aria-label="Retour">‹</button><b>MES PARTIES</b><span></span></div>` : ""}
          <div class="co-hero"><small>ETO COACH</small><h2>+100 Elo<br>en 30 jours.</h2>${eto(pickLine(job ? "reading" : P.games >= 3 ? "hello_ready" : "hello_new", { n: P.games }))}</div>
          <div class="co-job" id="co-job" hidden><div class="co-rev"><div class="co-chips" id="co-chips"></div><div class="co-bin" id="co-bin"><i></i><span>0</span></div><div class="co-keep" id="co-keep"><b>0</b><small>à travailler</small></div></div>
            <div class="co-bar"><i></i></div><span id="co-jt"></span><button class="btn" id="co-stop">ARRÊTER</button></div>
          <div class="card co-card"><h3>Tes parties<span class="sp" id="co-ready">${P.games} prête${P.games > 1 ? "s" : ""}</span></h3>
            <div class="co-src"><b>Jouées dans l'application</b><span>${n} partie${n > 1 ? "s" : ""}</span></div>
            <div class="co-src"><b>Chess.com</b><input id="co-cc" type="text" placeholder="pseudo" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" value="${esc(u.chesscom || "")}"><button class="btn" id="co-cc-go">IMPORTER</button></div>
            <div class="co-src"><b>Lichess</b><input id="co-li" type="text" placeholder="pseudo" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="30" value="${esc(u.lichess || "")}"><button class="btn" id="co-li-go">IMPORTER</button></div>
            <div class="co-src"><b>Texte PGN</b><span>${imp ? imp + " importée" + (imp > 1 ? "s" : "") : ""}</span><button class="btn" id="co-paste">COLLER</button></div>
</div>
          <button class="btn pri co-cta" id="co-go"${P.games >= 3 ? "" : " disabled"}>LANCER LE DIAGNOSTIC</button>
          <p class="muted co-note">${P.games >= 3 ? "Tout est calculé sur ton appareil. Un import n'envoie que ton pseudo à Chess.com ou à Lichess, pour lire tes parties publiques." : `Il faut au moins 3 parties de 8 coups ou plus (${P.games} pour l'instant). Joue contre un bot ou importe tes parties.`}</p>`;
        anim(); bindImport(); paintJob(job); if ($("#co-home")) $("#co-home").onclick = home;
        $("#co-go").onclick = () => { const r = C.sync(); if (r.P.games >= 3) diag(r.P, true); };
      }
      function bindImport() {
        const run = async (src, fetcher, input) => {
          const user = input.value.trim(); if (!user) return A.toast("Écris d'abord ton pseudo.", "warn");
          S.set("user", { ...S.get("user", {}), [src]: user });
          try { paintJob({ total: 0, done: 0, p: 0, wait: true }); say(pickLine("reading")); try { $("#co-job").scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { /* ancien WebView */ } const pgns = await fetcher(user, limit().games); if (!pgns.length) { paintJob(null); return A.toast("Aucune partie récente trouvée.", "warn"); }
            const r = await C.importPgns({ pgns, user, src, onProgress: paintJob, onMove: revChip }); importDone(r); }
          catch (e) { paintJob(null); A.toast(e.message || String(e), "warn"); }
        };
        if ($("#co-cc-go")) $("#co-cc-go").onclick = () => run("chesscom", C.fetchChessCom, $("#co-cc"));
        if ($("#co-li-go")) $("#co-li-go").onclick = () => run("lichess", C.fetchLichess, $("#co-li"));
        if ($("#co-paste")) $("#co-paste").onclick = pasteSheet;
        if ($("#co-stop")) $("#co-stop").onclick = () => { if (job) job.stop = true; };
      }
      function importDone(r) {
        if (r.error) A.toast(r.error, "warn");
        else A.toast(r.added ? `${r.added} partie${r.added > 1 ? "s" : ""} analysée${r.added > 1 ? "s" : ""}.` : r.unknown ? "Ton pseudo n'apparaît pas dans ces parties." : "Rien de nouveau à analyser.", r.added ? "ok" : "warn");
        const s = C.sync(); if (view === "start") onboarding(s.P); else if (view === "home") home();
      }
      const fmtEta = (s) => (s >= 90 ? "environ " + Math.round(s / 60) + " min" : s >= 8 ? "environ " + Math.max(10, Math.round(s / 10) * 10) + " s" : "quelques secondes");
      let lastDone = -1;
      function paintJob(j) {
        const box = $("#co-job"); if (!box) return; box.hidden = !j; if (!j) return;
        box.querySelector(".co-bar i").style.width = (j.wait ? 4 : Math.round(((j.done + (j.p || 0)) / Math.max(1, j.total)) * 100)) + "%";
        $("#co-jt").textContent = j.wait ? "Récupération des parties…" : `Partie ${Math.min(j.total, j.done + 1)} sur ${j.total}${j.eta ? " · " + fmtEta(j.eta) : ""}`;
        if (!j.wait && j.done !== lastDone) { lastDone = j.done; const P = C.profile(), r = $("#co-ready"), go = $("#co-go"); if (r) r.textContent = `${P.games} prête${P.games > 1 ? "s" : ""}`; if (go && P.games >= 3) go.disabled = false; }   // le diagnostic s'ouvre dès 3 parties, sans attendre la fin
      }
      /** relecture visible : chaque coup relu passe en étiquette ; les bons partent à la corbeille, les fautes rejoignent « à travailler » */
      let chipT = 0;
      function revChip(san, bad) {
        const box = $("#co-chips"), bin = $("#co-bin"), keep = $("#co-keep"); if (!box || !san) return; const now = performance.now();
        if (!bad && (now - chipT < 110 || box.children.length > 5)) return; chipT = now;
        const c = document.createElement("i"); c.className = "co-chip" + (bad ? " bad" : ""); c.textContent = fr(san); box.append(c);
        const to = bad ? keep : bin, r0 = box.getBoundingClientRect(), r1 = to.getBoundingClientRect(), dx = r1.left + r1.width / 2 - (r0.left + 26), dy = r1.top + r1.height / 2 - (r0.top + r0.height / 2);
        const a = c.animate([{ transform: "translate(0,6px) scale(.7)", opacity: 0 }, { transform: "translate(0,0) scale(1)", opacity: 1, offset: 0.25 }, { transform: `translate(${dx * 0.55}px,${dy - 14}px) rotate(${bad ? 0 : -10}deg) scale(.9)`, opacity: 1, offset: 0.7 }, { transform: `translate(${dx}px,${dy}px) scale(.2)`, opacity: 0 }], { duration: bad ? 900 : 520, easing: "ease-in" });
        a.onfinish = () => { c.remove(); const n = to.querySelector(bad ? "b" : "span"); n.textContent = +n.textContent + 1; to.classList.remove("eat"); void to.offsetWidth; to.classList.add("eat"); };
      }
      function pasteSheet() {
        E.ui.sheet({ title: "Coller des parties (PGN)", html: `<p class="muted" style="margin-bottom:10px;line-height:1.5">Colle une ou plusieurs parties, puis indique ton pseudo tel qu'il est écrit dans le PGN.</p>
            <div class="f"><textarea id="co-pgn" rows="6" placeholder='[White "…"] 1. e4 e5 …' spellcheck="false"></textarea></div><div class="f"><input type="text" id="co-pu" placeholder="ton pseudo dans ces parties" maxlength="40" autocapitalize="off" value="${esc((S.get("user", {}).pgn) || "")}"></div>`,
          options: [{ label: "ANALYSER", cls: "pri", fn: async () => {
            const t = document.getElementById("co-pgn"), pu = document.getElementById("co-pu"), text = t ? t.value : "", user = pu ? pu.value.trim() : "";
            if (text.trim().length < 20) return A.toast("Colle d'abord le PGN.", "warn"); if (!user) return A.toast("Indique ton pseudo.", "warn");
            S.set("user", { ...S.get("user", {}), pgn: user });
            try { say(pickLine("reading")); const r = await C.importPgns({ pgns: L.splitPgn(text), user, src: "pgn", onProgress: paintJob, onMove: revChip }); importDone(r); } catch (e) { paintJob(null); A.toast(e.message || String(e), "warn"); }
          } }, { label: "Fermer" }] });
      }

      // ---------------------------------------------------------------- le diagnostic
      function leakCard(l, i) {
        return `<div class="co-leak" data-l="${l.id}" style="--d:${i * 90}ms"><span class="co-rank">${i + 1}</span><div class="co-lk"><b>${esc(l.n)}</b><p>${esc(l.t)}</p>
            <div class="co-meter"><i style="width:${Math.max(6, l.share)}%"></i></div><small>${l.count} fois · ${l.share} % de tes points perdus</small></div>
          <div class="co-gain"><b>+${l.gain}</b><small>Elo</small></div>
          <div class="co-lb"><button class="btn" data-see="${l.id}">VOIR UN EXEMPLE</button><button class="btn pri" data-work="${l.id}">TRAVAILLER${lock()}</button></div></div>`;
      }
      function diag(P, fresh) {
        setView("diag"); const plan = C.plan(), ph = P.phases, bar = (k) => { const p = ph[k]; return `<div class="co-ph"><span>${L.PHASES[k]}</span><div class="co-meter ${p.acc != null && p.acc < (P.acc || 0) - 4 ? "bad" : ""}"><i style="width:${p.acc == null ? 0 : p.acc}%"></i></div><b>${p.acc == null ? "—" : String(p.acc).replace(".", ",") + " %"}</b></div>`; };
        const has = P.top && P.top.length;
        root.innerHTML = `<div class="co-top"><button class="co-back" id="co-home" aria-label="Retour">‹</button><b>DIAGNOSTIC</b><span>${P.games} parties · ${P.moves} coups</span></div>
          ${eto(pickLine(has ? "diag" : "diag_none"))}
          <div class="co-score${fresh ? " in" : ""}"><div><small>ELO DE JEU</small><b id="co-elo">${P.elo}</b></div><div><small>PRÉCISION</small><b>${String(P.acc).replace(".", ",")} %</b></div><div><small>OBJECTIF</small><b class="goal">${(plan ? plan.goal : P.elo + 100)}</b></div></div>
          <h4 class="co-h">TES FUITES D'ELO</h4>
          ${has ? P.top.map((l, i) => leakCard(l, i)).join("") : `<div class="card co-card"><p class="muted">Pas assez d'erreurs répétées pour dégager une fuite. Joue quelques parties de plus.</p></div>`}
          <div class="card co-card"><h3>Par phase de jeu</h3>${bar("ouverture")}${bar("milieu")}${bar("finale")}
            ${P.thrown ? `<p class="co-fact"><b>${P.thrown}</b> partie${P.thrown > 1 ? "s" : ""} gâchée${P.thrown > 1 ? "s" : ""} sur <b>${P.won}</b> où tu avais un avantage décisif.</p>` : ""}
            <p class="muted co-note">Le gain en Elo est une estimation : ETO suppose que l'entraînement efface la moitié de la fuite.</p></div>
          ${plan ? "" : `<button class="btn pri co-cta" id="co-start">COMMENCER MON PLAN 30 JOURS</button>`}
          <button class="btn co-cta2" id="co-share">PARTAGER MON DIAGNOSTIC</button>`;
        anim(); mood("talk");
        $("#co-home").onclick = home;
        if ($("#co-start")) $("#co-start").onclick = () => { S.set("start", { d: L.today(), t: Date.now(), elo: P.elo, acc: P.acc }); E.vibrate(25); home(); };
        $("#co-share").onclick = () => share(P);
        root.querySelectorAll("[data-see]").forEach((b) => (b.onclick = () => example(P.top.find((l) => l.id === b.dataset.see))));
        root.querySelectorAll("[data-work]").forEach((b) => (b.onclick = () => { if (gate()) startSession(b.dataset.work); }));
      }
      function example(l) {
        if (!l || !l.ex) return; const f = l.ex, flip = f.me === "b", extra = f.detail ? ` — ${PIECE[f.detail.piece] || "une pièce"} reste en prise en ${f.detail.sq}` : "";
        const s = E.ui.sheet({ title: l.n, html: `<p class="muted" style="margin-bottom:10px;line-height:1.5">Contre <b>${esc(f.vs || "ton adversaire")}</b>, coup ${f.n} : tu joues <b style="color:#ff6b7d">${esc(fr(f.san))}</b>${esc(extra)}. Il fallait <b style="color:#7bd64d">${esc(fr(f.best))}</b> (−${pawns(f.loss)}).</p><div id="co-ex" class="co-exb"></div><p class="co-fix">${esc(l.fix)}</p>`, options: [{ label: "Fermer" }] });
        const bd = s.querySelector("#co-ex"); B.render(bd, B.parse(f.fen).m, { flip, arrows: [{ from: f.uci.slice(0, 2), to: f.uci.slice(2, 4), color: B.ARROW.threat }, { from: f.bestUci.slice(0, 2), to: f.bestUci.slice(2, 4), color: B.ARROW.best }] });
      }
      async function share(P) {
        try { const cv = C.shareCard(P, C.plan()), blob = await new Promise((res) => cv.toBlob(res, "image/png")), bytes = new Uint8Array(await blob.arrayBuffer()); C._lastCard = bytes.length; await A.save("diagnostic-eto.png", "image/png", bytes, "images"); }
        catch (e) { A.toast("Image impossible à créer.", "warn"); }
      }

      // ---------------------------------------------------------------- accueil du plan
      function home() {
        if (X && X.live) return; const { P, added } = C.sync(), plan = C.plan();
        if (!plan) return P.games >= 3 && view === "diag" ? diag(P) : onboarding(P);
        setView("home"); const dk = deck(), day = L.today(), due = L.session(dk, day, limit().ex), mast = L.mastered(dk), now = L.eloNow(C.scans(), S.get("start").t), cur = now ? now.elo : plan.elo0, delta = cur - plan.elo0;
        const pct = Math.max(0, Math.min(100, delta)), ent = S.get("log", []).find((l) => l.d === day), bonus = !!ent && (!!ent.full || ent.n >= limit().ex);   // séance du jour : terminée, ou autant d'exercices qu'une séance
        const hello = bonus ? pickLine("plan_done") : !due.length ? pickLine("plan_empty") : plan.streak >= 3 && Math.random() < 0.5 ? pickLine("streak", { s: plan.streak }) : pickLine(due.length > 1 ? "plan" : "plan_one", { day: plan.day, n: due.length });
        root.innerHTML = `${eto(hello)}
          <div class="co-plan"><div class="co-ring" style="--p:${(plan.day / 30) * 100}"><div><small>JOUR</small><b>${plan.day}</b><i>/ 30</i></div></div>
            <div class="co-pl"><small>OBJECTIF</small><b>${plan.elo0} <em>→</em> ${plan.goal}</b>
              <div class="co-meter goal"><i style="width:${pct}%"></i></div>
              <span>${now ? `Elo de jeu actuel : <b>${cur}</b> (${delta >= 0 ? "+" : ""}${delta}) sur ${now.games} parties` : "Joue 2 parties pour mesurer ta progression."}</span></div></div>
          <div class="co-stats"><div><b>${plan.streak}</b><small>jour${plan.streak > 1 ? "s" : ""} d'affilée</small></div><div><b>${mast}</b><small>erreur${mast > 1 ? "s" : ""} éliminée${mast > 1 ? "s" : ""}</small></div><div><b>${dk.length - mast}</b><small>à travailler</small></div></div>
          <button class="btn pri co-cta" id="co-ses"${due.length ? "" : " disabled"}>${bonus ? `SÉANCE BONUS${lock()}` : "SÉANCE DU JOUR"}<small>${due.length ? `${due.length} exercice${due.length > 1 ? "s" : ""} · environ ${Math.max(2, Math.round(due.length * 0.75))} min` : bonus ? "Tout est révisé. Reviens demain." : "Rien à revoir : joue une partie, ETO en tirera tes exercices."}</small></button>
          ${bonus ? `<p class="co-ok">Séance du jour faite.</p>` : ""}${added ? `<p class="co-new">${added} nouvelle${added > 1 ? "s" : ""} erreur${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""} à ton entraînement.</p>` : ""}
          <div class="co-cal" aria-label="Les 30 jours du plan">${plan.days.map((v, i) => `<i class="${v === 2 ? "ok" : v === 1 ? "miss" : ""}${i === plan.day - 1 ? " now" : ""}"></i>`).join("")}</div>
          ${plan.over ? `<div class="card co-card"><h3>Plan terminé</h3><p class="muted" style="line-height:1.5">${delta >= 100 ? "Objectif atteint." : "30 jours écoulés."} Elo de jeu : ${plan.elo0} → ${cur}.</p><button class="btn pri" id="co-again">RELANCER 30 JOURS</button></div>` : ""}
          <h4 class="co-h">TES FUITES</h4>${(P.top || []).map((l) => `<div class="co-mini" data-work="${l.id}"><b>${esc(l.n)}</b><span>+${l.gain} Elo</span><em>TRAVAILLER${lock()}</em></div>`).join("") || `<p class="muted co-note">Aucune fuite nette pour l'instant.</p>`}
          <div class="row co-row"><button class="btn" id="co-diag">DIAGNOSTIC</button><button class="btn" id="co-more">MES PARTIES</button></div>`;
        anim(); mood("talk");
        $("#co-ses").onclick = () => { if (bonus && !gate()) return; startSession(""); };
        $("#co-diag").onclick = () => diag(P); $("#co-more").onclick = () => onboarding(P);
        if ($("#co-again")) $("#co-again").onclick = () => { S.set("start", { d: day, t: Date.now(), elo: cur, acc: P.acc }); home(); };
        root.querySelectorAll("[data-work]").forEach((b) => (b.onclick = () => { if (gate()) startSession(b.dataset.work); }));
      }

      // ---------------------------------------------------------------- la séance (plein écran sur téléphone : plateau bord à bord, ETO et sa bulle à hauteur fixe)
      function startSession(focus) {
        const day = L.today(), dk = deck(), cards = L.session(dk, day, limit().ex, focus);
        if (!cards.length) return A.toast(focus ? "Cette fuite est déjà travaillée pour aujourd'hui." : "Rien à revoir pour l'instant.", "warn");
        X = { live: true, dk, cards, n: cards.length, i: 0, ok: 0, first: {}, focus, day }; setView("session");
        root.innerHTML = `<div class="co-top"><button class="co-back" id="co-quit" aria-label="Quitter">✕</button><b>${focus ? "SÉANCE CIBLÉE" : "SÉANCE DU JOUR"}</b><span id="co-step"></span></div>
          <div class="co-dots" id="co-dots"></div>${eto("", "ses")}<div class="co-ctx" id="co-ctx"></div><div class="co-bwrap"><div id="co-board"></div></div><div class="row co-row" id="co-btns"></div>`;
        anim(); $("#co-quit").onclick = () => { finish(true); };
        show();
      }
      const paint = (o) => { const c = X.c, pos = B.parse(X.ch.fen()), targets = X.sel ? X.ch.moves({ square: X.sel, verbose: true }).map((m) => m.to) : [];
        B.render($("#co-board"), pos.m, { flip: c.me === "b", last: X.last, sel: X.sel, targets, check: X.ch.in_check() ? B.kingSquare(pos.m, pos.turn) : "", onTap, arrows: (o && o.arrows) || [], anim: (o && o.anim) || "", badge: o && o.badge }); };
      function say(html, cls) { const s = $("#co-say"); if (!s) return; s.className = "co-bub " + (cls || ""); s.innerHTML = html; etoVoice(s.textContent); s.classList.remove("pop"); void s.offsetWidth; s.classList.add("pop"); mood(cls === "wait" ? "think" : "talk", cls === "wait" ? 2500 : 1400); }
      const tip = (c) => `<small>${esc(L.MOTIFS[c.motif].fix)}</small>`, sideOf = (c) => (c.me === "w" ? "Blancs" : "Noirs");
      const B_ = (t, cls) => `<b class="${cls}">${esc(fr(t))}</b>`;
      const btns = (list) => { const b = $("#co-btns"); b.innerHTML = list.map((x, i) => `<button class="btn ${x.cls || ""}" data-i="${i}">${x.label}</button>`).join(""); b.querySelectorAll("button").forEach((q) => (q.onclick = () => list[+q.dataset.i].fn())); };
      function show() {
        const c = (X.c = X.cards[X.i]); X.ch = new Chess(c.fen); X.sel = ""; X.last = null; X.tries = 0; X.busy = false; X.solved = false; X.wrong = "";
        X.base = evalPos(c.fen, 400).catch(() => null);                    // délai de garde court : un moteur muet ne bloque pas la réponse 18 s
        $("#co-step").textContent = `${Math.min(X.i + 1, X.n)} / ${X.n}`;
        $("#co-dots").innerHTML = X.cards.slice(0, X.n).map((q, i) => `<i class="${X.first[q.id] === true ? "ok" : X.first[q.id] === false ? "ko" : ""}${i === Math.min(X.i, X.n - 1) ? " now" : ""}"></i>`).join("");
        $("#co-ctx").innerHTML = `<span>Contre <b>${esc(c.vs || "ton adversaire")}</b> · coup ${c.n}</span><em>${esc(L.MOTIFS[c.motif].n)}</em>`;
        say(pickLine(X.i >= X.n ? "again" : "ask", { san: B_(c.san, "bad"), loss: pawns(c.loss), side: sideOf(c) }));
        btns([{ label: "INDICE", fn: hint }, { label: "SOLUTION", fn: () => solution(false) }]); paint();
      }
      function onTap(sq) {
        if (!X || X.busy || X.solved) return; const pos = B.parse(X.ch.fen()), p = pos.m[sq];
        if (X.sel) { const mv = X.ch.moves({ square: X.sel, verbose: true }).find((m) => m.to === sq); if (mv) return attempt(mv); }
        if (p && (p === p.toUpperCase()) === (X.c.me === "w")) { X.sel = sq; E.vibrate(6); } else X.sel = "";
        paint();
      }
      function hint() { if (X.solved) return; X.hinted = true; mark(false); const f = X.c.bestUci.slice(0, 2); X.sel = f; paint(); say(pickLine("hint", { sq: `<b>${f}</b>` }) + tip(X.c)); }
      /** première réponse à cette carte : c'est elle qui compte pour la répétition espacée */
      function mark(ok) { const c = X.c; if (X.first[c.id] !== undefined) return; X.first[c.id] = ok; if (ok) X.ok++; L.grade(c, ok, X.day); S.set("deck", X.dk); if (!ok && X.cards.length < X.n + 3) X.cards.push(c); }
      async function verdict(c, uci, fenAfter, mate) {
        if (uci === c.bestUci || mate) return true; if (uci === c.uci) return false;
        try { const base = await X.base; if (!base || !base.ok) return false; if (base.best === uci) return true;
          const after = await evalPos(fenAfter, 400); if (!after.ok) return false; const s = c.me === "w" ? 1 : -1, cap = (v) => Math.max(-1000, Math.min(1000, v)), b = cap(base.w * s), a = cap(after.w * s);
          return b - a <= 40 || L.winPct(b) - L.winPct(a) <= 4; } catch (e) { return false; }
      }
      async function attempt(mv) {
        const c = X.c; let promo = mv.flags.includes("p") ? "q" : "";
        if (promo) promo = await new Promise((res) => E.ui.sheet({ title: "Promotion", options: [["q", "Dame"], ["r", "Tour"], ["b", "Fou"], ["n", "Cavalier"]].map(([k, n]) => ({ label: n, fn: () => res(k) })), onClose: () => res("q") }));
        const uci = mv.from + mv.to + promo, test = new Chess(c.fen), m = test.move({ from: mv.from, to: mv.to, promotion: promo || undefined }); if (!m) return;
        X.busy = true; X.sel = ""; X.ch = test; X.last = [mv.from, mv.to]; if (E.chessSound) E.chessSound.forSan(m.san); paint({ anim: uci });
        if (uci !== c.bestUci && uci !== c.uci && !test.in_checkmate()) say(pickLine("wait"), "wait");
        const ok = await verdict(c, uci, test.fen(), test.in_checkmate()); if (!X || X.c !== c) return;
        if (ok) { X.solved = true; mark(!X.hinted); E.vibrate(18); paint({ badge: { sq: mv.to, key: "best" } });
          say(pickLine(uci === c.bestUci || test.in_checkmate() ? "ok" : "ok_alt", { move: B_(m.san, "good"), best: esc(fr(c.best)) }) + tip(c), "ok");
          btns([{ label: X.i + 1 >= X.cards.length ? "TERMINER" : "SUIVANT", cls: "pri", fn: next }]); X.busy = false; return; }
        X.tries++; X.wrong = uci; X.wrongFen = test.fen(); mark(false); E.vibrate(40);
        say(pickLine(uci === c.uci ? "same" : "ko", { move: B_(m.san, "bad"), loss: pawns(c.loss) }), "ko");
        btns([...(E.etoWhy ? [{ label: "POURQUOI ?", cls: "pri", fn: why }] : []), { label: "RÉESSAYER", fn: retry }, { label: "SOLUTION", fn: () => solution(true) }]);
      }
      function retry() { X.ch = new Chess(X.c.fen); X.last = null; X.sel = ""; X.busy = false; paint(); say(pickLine("retry", { side: sideOf(X.c) })); btns([{ label: "INDICE", fn: hint }, { label: "SOLUTION", fn: () => solution(false) }]); }
      async function why() {
        const c = X.c, bd = $("#co-board"); X.busy = true; btns([]); say(pickLine("why"), "wait");
        try { await E.etoWhy({ board: bd, before: c.fen, after: X.wrongFen, uci: X.wrong, mover: c.me, render: (fen, last) => B.render(bd, B.parse(fen).m, { flip: c.me === "b", last }) }); } catch (e) { /* explication facultative */ }
        if (X && X.c === c) retry();
      }
      function solution() {
        const c = X.c; mark(false); X.solved = true; X.ch = new Chess(c.fen); X.last = null; X.sel = "";
        paint({ arrows: [{ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), color: B.ARROW.threat }, { from: c.bestUci.slice(0, 2), to: c.bestUci.slice(2, 4), color: B.ARROW.best }] });
        say(pickLine("sol", { move: B_(c.best, "good") }) + tip(c), "ko"); btns([{ label: X.i + 1 >= X.cards.length ? "TERMINER" : "SUIVANT", cls: "pri", fn: next }]);
      }
      function next() { X.i++; X.hinted = false; if (X.i >= X.cards.length) return finish(false); show(); }
      function finish(quit) {
        const done = Object.keys(X.first).length, ok = X.ok, day = X.day, focus = X.focus; X.live = false; X = null;
        if (done) { const log = S.get("log", []), cur = log.find((l) => l.d === day); if (cur) { cur.n += done; cur.ok += ok; if (!quit) cur.full = 1; } else log.push({ d: day, n: done, ok, ...(quit ? {} : { full: 1 }) }); S.set("log", log.slice(-120)); }
        if (quit || !done) { view = ""; return home(); }
        const plan = C.plan(), mast = L.mastered(deck()), line = pickLine(ok === done ? "done_all" : ok >= done * 0.6 ? "done_mid" : "done_low");
        setView("done");
        root.innerHTML = `<div class="co-done"><small>${focus ? "SÉANCE CIBLÉE" : "SÉANCE TERMINÉE"}</small><h2>${ok} / ${done}</h2>${eto(line)}
            <div class="co-stats"><div><b>${plan ? plan.streak : 1}</b><small>jour${plan && plan.streak > 1 ? "s" : ""} d'affilée</small></div><div><b>${mast}</b><small>erreur${mast > 1 ? "s" : ""} éliminée${mast > 1 ? "s" : ""}</small></div><div><b>${plan ? plan.day : 1}/30</b><small>du plan</small></div></div>
            <button class="btn pri co-cta" id="co-end">CONTINUER</button><button class="btn co-cta2" id="co-play">JOUER UNE PARTIE</button></div>`;
        anim(); mood("talk"); E.vibrate(30);
        $("#co-end").onclick = home; $("#co-play").onclick = () => (E.modules ? E.modules.open("defis") : E.suite.open("arena"));
      }

      E.on("coach-job", (j) => { if (!el.closest("[hidden]")) paintJob(j); });
      refresh = () => { stage(); if (view === "home") home(); };
      el._api = { home, diag: () => diag(C.sync().P), start: startSession, get X() { return X; }, get view() { return view; }, tap: (sq) => onTap(sq), solution: () => solution(false), next, onboarding: () => onboarding(C.profile()) };
      home();
    },
  });
})();
