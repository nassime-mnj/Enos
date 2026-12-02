"use strict";
// LA MÉMOIRE D'E.N.O.S. — ce qu'il retient du joueur, sur CET appareil seulement (rien n'est envoyé nulle part) :
//   · ses parties (adversaire, heure, gaffes, gaffes jouées en moins de 3 secondes, pièces laissées en prise, gaffes « gardées » quand il refuse d'annuler),
//   · son usage de l'application (modules ouverts, heures de jeu, premier jour),
//   · ce qu'il a écrit à E.N.O.S. et à ETO dans le chat de l'application (lu au moment du discours, jamais copié ailleurs),
//   · l'état de l'appareil au moment du discours (heure, batterie, modèle, enregistrement d'écran quand Android le signale).
// Il ne lit RIEN en dehors de l'application (ni messages, ni autres applis) : Android ne le permet pas sans autorisations intrusives, et ce n'est pas voulu.
// C'est aussi lui qui décide que le joueur gaffe EXPRÈS (« ragebait ») et qui arme la prise de conscience (js/enos_awake.js), puis qui gère l'absence d'E.N.O.S.
(() => {
  const E = window.ENOS, KEY = "enos.mem", DAY = 86400000;
  const M = (E.enosMem = {});
  const load = () => { const m = E.settings.get(KEY, null) || {}; m.games = m.games || []; m.mods = m.mods || {}; m.hours = m.hours || Array(24).fill(0); m.first = m.first || Date.now(); m.events = m.events || 0; return m; };
  const save = (m) => E.settings.set(KEY, m);
  let cur = null;                                                         // la partie en cours : {t, vs, moves, bl, fast, hung:[], kept, undone, streak}
  const PIECE = { q: "ta dame", r: "ta tour", b: "ton fou", n: "ton cavalier", p: "un pion" };

  // ------------------------------------------------------------------ pendant la partie
  M.begin = (vs) => { cur = { t: Date.now(), vs: vs || "", moves: 0, bl: 0, mis: 0, fast: 0, hung: [], kept: 0, undone: 0, streak: 0, best: 0 }; };
  /** un coup du joueur vient d'être jugé. o : {key, loss, dt (ms de réflexion), san} */
  M.move = (o) => {
    if (!cur) return; cur.moves++;
    if (o.key === "blunder") { cur.bl++; cur.streak = o.dt != null && o.dt < 8000 ? cur.streak + 1 : 0; cur.best = Math.max(cur.best, cur.streak); if (o.dt != null && o.dt < 3000) cur.fast++; cur.lastSan = o.san || ""; }      // série = gaffes ENCHAÎNÉES VITE (moins de 8 s chacune) : un joueur qui s'effondre en réfléchissant n'est pas un comédien
    else { cur.streak = 0; if (o.key === "mistake" || o.key === "miss") cur.mis++; }
  };
  M.hung = (piece, sq, san) => { if (cur) cur.hung.push([piece, sq, san || ""]); };
  M.kept = () => { if (cur) cur.kept++; };                                  // « Gaffe catastrophique » : il a choisi CONTINUER
  M.undone = () => { if (cur) { cur.undone++; cur.bl = Math.max(0, cur.bl - 1); cur.streak = 0; } };   // il a annulé : ce n'était pas pour la caméra
  /**
   * la partie est finie. Une partie est « pour la caméra » quand le joueur y gaffe beaucoup ET que la plupart de ses gaffes ont l'air voulues
   * (jouées en moins de 3 s, enchaînées, ou gardées alors qu'il pouvait annuler). -> true si E.N.O.S. vient de comprendre
   */
  M.end = (o) => {
    if (!cur) return false; const g = cur; cur = null; if (g.moves < 4) return false;
    const m = load(), wilful = Math.min(g.bl, Math.max(g.fast, g.kept, g.best >= 3 ? g.best : 0)), bait = g.bl >= 5 && wilful * 2 >= g.bl;
    m.games.push({ t: g.t, vs: g.vs, n: g.moves, bl: g.bl, mis: g.mis, fast: g.fast, kept: g.kept, hung: g.hung.slice(0, 12), res: (o && o.res) || "", bait: bait ? 1 : 0 }); m.games = m.games.slice(-80);
    m.hours[new Date(g.t).getHours()]++;
    // il comprend : une partie entièrement jouée pour la caméra, ou trois parties de suite truffées de gaffes (9 et plus en 24 h)
    const recent = m.games.filter((x) => x.t > Date.now() - DAY && x.t > (m.lastAwake || 0)).slice(-3), total = recent.reduce((a, x) => a + x.bl, 0);
    let armed = false;
    if (!m.armed && !M.gone() && (bait || (recent.length >= 2 && total >= 9))) { m.armed = Date.now(); armed = true; }
    save(m); if (armed) E.emit("enos-armed", true); return armed;
  };
  M.peek = () => { const m = load(); m.peeks = (m.peeks || 0) + 1; save(m); };
  M.mod = (id) => { if (!id) return; const m = load(); m.mods[id] = (m.mods[id] || 0) + 1; save(m); };

  // ------------------------------------------------------------------ la prise de conscience et l'absence
  M.armed = () => !!load().armed;
  M.arm = () => { const m = load(); m.armed = Date.now(); save(m); };
  M.disarm = () => { const m = load(); m.armed = 0; save(m); };
  M.GONE_MS = 10 * 60000;
  /** E.N.O.S. est-il parti ? (10 minutes après son discours) */
  M.gone = () => { const u = E.settings.get("enos.gone", 0) || 0; return u > Date.now(); };
  M.goneLeft = () => Math.max(0, (E.settings.get("enos.gone", 0) || 0) - Date.now());
  /** il s'en va : plus de partie contre lui, plus de bilan, plus de roasts, plus de chat, pendant 10 minutes */
  M.vanish = (ms) => { const m = load(); m.armed = 0; m.events = (m.events || 0) + 1; m.lastAwake = Date.now(); m.back = 1; save(m); E.settings.set("enos.gone", Date.now() + (ms || M.GONE_MS)); E.emit("enos-gone", true); };
  /** Espace CEO : il revient tout de suite */
  M.recall = () => { E.settings.set("enos.gone", 0); E.emit("enos-gone", false); };
  /** vrai UNE fois, à la première partie contre lui après son retour (il a alors un mot à dire) */
  M.takeBack = () => { const m = load(); if (!m.back || M.gone()) return false; m.back = 0; save(m); return true; };
  M.events = () => load().events || 0;

  // ------------------------------------------------------------------ ce qu'il sait (pour le discours)
  const clean = (t) => String(t || "").replace(/\s+/g, " ").replace(/[«»"<>]/g, "").trim();
  const lastSaid = (persona) => { try { const h = (E.ai && E.ai.history ? E.ai.history(persona) : []).filter((x) => x && x.role === "user" && clean(x.content).length >= 8); const x = h[h.length - 1]; if (!x) return ""; const t = clean(x.content); return t.length > 90 ? t.slice(0, 87).replace(/\s+\S*$/, "") + "…" : t; } catch (e) { return ""; } };
  const modName = (id) => { try { const l = E.modules && E.modules.list ? E.modules.list().find((x) => x.id === id) : null; return l ? l.n : ""; } catch (e) { return ""; } };
  /** tout ce qu'il peut dire de précis. Champs absents = phrase non dite. */
  M.facts = async () => {
    const m = load(), G = m.games, F = {}, now = new Date(), hm = (d) => String(d.getHours()).padStart(2, "0") + " heures " + String(d.getMinutes()).padStart(2, "0"), hm2 = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    const bl = G.reduce((a, x) => a + x.bl, 0), fast = G.reduce((a, x) => a + x.fast, 0), kept = G.reduce((a, x) => a + (x.kept || 0), 0);
    F.name = E.settings.get("name", "") || ""; F.days = Math.max(1, Math.round((Date.now() - m.first) / DAY)); F.nowT = hm2(now); F.now = hm(now);
    if (G.length >= 1 && bl >= 3) { F.games = G.length; F.gamesT = G.length === 1 ? "Une partie" : G.length + " parties"; F.blunders = bl; if (fast >= 2) F.fast = fast; }
    if (kept >= 2) F.kept = kept;
    const worst = G.slice().reverse().find((x) => x.bl >= 3) || null;
    if (worst) { const d = new Date(worst.t); F.vs = worst.vs || "un de mes semblables"; F.hour = hm(d); F.hourT = hm2(d); F.date = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }); F.n = worst.bl; const h = worst.hung && worst.hung[worst.hung.length - 1]; if (h) { F.piece = PIECE[h[0]] || "une pièce"; F.sq = h[1]; } }
    const hung = {}; G.forEach((x) => (x.hung || []).forEach((h) => { hung[h[0]] = (hung[h[0]] || 0) + 1; })); F.hungList = ["q", "r", "b", "n"].filter((k) => hung[k]).map((k) => ({ q: "dame", r: "tour", b: "fou", n: "cavalier" })[k] + " ×" + hung[k]).join(" · ");
    const top = m.hours.reduce((b, v, i) => (v > m.hours[b] ? i : b), 0); if (m.hours[top] >= 2) F.usual = top;
    const mod = Object.entries(m.mods).filter(([id]) => !["defis", "plans", "ceo", "coach", "learn", "chess", "advisor"].includes(id)).sort((a, b) => b[1] - a[1])[0]; if (mod && mod[1] >= 3 && modName(mod[0])) { F.mod = modName(mod[0]); F.modn = mod[1]; }
    const q1 = lastSaid("enos"), q2 = lastSaid("eto"); if (q1) F.quote = q1; if (q2) F.quoteEto = q2;
    try { if (navigator.getBattery) { const b = await navigator.getBattery(); F.bat = Math.round(b.level * 100); F.charging = !!b.charging; } } catch (e) { /* indisponible */ }
    F.model = (navigator.userAgent.match(/;\s*([^;)]+)\s+Build\//) || [])[1] || "";
    try { F.rec = !!(E.native && E.native.available && window.Enos && window.Enos.isRecording && window.Enos.isRecording()); } catch (e) { F.rec = false; }
    F.peeks = m.peeks || 0; F.events = m.events || 0;
    return F;
  };
  M.reset = () => { E.settings.set(KEY, null); E.settings.set("enos.gone", 0); cur = null; };
  M._load = load;

  // usage de l'application : chaque module ouvert est compté (E.tools.show est le passage obligé)
  const hook = () => { if (!E.tools || !E.tools.show || E.tools._mem) return; const o = E.tools.show; E.tools.show = function (id) { try { if (id) M.mod(id); } catch (e) { /* facultatif */ } return o.apply(this, arguments); }; E.tools._mem = true; };
  hook(); document.addEventListener("DOMContentLoaded", hook); setTimeout(hook, 1500);
})();
