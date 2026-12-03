"use strict";
// RÉPLIQUES SITUATIONNELLES D'ETO ET D'E.N.O.S. DANS LES JEUX (hors échecs) — bulle + voix enregistrée.
// Un jeu signale un fait précis avec api.talk("gutter", { by: indexDuJoueur }) (js/games/core.js) ; si ETO ou E.N.O.S. est à la table, celui-ci réagit :
//   - le joueur humain a fait l'action  -> répliques « <jeu>.<fait>.you »  (ETO explique et corrige ; E.N.O.S. constate : « Regarde. Tu as fait ça. »)
//   - le bot qui parle a fait l'action   -> répliques « <jeu>.<fait>.me »
//   - un autre joueur a fait l'action    -> répliques « <jeu>.<fait>.other » (rares)
//   - l'action vise quelqu'un (info.to)   -> d'abord « <jeu>.<fait>.<rôle>.to_you » (le joueur la subit) ou « .to_me » (le bot qui parle la subit), sinon la clé du rôle
//   - fait sans auteur, ou réplique valable dans tous les cas -> « <jeu>.<fait> » ; « *.<fait>… » = valable pour tous les jeux (début, fin de partie).
// Textes : js/games/talk_lines.js (window.ENOS_GAME_LINES). Chaque texte est enregistré (ETO : voix « ETO », js/voice_eto_index.js ; E.N.O.S. : voix ENOS3,
// js/voice_review_index.js) : ne jamais y mettre de valeur variable. Le moteur espace les prises de parole et ne répète pas une phrase tant que la famille n'est pas épuisée.
(() => {
  const E = window.ENOS, T = (E.gtalk = { log: [], gap: 5200, same: 26000 });
  const L = () => window.ENOS_GAME_LINES || {}, SPEAK = ["eto", "enos"], NAME = { eto: "ETO", enos: "E.N.O.S." };
  let lastAt = 0, seen = {}, bags = {}, audio = null, box = null, hideT = 0, flip = 0, busyTo = 0, lateT = 0;
  const here = (id) => id !== "enos" || !(E.enosMem && E.enosMem.gone && E.enosMem.gone());      // E.N.O.S. parti (prise de conscience) : il ne dit rien
  // une clé vide = silence voulu (un bot éliminé ne commente pas sa propre sortie) ; `tgt` = qui subit l'action (« you » : le joueur, « me » : le bot qui parle), si le jeu le dit
  const keyFor = (bot, game, ev, role, tgt) => { const B = L()[bot] || {}; for (const k of [tgt ? game + "." + ev + "." + role + ".to_" + tgt : "", game + "." + ev + "." + role, game + "." + ev, "*." + ev + "." + role, "*." + ev]) if (k && B[k]) return B[k].length ? k : ""; return ""; };
  const pick = (bot, key) => {
    const all = L()[bot][key], id = bot + "|" + key; let bag = bags[id];
    if (!bag || !bag.length) { bag = all.map((_, i) => i); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    const i = bag.pop(); bags[id] = bag; return all[i];
  };
  const soundOn = () => E.settings.get("games.voice", true) && (!E.gsfx || E.gsfx.enabled());
  T.stop = () => { clearTimeout(hideT); clearTimeout(lateT); busyTo = 0; try { if (audio) audio.pause(); } catch (e) { /* rien */ } audio = null; if (box) { box.remove(); box = null; } lastAt = 0; seen = {}; };
  const hide = (b) => { if (!b) return; b.classList.remove("on"); setTimeout(() => { b.remove(); if (box === b) box = null; }, 320); };
  /** affiche la bulle et dit la phrase ; résout quand la voix est lancée (ou absente) */
  T.say = async (bot, text, stage) => {
    clearTimeout(hideT); try { if (audio) audio.pause(); } catch (e) { /* rien */ } audio = null; if (box) box.remove();
    const b = (box = document.createElement("div")); b.className = "gt-say " + bot; b.setAttribute("aria-live", "polite");
    const img = E.botPick ? E.botPick.img(bot) : "";
    b.innerHTML = `${img ? `<img src="${E.esc(img)}" alt="">` : ""}<div><b>${NAME[bot] || bot}</b><p>${E.esc(text)}</p></div>`;
    (stage || document.body).appendChild(b); requestAnimationFrame(() => b.classList.add("on"));
    let ms = Math.max(2400, text.length * 72);
    hideT = setTimeout(() => hide(b), ms + 400); busyTo = Date.now() + (soundOn() ? ms : 1600);
    if (!soundOn() || !E.botVoice) return false;
    const name = E.botVoice.name(bot, text); if (!name) return false;
    try {
      const url = await E.botVoice.url(name, bot); if (box !== b) return false;
      const a = (audio = new Audio(url)); a.volume = 1;
      a.onloadedmetadata = () => { if (box === b && isFinite(a.duration)) { clearTimeout(hideT); hideT = setTimeout(() => hide(b), a.duration * 1000 + 700); busyTo = Date.now() + a.duration * 1000; } };
      const p = a.play(); if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { return false; }
  };
  /** appelé par api.talk : choisit qui parle et quoi ; false si personne ne dit rien */
  T.event = (game, ev, info, setup, stage) => {
    if (!E.settings.get("games.talk", true)) return false;
    const P = (setup && setup.players) || [], by = info.by == null ? null : +info.by, to = info.to == null ? null : +info.to, now = Date.now(), major = !!info.final || ev === "start";
    const cands = [];
    P.forEach((p, i) => {
      if (p.human || !SPEAK.includes(p.bot) || !here(p.bot)) return;
      const role = by == null ? "any" : by === i ? "me" : P[by] && P[by].human ? "you" : "other", tgt = to == null || to === by ? "" : to === i ? "me" : P[to] && P[to].human ? "you" : "", key = keyFor(p.bot, game, ev, role, tgt);
      if (key) cands.push({ bot: p.bot, i, role, key });
    });
    if (!cands.length) return false;
    // la réplique de fin n'interrompt pas la phrase en cours (« tu n'as plus de jetons », puis la fin de partie) : elle attend qu'il ait fini
    if (info.final && !info.late && now < busyTo) { clearTimeout(lateT); lateT = setTimeout(() => T.event(game, ev, Object.assign({}, info, { late: true }), setup, stage), Math.min(9000, busyTo - now + 350)); return true; }
    if (info.decisive && !major) return false;                                            // l'action qui termine la partie : la réplique de fin arrive juste après, il ne se coupe pas lui-même
    if (!major) {
      if (now - lastAt < T.gap) return false;                                             // il ne coupe pas sa propre phrase
      const k = game + "." + ev; if (seen[k] && now - seen[k] < T.same && Math.random() < 0.6) return false;   // le même fait deux fois de suite : il ne le redit pas toujours
    }
    let c = cands.find((x) => x.role === "me") && cands.find((x) => x.role === "other") ? cands.find((x) => x.role === "me") : cands[flip++ % cands.length];
    if (c.role === "me" && !major && Math.random() < 0.3) return false;                    // il ne commente pas chacun de ses propres coups
    lastAt = now; seen[game + "." + ev] = now;
    const text = pick(c.bot, c.key); T.log.push({ game, ev, bot: c.bot, role: c.role, key: c.key, text, t: now }); if (T.log.length > 80) T.log.shift();
    T.say(c.bot, text, stage);
    return true;
  };
})();
