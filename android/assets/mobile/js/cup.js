"use strict";
// TOURNOIS (1.179) — le monde des tournois, règles pures (aucun affichage ; écrans : js/m_cup.js ; parties : js/cup_games.js).
// Tout se déduit de l'HEURE : un nouveau tournoi commence toutes les cinq minutes, seize participants tirés au hasard, que l'application soit ouverte ou non.
// Rien n'est enregistré sauf ce que fait le joueur (« cup.mine »). Un participant n'est jamais dans deux tournois à la fois : il redevient libre après la finale de son tournoi.
//   C.at(now)            tournois connus à cette heure : { live, soon, done }          C.view(t, now)  l'arbre à cette heure
//   C.join(key) / leave  inscription du joueur (un seul tournoi à la fois)             C.mine()        son tournoi en cours
//   C.begin / touch / forfeit / record   partie du joueur, appelées par js/m_defis.js (o.ranked.cup = clé du tournoi)
(() => {
  const E = (window.ENOS = window.ENOS || {}), C = (E.cup = {}), MIN = 60000, DAY = 864e5;
  C.W = 6 * MIN; C.P = 30 * MIN; C.N = 16; C.MAX = 315e3;                     // durée d'un tour, d'un tournoi entier, participants, plus longue partie entre bots
  C.WAIT = 10 * MIN;                                                          // le joueur a dix minutes pour commencer sa partie, sinon il est forfait
  C.ROUNDS = ["Huitièmes de finale", "Quarts de finale", "Demi-finales", "Finale"]; C.ROUND1 = ["Huitième de finale", "Quart de finale", "Demi-finale", "Finale"];
  C.PRIZE = [50, 100, 200, 800];                                              // primes par tour passé (en plus du gain de la partie) : 1 150 pour un titre
  C.off = 0; C.now = () => Date.now() + C.off;

  // six univers : couleurs et ambiances dans css/cup.css, décors img/cup/<id>.webp
  C.THEMES = [
    ["cyber", "Néon", ["Circuit Néon", "Coupe Surtension", "Open du Secteur 9", "Nuit Haute Tension"]],
    ["asie", "Lanternes", ["Coupe des Lanternes", "Open du Cerisier", "Tournoi de la Laque", "Nuit des Carpes"]],
    ["colisee", "Colisée", ["Jeux du Colisée", "Coupe des Braseros", "Open du Sable", "Défi des Arches"]],
    ["polaire", "Polaire", ["Coupe Polaire", "Open de l'Aurore", "Défi du Fjord", "Nuit Blanche"]],
    ["soie", "Route de la soie", ["Coupe du Safran", "Open des Dunes", "Défi du Caravansérail", "Nuit du Désert"]],
    ["deco", "Club Minuit", ["Coupe de Minuit", "Open du Grand Hall", "Gala d'Émeraude", "Nuit Dorée"]],
  ].map(([id, n, l]) => ({ id, n, l }));
  C.theme = (id) => C.THEMES.find((x) => x.id === id) || C.THEMES[0];

  // ------------------------------------------------------------------ hasard reproductible
  const hash = (s) => { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; };
  const rng = (s) => { let a = hash(s); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const shuffle = (l, r) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  // ------------------------------------------------------------------ participants : tous les bots au niveau fixe (mêmes règles que l'arène classée ; égalité vérifiée par t_cup.py)
  const HOUSE = { nasko: ["Nasko", 1300], lelex: ["Lelex", 1150], penoire: ["Nasko (pénoire)", 2500], ghorghor: ["GhorGhor", 1400], vinasko: ["Vinymo & Nasko", 3320], glorius: ["GLORIUS", 3910], grin: ["G.R.I.N.", 3000], titan: ["T.I.T.A.N.", 2600] };
  let PO = null, BY = {}, poKey = "";
  C.pool = () => {
    const priv = !E.plans || E.plans.isPrivate(), k = String(priv); if (PO && poKey === k) return PO;
    const B = (E.botChat && E.botChat.bots) || {}, img = (id) => (B[id] && B[id].img) || "", P = window.ENOS_AIPROF || {}, out = [];
    Object.keys(HOUSE).forEach((id) => out.push({ id, name: HOUSE[id][0], elo: Math.round((P[id] && P[id].eloEst) || HOUSE[id][1]), img: img(id), person: /nasko|lelex|penoire|vinasko/.test(id) }));
    ((E.aiBots && E.aiBots.ids) || []).forEach((id) => { const d = E.aiBots.def[id]; if (id !== "drawfish") out.push({ id, name: d.name, elo: Math.round((P[id] && P[id].eloEst) || d.elo || 0), img: img(id), person: !!d.player }); });      // Drawfish cherche la nulle : pas de tableau à élimination
    ((E.botRoster && E.botRoster.list) || []).forEach((b) => { if (!b.link && !b.adapt && !b.witty && (!b.real || b.id === "r_mittens") && typeof b.elo === "number") out.push({ id: b.id, name: b.name, elo: b.elo, img: b.img, person: b.person }); });   // Mittens garde son « 1 Elo » affiché
    out.push({ id: "brillant", name: "ETO", elo: 3650, img: "img/bots/eto.png" }, { id: "enos", name: "E.N.O.S.", elo: 3650, img: "img/bots/enos.png" }, { id: "stockfish", name: "Stockfish 19", elo: 3650, img: "img/bots/stockfish.png" });
    PO = out.filter((b) => b.elo && b.img && (priv || !b.person)); BY = Object.fromEntries(PO.map((b) => [b.id, b])); poKey = k; EP = {}; return PO;
  };
  // HIÉRARCHIE DES TOURNOIS (voulue par le propriétaire) : GLORIUS 1er (le commandant, au-dessus d'E.N.O.S. depuis la 1.182), E.N.O.S. 2e, ETO 3e,
  // Stockfish 4e, loin devant (au moins 7 titres d'avance sur le 5e sur 24 heures glissantes, vérifié par t_cup.py), puis G.R.I.N., Mittens,
  // Vinymo & Nasko, puis le reste. La « puissance » décide des rencontres
  // (l'Elo affiché ne change pas). Les têtes d'affiche ont leur « couloir » (un tournoi sur six, celui qui commence à la même minute de chaque demi-heure)
  // et un programme sur un cycle de douze demi-heures : LANE[id] = [couloir, cycles joués, { cycle: couloir où il s'invite }] ; un invité retrouve l'autre
  // tête d'affiche en finale (moitiés opposées du tableau).
  C.POW = { glorius: 6300, enos: 5600, brillant: 4650, stockfish: 4450, grin: 4400, r_mittens: 4300, vinasko: 4200 }; C.CAP = 3300;
  C.LANE = { glorius: [0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]], enos: [1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], { 0: 0 }],
    brillant: [2, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], { 1: 1 }], stockfish: [3, [1, 2, 4, 5, 6, 7, 8, 10, 11]],
    grin: [4, [0, 2, 4, 6, 8, 10]], r_mittens: [5, [1, 3, 5, 7, 9]], vinasko: [5, [0, 4, 8, 10]] };
  C.power = (id) => C.POW[id] || Math.min(C.CAP, C.who(id).elo || 0);
  C.SHOW = new Set(["glorius", "enos", "brillant", "vinasko"]);               // ceux-là gagnent avec des parties spectaculaires (js/cup_stars.js)
  const NOBODY = { id: "?", name: "À venir", elo: 0, img: "" };
  C.who = (id) => { if (id === "me") return { id, name: (E.userName && E.userName()) || "Toi", elo: 0, img: "", me: true }; C.pool(); return BY[id] || NOBODY; };
  C.lanes = () => Math.max(1, Math.min(6, Math.floor(C.pool().length / C.N) - 1));

  // ------------------------------------------------------------------ ce que le joueur a fait
  // cup.mine = [{ key, slot, res: { tour: { w, s, e, ff } }, dl, out }] ; du plus récent au plus ancien, gardé 26 heures (le calendrier en dépend)
  const mines = () => { const l = E.settings.get("cup.mine", null); return Array.isArray(l) ? l : []; };
  let rev = 0;
  const saveMine = (l) => { const lim = C.now() - 26 * 3600e3; E.settings.set("cup.mine", l.filter((x) => +x.key.split("_")[1] > lim).slice(0, 60)); rev++; EP = {}; };
  const myOf = (key) => mines().find((x) => x.key === key) || null;

  // ------------------------------------------------------------------ calendrier
  let EP = {};                                                                // journées calculées (de 4 h à 4 h, temps universel)
  const build = (ep) => {
    if (EP[ep]) return EP[ep];
    const pool = C.pool(), ids0 = new Set(pool.map((b) => b.id)), L = C.lanes(), E0 = ep * DAY + 4 * 3600e3, gap = Math.round(C.P / L), M = mines(), list = [], all = []; let busy = [];
    for (let i = 0, s = E0; s < E0 + DAY; s = E0 + ++i * gap) all.push([s, i]);
    // passage d'une journée à l'autre : la dernière demi-heure et la première de la suivante puisent dans deux moitiés différentes (jamais le même participant des deux côtés)
    for (const [s, i] of all) {
      busy = busy.filter((b) => b.end() > s);
      const taken = new Set(busy.flatMap((b) => b.ids)), r = rng("t" + s), edge = s < E0 + C.P || s >= E0 + DAY - C.P, free = pool.filter((b) => !taken.has(b.id) && (!edge || (hash(b.id) & 1) === (ep & 1)));
      const c = Math.floor(s / C.P) % 12, ln = i % L, st = Object.keys(C.LANE).filter((id) => { const [l, on, g] = C.LANE[id]; return ids0.has(id) && !taken.has(id) && ((l % L === ln && on.includes(c)) || (g && g[c] != null && g[c] % L === ln)); });
      const ids = shuffle(free.filter((b) => !C.LANE[b.id]).map((b) => b.id), r).slice(0, C.N - st.length);
      st.forEach((id, j) => ids.splice(j * 8 + Math.floor(r() * 8), 0, id));
      if (ids.length < C.N) continue;
      const th = C.THEMES[i % C.THEMES.length], key = th.id + "_" + s, my = M.find((x) => x.key === key);
      const t = { key, th, t: s, i, ids, name: th.l[(Math.floor(i / C.THEMES.length) + ep) % th.l.length], m: {} };
      t.p = ids.slice(); if (my) t.p[my.slot] = "me";
      busy.push({ ids, end: () => over(t) }); list.push(t);
    }
    return (EP[ep] = list);
  };
  const epoch = (now) => Math.floor((now - 4 * 3600e3) / DAY);
  C.get = (key) => { const s = +String(key).split("_")[1]; return build(epoch(s)).find((t) => t.key === key) || null; };

  // ------------------------------------------------------------------ une rencontre entre deux bots : vainqueur, partie et minutage, une fois pour toutes
  const DEC = (() => { const o = {}; "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split("").forEach((c, i) => (o[c] = i)); return o; })();
  const duel = (t, r, i, a, b) => {
    const k = `${r}.${i}.${a}.${b}`; if (t.m[k]) return t.m[k];
    const A = C.who(a), B = C.who(b), f = rng(t.key + k), winA = f() < 1 / (1 + Math.pow(10, (C.power(b) - C.power(a)) / 400)), G = E.cupGames, avg = (Math.min(A.elo, C.CAP) + Math.min(B.elo, C.CAP)) / 2;
    let ti = 0; G.elo.forEach((x, j) => { if (Math.abs(x - avg) < Math.abs(G.elo[ti] - avg)) ti = j; });
    // E.N.O.S., ETO, Vinymo & Nasko : partie spectaculaire (sacrifices brillants) contre un adversaire qui se défend très bien ; défense de niveau GM contre un fort joueur
    const S = E.cupStars && E.cupStars.g, star = S && S.length && C.SHOW.has(winA ? a : b), lo = C.who(winA ? b : a), sl = star ? S.filter((x) => x.t === (lo.elo >= 2400 || C.power(lo.id) > 3000 ? "gm" : "club")) : null, sp = star ? (sl.length ? sl : S)[Math.floor(f() * (sl.length || S.length))] : null;
    const raw = sp ? sp.raw : G.g[ti][Math.floor(f() * G.g[ti].length)], n = (raw.length - 2) / 3, w = raw[0], white = (w === "w") === winA ? a : b;
    const dur = Math.max(100e3, Math.min(C.MAX - 12e3, n * (2500 + f() * 1500))), late = 1000 + f() * 11e3, at = []; let sum = 0;
    for (let j = 0; j < n; j++) { sum += (0.22 - Math.log(1 - f() * 0.985)) * (j < 8 ? 0.35 : 1); at.push(sum); }
    return (t.m[k] = { a, b, r, i, w: winA ? a : b, white, black: white === a ? b : a, raw, n, win: w, mate: raw[1] === "m", br: sp ? sp.br : [], at: at.map((x) => late + (x / sum) * dur), len: late + dur });
  };
  /** coup n° j d'une partie : [départ, arrivée, chances des Blancs sur 63] */
  C.ply = (d, j) => [DEC[d.raw[2 + j * 3]], DEC[d.raw[3 + j * 3]], DEC[d.raw[4 + j * 3]]];

  // ------------------------------------------------------------------ l'arbre à une heure donnée
  /** -> { rounds: [[{ a, b, st: "wait" | "live" | "done", w, s, e, d, ms }]], starts, r, champ, end } ; ms = temps écoulé dans la partie */
  C.view = (t, now) => {
    const my = myOf(t.key), rounds = [], starts = [t.t]; let cur = t.p.slice(), champ = null;
    for (let r = 0; r < 4; r++) {
      const s = starts[r], mr = my && my.res[r], mine = cur.includes("me"), fin = mine ? (mr ? mr.e : Infinity) : 0, l = [], nx = [];
      // le joueur a fini avant les autres : leurs parties s'accélèrent pour qu'il n'attende pas
      let last = 0; const ds = []; for (let i = 0; i < cur.length; i += 2) { const a = cur[i], b = cur[i + 1], d = a && b && a !== "me" && b !== "me" ? duel(t, r, i / 2, a, b) : null; ds.push(d); if (d) last = Math.max(last, d.len); }
      const go = mine && mr && mr.w && fin < s + last ? Math.max(1, (s + last - fin) / 55e3) : 1, run = (x) => (x > fin && go > 1 ? fin - s + (x - fin) * go : x - s), real = (v) => (go > 1 && s + v > fin ? fin + (s + v - fin) / go : s + v);
      ds.forEach((d, i) => {
        const a = cur[i * 2], b = cur[i * 2 + 1];
        if (d) { const ms = run(now), e = real(d.len), st = now < s ? "wait" : ms >= d.len ? "done" : "live"; l.push({ a, b, r, i, s, e, d, ms, st, w: st === "done" ? d.w : null }); nx.push(d.w); }
        else { const opp = a === "me" ? b : a, done = !!mr && now >= mr.e, w = mr ? (mr.w ? "me" : opp) : null; l.push({ a, b, r, i, s, e: mr ? mr.e : null, me: true, st: now < s ? "wait" : done ? "done" : "live", w: done ? w : null }); nx.push(w); }
      });
      rounds.push(l);
      const end = mine ? (mr ? (mr.w ? mr.e + 75e3 : Math.max(s + C.W, mr.e + 45e3)) : Infinity) : s + C.W;
      starts.push(end); cur = nx;
      if (r === 3) champ = l[0];
      if (end === Infinity) { for (let q = r + 1, n = cur.length / 2; q < 4; q++, n /= 2) rounds.push(Array.from({ length: n }, (_, i) => ({ a: q === r + 1 ? known(l[i * 2]) : null, b: q === r + 1 ? known(l[i * 2 + 1]) : null, r: q, i, st: "wait", w: null }))); break; }
      cur = cur.slice();
    }
    // les joueurs d'un tour ne sont connus que quand leur partie précédente est finie
    for (let r = 1; r < 4; r++) rounds[r].forEach((m, i) => { m.a = known(rounds[r - 1][i * 2]); m.b = known(rounds[r - 1][i * 2 + 1]); });
    let r = 0; while (r < 3 && starts[r + 1] <= now) r++;
    const F = rounds[3][0], fin = F.e || null;
    return { rounds, starts, r, champ: champ && F.st === "done" ? F.w : null, final: fin, started: now >= t.t, my };
  };
  const known = (m) => (m && m.st === "done" ? m.w : null);
  /** fin réelle du tournoi (Infinity tant que le joueur n'a pas fini) : ses participants sont occupés jusque-là */
  function over(t) { const my = myOf(t.key); if (!my) return t.t + 3 * C.W + C.MAX + 20e3; const v = C.view(t, 9e15), e = v.final; return e == null ? Infinity : e + 20e3; }
  C.over = over;

  // ------------------------------------------------------------------ ce qui se passe maintenant
  C.at = (now) => {
    const ep = epoch(now), l = [...build(ep - 1), ...build(ep), ...build(ep + 1)], live = [], soon = [], done = [];
    for (const t of l) { if (t.t > now) { if (t.t < now + 45 * MIN) soon.push(t); continue; } if (t.t < now - 5 * 3600e3) continue; const e = over(t); if (e > now) live.push(t); else done.push(t); }
    done.reverse(); return { live, soon: soon.slice(0, 5), done };
  };
  /** inscrits d'un tournoi à venir : ils arrivent peu à peu, dès qu'ils sont libres */
  C.entrants = (t, now) => {
    const my = myOf(t.key), near = C.at(now).live, r = rng("i" + t.key);
    return t.p.filter((id) => { const lead = 15e3 + r() * 20 * MIN; if (id === "me") return !!my; const b = near.find((x) => x.ids.includes(id)); return now >= Math.max(t.t - lead, b ? Math.min(t.t - 5000, over(b)) : 0); });
  };
  /** fil d'actualité : parties finies récemment, de la plus récente à la plus ancienne */
  C.feed = (now, n) => {
    const a = C.at(now), o = []; [...a.live, ...a.done.slice(0, 4)].forEach((t) => C.view(t, now).rounds.forEach((l) => l.forEach((m) => { if (m.st === "done" && m.e > now - 40 * MIN) o.push({ t, m, e: m.e, r: m.r, w: m.w, l: m.w === m.a ? m.b : m.a }); })));
    return o.sort((x, y) => y.e - x.e).slice(0, n || 12);
  };
  /** titres des dernières 24 heures : [[id, titres, finales perdues]] (mis en cache une minute) */
  let CI = null;
  C.circuit = (now) => {
    if (CI && CI.rev === rev && now >= CI.t && now - CI.t < 60e3) return CI.l;
    const o = {}; [...build(epoch(now) - 1), ...build(epoch(now))].forEach((t) => { if (t.t < now - DAY || over(t) > now) return; const v = C.view(t, now), F = v.rounds[3][0]; if (!F.w) return; (o[F.w] = o[F.w] || [0, 0])[0]++; const l = F.w === F.a ? F.b : F.a; (o[l] = o[l] || [0, 0])[1]++; });
    const l = Object.entries(o).map(([id, x]) => [id, x[0], x[1]]).sort((a, b) => b[1] - a[1] || b[2] - a[2] || C.power(b[0]) - C.power(a[0]));
    CI = { t: now, rev, l }; return l;
  };

  // ------------------------------------------------------------------ le joueur
  /** tournoi où il est encore en lice -> { my, t, v, m (sa partie), r } */
  C.mine = (now) => {
    now = now || C.now(); const my = mines().find((x) => !x.out); if (!my) return null; const t = C.get(my.key); if (!t) return null;
    const v = C.view(t, now), r = Object.keys(my.res).length; if (r > 3) return null;
    const m = v.rounds[r].find((x) => x.a === "me" || x.b === "me") || null;
    return { my, t, v, r, m, ready: !!m && v.starts[r] <= now, start: v.starts[r], limit: Math.max(v.starts[r] + C.WAIT, my.dl || 0) };
  };
  C.join = (key) => {
    const t = C.get(key), now = C.now(); if (!t || t.t <= now) return "les inscriptions sont closes"; if (mines().some((x) => !x.out)) return "tu es déjà inscrit à un tournoi";
    const taken = C.entrants(t, now), r = rng("s" + now), fr = t.p.map((_, i) => i).filter((i) => !taken.includes(t.p[i])), l = fr.length ? fr : t.p.map((_, i) => i);      // il prend une place encore libre
    saveMine([{ key, slot: l[Math.floor(r() * l.length)], res: {} }, ...mines()]); return "";
  };
  C.leave = () => { const now = C.now(), l = mines(), x = l.find((y) => !y.out); if (!x) return false; if (+x.key.split("_")[1] > now) { saveMine(l.filter((y) => y !== x)); return true; } return false; };
  const settle = (w, e, ff) => {
    const l = mines(), x = l.find((y) => !y.out); if (!x) return null; const r = Object.keys(x.res).length, t = C.get(x.key), z = C.mine(e), m = z && z.m, opp = m ? (m.a === "me" ? m.b : m.a) : null;
    x.res[r] = { w, e, ff: ff ? 1 : 0, opp }; delete x.dl; let prize = 0; const champ = w && r === 3;
    if (w) { prize = C.PRIZE[r]; if (E.eco) E.eco.add(prize, champ ? "Titre : " + t.name : "Qualification : " + t.name); }
    if (!w || champ) { x.out = 1; const h = E.settings.get("cup.hist", null) || []; h.unshift({ t: e, th: t.th.id, n: t.name, r: champ ? 4 : r, opp }); E.settings.set("cup.hist", h.slice(0, 60)); }
    saveMine(l); E.settings.set("cup.live", null); return { cup: t.key, r, w, champ, prize, ff: !!ff, opp };
  };
  C.begin = (o) => E.settings.set("cup.live", { key: o.cup, id: o.id, name: o.name, elo: o.elo, n: 0 });
  C.touch = () => { const x = E.settings.get("cup.live", null); if (x && !x.n) { x.n = 1; E.settings.set("cup.live", x); } };
  C.forfeit = () => { const x = E.settings.get("cup.live", null); if (!x) return null; E.settings.set("cup.live", null); if (!x.n) return null; const z = settle(false, C.now()); return z && Object.assign(z, { name: x.name }); };
  /** résultat d'une partie du joueur ; nulle = on rejoue, couleurs inversées */
  C.record = (res) => {
    if (res !== "draw") return settle(res === "win", C.now()); const l = mines(), x = l.find((y) => !y.out); if (!x) return null;
    x.dl = C.now() + C.WAIT; x.col = x.col === "w" ? "b" : "w"; saveMine(l); E.settings.set("cup.live", null); return { cup: x.key, again: true };
  };
  C.setCol = (c) => { const l = mines(), x = l.find((y) => !y.out); if (x) { x.col = c; saveMine(l); } };
  /** le joueur n'est pas venu : forfait (appelé régulièrement) */
  C.tick = () => { const z = C.mine(); if (!z || !z.ready || E.settings.get("cup.live", null) || C.now() < z.limit) return null; return settle(false, z.limit, true); };
  C.hist = () => E.settings.get("cup.hist", null) || [];
  C.busy = () => mines().some((x) => !x.out);
})();
