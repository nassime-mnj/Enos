"use strict";
// Code Academy sur téléphone : ouvre la page academy/ (copie de static/academy, voir sync_academy.py) en plein écran dans une iframe.
// Les cours, animations, quiz et la compilation animée marchent hors ligne ; JS s'exécute dans un Worker sur le téléphone ;
// Python, C, C++, Java et Shell passent par le serveur cloud (même bac à sable que CodeLab : Modules → Cloud pour se connecter).
(() => {
  const E = window.ENOS, A = (E.academy = E.academy || {});
  const SERVER = { python: "python", c: "c", cpp: "cpp", java: "java", shell: "shell", sql: "sql" };
  let box = null;
  A.online = () => !!(E.cloud && E.cloud.loggedIn && E.cloud.loggedIn());
  A.run = async (lang, code, stdin) => {
    if (!SERVER[lang]) return { ok: false, phase: "setup", stdout: "", stderr: "Langage non pris en charge sur téléphone.", missing: true };
    if (!A.online()) return { ok: false, phase: "setup", stdout: "", stderr: "Ce langage s'exécute sur le serveur Dual Pulse.\nConnecte-toi : Modules → Cloud, puis relance.", missing: true };
    try {
      const r = await E.cloud.req("/codelab/run", { method: "POST", body: { language: SERVER[lang], code, stdin: stdin || "" } });
      const j = r.json || {};
      if (r.status === 200) return { ok: j.ok !== false && !j.timed_out, phase: j.phase || "run", stdout: j.stdout || "", stderr: j.stderr || "", ms: j.duration_ms, timeout: !!j.timed_out, code: j.exit_code };
      const why = { 401: "Session cloud expirée : reconnecte-toi.", 429: j.detail || "Trop d'exécutions : attends quelques secondes.", 503: j.detail || "Le bac à sable du serveur n'est pas disponible." }[r.status];
      return { ok: false, phase: "run", stdout: "", stderr: why || (typeof j.detail === "string" ? j.detail : "Erreur " + r.status) };
    } catch (e) { return { ok: false, phase: "run", stdout: "", stderr: "Serveur injoignable : " + e.message }; }
  };
  // ------------------------------------------------------------------ voix d'ETO pour les cours vidéo (academy/cours.js)
  // Une scène = un texte fixe : générée UNE fois avec la clé ElevenLabs du téléphone (voix « ETO » du compte du propriétaire, Eleven v4), puis gardée
  // dans IndexedDB ; la réécouter ne coûte plus rien. Le coffre « voix ETO » d'abord, celui d'E.N.O.S. sinon (souvent la même clé).
  A.ETO_VOICE = "UsaVnQZDm0zYZ33vl5mE";
  const hash = (s) => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };
  let dbP = null, good = null, dead = false;
  const pending = {};
  const db = () => dbP || (dbP = new Promise((res) => { try { const r = indexedDB.open("enos_cours_tts", 1); r.onupgradeneeded = () => r.result.createObjectStore("v"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const idb = async (mode, fn) => { const d = await db(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction("v", mode), q = fn(t.objectStore("v")); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (e) { res(null); } }); };
  const vaults = () => { const N = E.native; return N && N.fetch && N.vault ? ["eleven_eto", "eleven_enos"].filter((k) => N.vault.has(k)) : []; };
  A.ttsReady = () => !dead && vaults().length > 0;
  A.ttsCount = async () => (await idb("readonly", (s) => s.count())) || 0;
  A.ttsClear = async () => idb("readwrite", (s) => s.clear());
  async function generate(text) {
    const mine = E.settings.get("voice_eto", "");
    const tries = [];
    vaults().forEach((v) => [A.ETO_VOICE, mine].filter((x, i, a) => x && a.indexOf(x) === i).forEach((id) => ["eleven_v4", "eleven_multilingual_v2"].forEach((model) => tries.push({ v, id, model }))));
    for (const t of good ? [good] : tries) {
      let r = null;
      try {
        r = await E.native.fetch({ provider: t.v, path: `/v1/text-to-speech/${encodeURIComponent(t.id)}?output_format=mp3_44100_64`, method: "POST", bin: true, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, model_id: t.model, language_code: "fr", voice_settings: { stability: 0.5, similarity_boost: 0.8 } }) });
      } catch (e) { return null; }                                                 // pas de réseau : on réessaiera à la prochaine scène
      if (r.status === 200 && r.bytes && r.bytes.length > 500) { good = t; return r.bytes; }
      if (r.status === 401 || r.status === 402 || r.status === 429) {              // clé refusée, crédits épuisés ou trop de demandes : inutile d'insister
        if (r.status !== 429) { dead = true; if (E.ui) E.ui.toast("ElevenLabs : clé refusée ou crédits épuisés. Les cours continuent avec les sous-titres.", "warn"); }
        return null;
      }
    }
    good = null; return null;
  }
  /** octets mp3 de ce texte dit par ETO (cache d'abord), ou null */
  A.tts = (text) => {
    const k = hash("cours1:" + text);
    return pending[k] || (pending[k] = (async () => {
      try { const hit = await idb("readonly", (s) => s.get(k)); if (hit) return hit; if (!A.ttsReady()) return null; const b = await generate(text); if (b) await idb("readwrite", (s) => s.put(b, k)); return b; }
      finally { delete pending[k]; }
    })());
  };

  // voix du système Android (secours : pas de clé, crédits épuisés, ou une scène qui n'a pas pu être générée)
  A.sysOk = () => !!(E.native && E.native.tts && E.native.tts.ok());
  A.sysSpeak = (text, rate) => (A.sysOk() ? E.native.tts.speak(text, rate) : Promise.resolve(false));
  A.sysStop = () => { if (E.native && E.native.tts) E.native.tts.stop(); };
  A.close = () => { if (box) { box.remove(); box = null; } };
  A.open = (hash) => {
    if (box) return;
    box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b0d10;padding-top:env(safe-area-inset-top,0)";
    const f = document.createElement("iframe");
    f.src = "academy/index.html" + (typeof hash === "string" ? hash : ""); f.title = "Code Academy"; f.style.cssText = "width:100%;height:100%;border:0";
    box.append(f); document.body.append(box);
  };
  A.back = () => { if (!box) return false; A.close(); return true; };       // bouton retour d'Android (voir ui.js)
  window.addEventListener("message", (e) => { if (box && e.data && e.data.enos === "learn-close" && box.contains && e.source === box.querySelector("iframe").contentWindow) A.close(); });
  E.suite.register({
    id: "academy", group: "dev", title: "Code Academy", sub: "Cours animés Python · C · C++ · Java · JS · Shell · SQL",
    icon: '<path d="M16 18l6-6-6-6"/><path d="M8 6l-6 6 6 6"/><path d="M14 4l-4 16"/>',
    build(el) {
      el.innerHTML = `<div class="card"><h3>Code Academy</h3><p class="muted">79 chapitres courts pour devenir expert : le code s'exécute pas à pas avec la mémoire animée, la compilation est expliquée en direct, puis des exercices corrigés automatiquement. JavaScript tourne sur le téléphone ; les autres langages utilisent le serveur cloud.</p><button class="btn" id="ac-go">Ouvrir Code Academy</button></div>`;
      el.querySelector("#ac-go").onclick = () => A.open();
    },
    onShow() { A.open(); },
  });
  E.suite.register({
    id: "cours_c", group: "dev", title: "Cours vidéo · Exam de C", sub: "15 vidéos courtes d'ETO : les notions qui tombent",
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
    build(el) {
      el.innerHTML = `<div class="card"><h3>Cours vidéo · Exam de C</h3><p class="muted">Pointeurs, chaînes, conversions, mémoire, bits, récursion, tris, listes, arbres, fichiers, pointeurs de fonction, shell, Makefile, style : une notion par vidéo, 2 à 3 minutes, expliquée par ETO avec sa voix. Chaque scène est générée une fois avec ta clé ElevenLabs puis gardée sur le téléphone.</p><button class="btn" id="cc-go">Ouvrir les cours vidéo</button><p class="muted" id="cc-n"></p><button class="mini" id="cc-clr">Effacer les voix gardées</button></div>`;
      const n = () => A.ttsCount().then((c) => { el.querySelector("#cc-n").textContent = c ? c + " scène(s) déjà gardée(s) sur ce téléphone." : "Aucune voix gardée pour l'instant."; });
      el.querySelector("#cc-go").onclick = () => A.open("#cours");
      el.querySelector("#cc-clr").onclick = () => A.ttsClear().then(n);
      n();
    },
    onShow() { A.open("#cours"); },
  });
})();
