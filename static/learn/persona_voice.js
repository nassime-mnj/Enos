"use strict";
// VOIX DU ROSTER PRINCIPAL : fichiers PRÉENREGISTRÉS (ElevenLabs, fournis par le propriétaire), un par identifiant stable de réplique (« grin.sac.2 », voir js/persona_bots.js).
// Aucun appel réseau ni payant pendant une partie : chaque voix est un script base64 chargé à la demande (la CSP de l'appli interdit fetch) :
//   audio/voice/persona/<bot>/<identifiant>.js  →  window.ENOS_PV["<identifiant>"] = "data:audio/mpeg;base64,…"
// INDEX : identifiants disponibles. Il est réécrit par android/tools/persona_voice.py (import des mp3 fournis, export de la liste à enregistrer). Vide tant qu'aucune voix n'est livrée.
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
  E.personaVoice = {
    has: (id) => !!IDX()[id],
    /** joue la voix de la réplique `id` (si elle existe) au volume `vol` ; coupe la précédente */
    async play(id, vol) {
      if (!IDX()[id]) return false;
      const src = await load(id);
      if (!src) return false;
      try { if (cur) cur.pause(); cur = new Audio(src); cur.volume = Math.max(0, Math.min(1, vol == null ? 0.8 : vol)); await cur.play(); return true; } catch (e) { return false; }
    },
    stop() { if (cur) { try { cur.pause(); } catch (e) { /* déjà arrêtée */ } cur = null; } },
  };
})();
