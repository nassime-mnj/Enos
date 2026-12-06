"use strict";
// RENCONTRES ENTRE BOTS À L'ORAL : quand les deux combattants ont une voix ElevenLabs (E.N.O.S., ETO, G.R.I.N., T.I.T.A.N., E.C.H.O., Mittens, Vinymo & Nasko),
// leur échange de début de partie (js/bot_meet.js) est dit, réplique après réplique : chacun attend la fin de la voix de l'autre.
// Enregistrements : android/tools/gen_meet_voice.py -> audio/voice/meet/<nom>.js (window.ENOS_MV[nom] = "data:audio/mpeg;base64,…"), chargés à la demande (CSP : pas de fetch).
// Index (js/meet_voice_index.js) : « bot|réplique affichée » -> [morceaux dans l'ordre] (Vinymo & Nasko : un morceau par orateur). Une réplique modifiée perd sa voix (index par texte exact).
(() => {
  const E = (window.ENOS = window.ENOS || {}), cache = {};
  const IDX = () => window.ENOS_MEET_VOICE || {};
  const key = (id) => String(id || "").replace(/^r_/, "");
  const load = (n) => cache[n] || (cache[n] = new Promise((res) => {
    window.ENOS_MV = window.ENOS_MV || {};
    if (window.ENOS_MV[n]) return res(window.ENOS_MV[n]);
    const s = document.createElement("script");
    s.src = (E.assetBase || "") + "audio/voice/meet/" + n + ".js";
    s.onload = () => res(window.ENOS_MV[n] || ""); s.onerror = () => { delete cache[n]; res(""); };
    document.head.appendChild(s);
  }));
  let cur = null, gen = 0, chain = Promise.resolve(), pending = 0;
  const names = (bot, text) => IDX()[key(bot) + "|" + text] || null;
  const on = () => !E.settings || E.settings.get("chess.botvoice", true);
  /** joue une source jusqu'au bout (résout true), ou false si elle n'a pas pu être jouée ; garde-fou de 12 s */
  const playOne = (src) => new Promise((res) => {
    try {
      const a = (cur = new Audio(src)); a.volume = 0.9;
      let done = false; const end = (v) => { if (!done) { done = true; clearTimeout(t); res(v); } }, t = setTimeout(() => end(true), 12000);
      a.onended = () => end(true); a.onerror = () => end(false); a.onpause = () => end(true);
      const p = a.play(); if (p && p.catch) p.catch(() => end(false));
    } catch (e) { res(false); }
  });
  // une réplique ordinaire d'un bot (bot_chat.js) ou du roster (persona_voice.js) est en cours
  const otherBusy = () => !!((E.botChat && E.botChat.voiceBusy && E.botChat.voiceBusy()) || (E.personaVoice && E.personaVoice.busy && E.personaVoice.busy()));
  async function sayNow(bot, text, g0) {
    const N = names(bot, text); if (!N || !on()) return false;
    const srcs = await Promise.all(N.map(load));
    for (let t = 0; t < 50 && otherBusy() && g0 === gen; t++) await E.sleep(100);
    let any = false;
    for (let i = 0; i < srcs.length; i++) {
      if (g0 !== gen) return false;
      if (!srcs[i]) continue;
      if (i) await E.sleep(160);                                          // Vinymo & Nasko : petit relais entre les deux voix
      any = (await playOne(srcs[i])) || any;
    }
    return any && g0 === gen;
  }
  E.meetVoice = {
    has: (bot, text) => !!names(bot, text),
    /** lines : [[idBot, texte], …] -> true si la scène entière est enregistrée et la voix des bots activée */
    ready: (lines) => on() && !!lines.length && lines.every(([b, t]) => !!names(b, t)),
    /** charge à l'avance les morceaux de la scène (la première réplique ne doit pas attendre) */
    preload: (lines) => Promise.all(lines.flatMap(([b, t]) => (names(b, t) || []).map(load))),
    /** une réplique de rencontre ou de rivalité est en train d'être dite (ou attend son tour) */
    busy: () => pending > 0 || !!(cur && !cur.paused && !cur.ended),
    /**
     * dit la réplique et résout À LA FIN de la voix ; false si rien n'a été joué ou si la scène a été coupée.
     * File d'attente unique : deux appels ne jouent JAMAIS en même temps (le second attend la fin du premier), et la voix attend
     * aussi qu'un bot ait fini sa réplique ordinaire (js/bot_chat.js, js/persona_voice.js ; 5 s au plus).
     */
    say(bot, text) {
      const g0 = gen; pending++;
      const p = chain.then(() => (g0 === gen ? sayNow(bot, text, g0) : false));
      chain = p.catch(() => false);
      return p.finally(() => { pending--; });
    },
    /** coupe la scène en cours (sortie de la partie, nouvelle partie) */
    stop() { gen++; chain = Promise.resolve(); if (cur) { try { cur.pause(); } catch (e) { /* déjà arrêtée */ } cur = null; } },
  };
})();
