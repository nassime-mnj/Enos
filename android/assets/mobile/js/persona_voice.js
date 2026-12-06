"use strict";
// VOIX DU ROSTER PRINCIPAL : fichiers PRÉENREGISTRÉS (ElevenLabs, fournis par le propriétaire), un par identifiant stable de réplique (« grin.sac.2 », voir js/persona_bots.js).
// Aucun appel réseau ni payant pendant une partie : chaque voix est un script base64 chargé à la demande (la CSP de l'appli interdit fetch) :
//   audio/voice/persona/<bot>/<identifiant>.js  →  window.ENOS_PV["<identifiant>"] = "data:audio/mpeg;base64,…"
// INDEX (js/persona_voice_index.js, réécrit par android/tools/persona_voice.py) : identifiant -> empreinte du texte enregistré. Si la réplique a changé depuis
// l'enregistrement, l'empreinte ne correspond plus et la voix n'est pas jouée (le texte reste affiché) : jamais une voix qui dit autre chose que la bulle.
window.ENOS_PERSONA_VOICE = window.ENOS_PERSONA_VOICE || {};
(() => {
  const E = window.ENOS, IDX = () => window.ENOS_PERSONA_VOICE, cache = {};
  let cur = null;
  const load = (id) => cache[id] || (cache[id] = new Promise((res) => {
    window.ENOS_PV = window.ENOS_PV || {};
    if (window.ENOS_PV[id]) return res(window.ENOS_PV[id]);
    const s = document.createElement("script"), bot = id.split(".")[0];
    s.src = "audio/voice/persona/" + bot + "/" + id + ".js";
    s.onload = () => res(window.ENOS_PV[id] || ""); s.onerror = () => { delete cache[id]; res(""); };
    document.head.appendChild(s);
  }));
  /** empreinte FNV-1a 32 bits sur les unités UTF-16 du texte (même calcul dans persona_voice.py) */
  const print = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  // pendant qu'un bot parle, la musique de la partie s'efface (E.musicDuck, js/m_defis.js)
  const duck = (a) => { if (E.musicDuck) E.musicDuck(true); const up = () => { if (cur === a || !cur || cur.paused || cur.ended) { if (E.musicDuck) E.musicDuck(false); } }; a.addEventListener("ended", up); a.addEventListener("pause", up); a.addEventListener("error", up); };
  const ok = (id, text) => !!IDX()[id] && (text == null || IDX()[id] === print(text));
  E.personaVoice = {
    print,
    has: (id, text) => ok(id, text),
    /** joue la voix de la réplique `id` (si elle existe et correspond encore au texte `text`) au volume `vol` ; coupe la précédente */
    async play(id, vol, text) {
      if (!ok(id, text)) return false;
      const src = await load(id);
      if (!src) return false;
      try { if (cur) cur.pause(); cur = new Audio(src); cur.volume = Math.max(0, Math.min(1, vol == null ? 0.8 : vol)); duck(cur); await cur.play(); return true; } catch (e) { return false; }
    },
    /** comme play, mais résout À LA FIN de la voix (true) ; false si aucune voix n'a été jouée */
    async sayWait(id, vol, text) {
      if (!ok(id, text)) return false;
      const src = await load(id);
      if (!src) return false;
      return new Promise((res) => {
        try {
          if (cur) cur.pause(); const a = (cur = new Audio(src)); a.volume = Math.max(0, Math.min(1, vol == null ? 0.8 : vol)); duck(a);
          let done = false; const end = (v) => { if (!done) { done = true; clearTimeout(g); res(v); } }, g = setTimeout(() => end(true), 9000);
          a.onended = () => end(true); a.onerror = () => end(false); a.onpause = () => end(true);
          const p = a.play(); if (p && p.catch) p.catch(() => end(false));
        } catch (e) { res(false); }
      });
    },
    /** une réplique du roster est en train d'être dite */
    busy: () => !!(cur && !cur.paused && !cur.ended),
    stop() { if (cur) { try { cur.pause(); } catch (e) { /* déjà arrêtée */ } cur = null; } },
  };
})();
