"use strict";
// LA VOIX D'E.N.O.S. POUR LE BILAN ET SES ROASTS, ET SON APPARITION SUR LE CÔTÉ DE L'ÉCRAN.
//   E.enosVoice : choisit une phrase d'une catégorie (js/review_lines.js) sans se répéter tant que la catégorie n'est pas épuisée, et la DIT.
//     Trois réglages (Réglages › E.N.O.S., clé « review.voice ») :
//       « rec »  phrases enregistrées (défaut) : seules les phrases fixes déjà enregistrées sont dites — aucun coût ;
//       « live » en direct : une phrase sans enregistrement (l'explication d'un coup) est générée avec la clé ElevenLabs de l'application, puis GARDÉE
//                sur l'appareil (IndexedDB) : la même phrase n'est jamais générée deux fois ;
//       « off »  muet (le texte reste).
//   E.enosPeek.run : pendant une partie contre UN AUTRE bot, quand le joueur gaffe ou fait pat, E.N.O.S. glisse depuis le bord droit, regarde la case,
//     regarde le joueur, refait l'aller-retour, puis parle. Le jugement du coup n'est révélé qu'à ce moment-là (onReveal).
//     Contre G.R.I.N. (o.duo) : le clown part dans un fou rire, E.N.O.S. le regarde, puis roaste le joueur (roast_grin + roast de la gaffe).
//   COMPAGNON DES PARTIES (1.163, réglage « chess.host ») : « enos » (défaut) ou « eto ». Avec ETO, c'est lui qui donne le bilan et vient voir les gaffes,
//     avec SES phrases (js/eto_review_lines.js : le professeur qui constate, explique et donne la méthode) et SA voix enregistrée (audio/voice/eto) ;
//     pas de voix en direct pour lui. La prise de conscience (aw_*, rl_*, fx_*) reste à E.N.O.S.
(() => {
  const E = window.ENOS, esc = E.esc, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const V = (E.enosVoice = {});
  V.host = () => (E.settings.get("chess.host", "enos") === "eto" && window.ETO_REVIEW_LINES ? "eto" : "enos");
  V.hostName = () => (V.host() === "eto" ? "ETO" : "E.N.O.S.");
  const OWN = /^(aw|rl|fx)_/;                                          // la prise de conscience n'appartient qu'à E.N.O.S.
  const whoOf = (cat) => (OWN.test(cat || "") ? "enos" : V.host());
  const LINES = (who) => (who === "eto" ? window.ETO_REVIEW_LINES || {} : Object.assign({}, window.ENOS_REVIEW_LINES, window.ENOS_AWAKE_LINES));      // bilan / roasts + prise de conscience (aw_*)
  V.mode = () => { const m = E.settings.get("review.voice", "rec"); return m === "live" || m === "off" ? m : "rec"; };
  const gone = () => V.host() === "enos" && !!(E.enosMem && E.enosMem.gone());       // E.N.O.S. s'est retiré (js/enos_memory.js) : plus de voix, plus de roast, plus d'apparition (ETO, lui, reste)
  V.roast = () => !gone() && E.settings.get("review.roast", true) !== false;
  V.peekOn = () => !gone() && E.settings.get("review.peek", true) !== false;

  /** une phrase de la catégorie, sans répétition : chaque catégorie a son sac, vidé puis rebattu (gardé d'une partie à l'autre) */
  V.pick = (cat) => {
    const who = whoOf(cat), all = LINES(who)[cat] || []; if (!all.length) return "";
    const BK = who === "eto" ? "review.bags_eto" : "review.bags", bags = E.settings.get(BK, {}) || {}; let bag = (bags[cat] || []).filter((i) => i < all.length);
    if (!bag.length) { bag = all.map((_, i) => i); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      const last = (bags._last || {})[cat]; if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]]; }      // sac rebattu : jamais la même phrase deux fois de suite
    const i = bag.pop(); bags[cat] = bag; (bags._last = bags._last || {})[cat] = i; E.settings.set(BK, bags); return all[i];
  };

  // ------------------------------------------------------------------ cache des phrases générées en direct (une phrase = une génération, pour toujours)
  const hash = (s) => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };
  let dbP = null;
  const db = () => dbP || (dbP = new Promise((res) => { try { const r = indexedDB.open("enos_tts", 1); r.onupgradeneeded = () => r.result.createObjectStore("v"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const idb = async (mode, fn) => { const d = await db(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction("v", mode), q = fn(t.objectStore("v")); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (e) { res(null); } }); };
  V.cacheCount = async () => (await idb("readonly", (s) => s.count())) || 0;
  V.cacheClear = async () => idb("readwrite", (s) => s.clear());
  async function liveBytes(text) {
    const k = hash(text), hit = await idb("readonly", (s) => s.get(k)); if (hit) return hit;
    const N = E.native, id = E.settings.get("voice_enos", ""); if (!N || !N.fetch || !N.vault || !N.vault.has("eleven_enos") || !id) return null;
    const P = (E.ai && E.ai.PERSONAS && E.ai.PERSONAS.enos) || { model: "eleven_multilingual_v2", voice: { stability: 0.5, similarity_boost: 0.75, style: 0.2, speed: 1.05 } };
    const r = await N.fetch({ provider: "eleven_enos", path: `/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_64`, method: "POST", bin: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 400), model_id: P.model, voice_settings: P.voice }) });
    if (r.status !== 200 || !r.bytes || r.bytes.length < 500) { if ((r.status === 401 || r.status === 402) && E.ui) E.ui.toast("ElevenLabs : clé refusée ou crédits épuisés. Voix en direct coupée.", "warn"); return null; }
    await idb("readwrite", (s) => s.put(r.bytes, k)); return r.bytes;
  }

  /** URL d'une phrase PERSONNELLE dite en direct (prise de conscience) : Eleven v4, ton posé ; générée une fois puis gardée sur l'appareil. "" si pas de clé / voix muette */
  V.AWAKE_VOICE = "nCQJzhnDPBm0DdcTcHzj";                                    // « ENOS3 » sur le compte ElevenLabs du propriétaire
  V.liveUrl = async (text) => {
    if (!text || V.mode() === "off") return ""; const k = hash("aw5:" + text), hit = await idb("readonly", (s) => s.get(k));
    let bytes = hit || null;
    if (!bytes) {
      const N = E.native; if (!N || !N.fetch || !N.vault || !N.vault.has("eleven_enos")) return "";
      // la voix du discours : ENOS3 (retouche d'ENOS2 à l'accent français natif, celle des paragraphes enregistrés) ; si le compte de la clé ne l'a pas, la voix choisie dans les réglages
      for (const id of [V.AWAKE_VOICE, E.settings.get("voice_enos", "")].filter((x, i, a) => x && a.indexOf(x) === i)) {
        try { const r = await N.fetch({ provider: "eleven_enos", path: `/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_64`, method: "POST", bin: true, headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: "[calm, slow, low voice] " + text.slice(0, 400), model_id: "eleven_v4", language_code: "fr", voice_settings: { stability: 0.5, similarity_boost: 0.8 } }) });
          if (r.status === 200 && r.bytes && r.bytes.length > 500) { bytes = r.bytes; await idb("readwrite", (s) => s.put(bytes, k)); break; } } catch (e) { bytes = null; }
      }
      if (!bytes) bytes = await liveBytes(text).catch(() => null);                                 // modèle v4 refusé : le modèle habituel de la voix
    }
    return bytes ? URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" })) : "";
  };

  // ------------------------------------------------------------------ dire une phrase (une seule voix à la fois ; résout quand elle est finie)
  let audio = null, turn = 0;
  V.stop = () => { turn++; if (audio) { try { audio.pause(); } catch (e) { /* déjà arrêté */ } audio = null; } };
  /** dit `text`. o.live : autorise la génération en direct si la phrase n'est pas enregistrée. -> true si un son a été joué */
  V.say = async (text, o) => {
    if (!text || V.mode() === "off") return false; const my = ++turn; if (audio) { try { audio.pause(); } catch (e) { /* rien */ } audio = null; }
    let url = "", tmp = false; const who = (o && o.who) || V.host();
    try {
      const name = E.botVoice && E.botVoice.name(who, text);
      if (name) url = await E.botVoice.url(name, who);
      else if (who === "enos" && o && o.live && V.mode() === "live") { const b = await liveBytes(text); if (b) { url = URL.createObjectURL(new Blob([b], { type: "audio/mpeg" })); tmp = true; } }
    } catch (e) { url = ""; }
    if (!url || my !== turn) return false;
    return new Promise((res) => {
      const a = (audio = new Audio(url)); let done = false; const end = (ok) => { if (done) return; done = true; if (tmp) setTimeout(() => URL.revokeObjectURL(url), 500); if (audio === a) audio = null; if (E.musicDuck && !audio) E.musicDuck(false); res(ok); };
      if (E.musicDuck) E.musicDuck(true);                                                     // la musique de la partie s'efface sous sa voix
      a.onended = () => end(true); a.onerror = () => end(false); a.volume = 1;
      const guard = setTimeout(() => end(true), 900 + text.length * 95); a.addEventListener("ended", () => clearTimeout(guard));
      const pr = a.play(); if (pr && pr.catch) pr.catch(() => { clearTimeout(guard); end(false); });
      const chk = setInterval(() => { if (my !== turn) { clearInterval(chk); clearTimeout(guard); end(false); } else if (done) clearInterval(chk); }, 120);
    });
  };
  /** catégorie du roast pour une gaffe : kind = hang | mate_allowed | mate_missed | stalemate | miss | mistake | blunder ; piece = q r b n */
  V.roastCat = (kind, piece) => (kind === "hang" && LINES(V.host())["roast_hang_" + piece] ? "roast_hang_" + piece : kind === "mate_allowed" ? "roast_mate_allowed" : kind === "mate_missed" ? "roast_mate_missed" : kind === "stalemate" ? "roast_stalemate" : kind === "miss" ? "roast_miss" : kind === "mistake" ? "roast_mistake" : "roast_blunder");

  // ------------------------------------------------------------------ E.N.O.S. passe la tête par le bord droit de l'écran
  const P = (E.enosPeek = { busy: false, n: 0 });
  /**
   * o : { board (élément du plateau), sq (case à regarder), kind, piece, detail (texte : ce que le coup permet), onReveal() (révéler le jugement du coup) }
   * Résout quand il a fini de parler (il repart ensuite tout seul).
   */
  P.run = async (o) => {
    if (P.busy || !o || !o.board) { if (o && o.onReveal) o.onReveal(); return false; }
    const who = V.host(); if (who !== "enos") o = Object.assign({}, o, { duo: null });      // la scène avec G.R.I.N. est écrite pour E.N.O.S.
    P.busy = true; P.n++; if (E.enosMem && who === "enos") E.enosMem.peek();
    const A = E.animIcons, bd = o.board.getBoundingClientRect(), calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = document.createElement("div"); box.id = "enos-peek"; box.className = "peek " + who; box.setAttribute("aria-live", "polite");
    // à hauteur de la case qu'il vient voir ; si cette case est sous lui (colonnes de droite), il se place juste au-dessus ou au-dessous pour ne pas la cacher
    const s0 = o.sq && o.board.querySelector(`[data-sq="${o.sq}"]`), r0 = s0 ? s0.getBoundingClientRect() : null;
    const under = r0 && r0.right > window.innerWidth - 96, y = !r0 ? bd.top + bd.height * 0.18 : under ? (r0.top - 124 >= bd.top - 60 ? r0.top - 124 : r0.bottom + 12) : r0.top + r0.height / 2 - 56;
    box.style.top = Math.max(8, Math.min(window.innerHeight - 130, y)) + "px";
    box.innerHTML = `<div class="peek-bub" hidden><b></b><small></small></div><div class="peek-av">${A ? A.canvas(who, "peek-eye") : `<img class="peek-eye" src="img/bots/${who}.png" alt="">`}</div>`;
    document.body.appendChild(box); if (A && A.start) A.start();
    const eye = box.querySelector(".peek-eye"), bub = box.querySelector(".peek-bub");
    const sqEl = o.sq && o.board.querySelector(`[data-sq="${o.sq}"]`), r = sqEl ? sqEl.getBoundingClientRect() : bd;
    const at = () => { if (A && A.look) A.look(eye, r.left + r.width / 2, r.top + r.height / 2); if (sqEl) { sqEl.classList.add("peeked"); sqEl.classList.toggle("eto", who === "eto"); } };
    const you = () => { if (A && A.look) A.look(eye, null); };                     // regard droit devant : vers le joueur
    let revealed = false; const reveal = () => { if (revealed) return; revealed = true; try { if (o.onReveal) o.onReveal(); } catch (e) { /* le jugement s'affichera au prochain rendu */ } };
    try {
      await sleep(calm ? 100 : 420);                                              // le silence avant le verdict
      box.classList.add("in"); E.vibrate && E.vibrate(10); await sleep(calm ? 150 : 480);
      at(); await sleep(calm ? 300 : 900); you(); await sleep(calm ? 250 : 720); at(); await sleep(calm ? 200 : 470); you(); await sleep(calm ? 200 : 520);
      reveal();
      // AVEC G.R.I.N. (o.duo) : E.N.O.S. tourne l'œil vers le clown, qui part dans un fou rire (sa bulle, sa voix) ; il le regarde encore, revient au joueur,
      // et l'enfonce : une pique sur ce rire (roast_grin), puis le roast de la gaffe elle-même.
      let jab = "";
      if (o.duo && o.duo.laugh) {
        const de = o.duo.el, dr = de && de.getBoundingClientRect && de.getBoundingClientRect();
        const atDuo = () => { if (A && A.look && dr && dr.width) A.look(eye, dr.left + dr.width / 2, dr.top + dr.height / 2); };
        atDuo(); await sleep(calm ? 120 : 380);
        try { await o.duo.laugh(); } catch (e) { /* le rire est facultatif */ }
        you(); await sleep(calm ? 120 : 420); atDuo(); await sleep(calm ? 120 : 520); you(); await sleep(calm ? 100 : 300);
        jab = V.roast() ? V.pick("roast_grin") : "";
      }
      const line = V.roast() ? V.pick(V.roastCat(o.kind, o.piece)) : "";
      const intro = jab || (V.roast() && P.n > 1 && Math.random() < 0.25 ? V.pick("peek_in") : "");
      bub.querySelector("b").textContent = intro || line || (o.kind === "stalemate" ? "Pat." : "Gaffe."); bub.querySelector("small").textContent = o.detail || ""; bub.hidden = false; box.classList.add("talk");
      if (A && A.mood) A.mood(eye, "talk", 2600);
      if (intro) { const ok = await V.say(intro); if (!ok) await sleep(1300); bub.querySelector("b").textContent = line; bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop"); }
      const spoke = line ? await V.say(line) : false;
      await sleep(spoke ? 650 : Math.min(4200, 1500 + (line.length + (o.detail || "").length) * 38));
    } catch (e) { /* jamais bloquant */ }
    reveal();
    if (o.duo && o.duo.done) try { o.duo.done(); } catch (e) { /* rien */ }
    if (sqEl) sqEl.classList.remove("peeked", "eto");
    box.classList.remove("in", "talk"); box.classList.add("out"); setTimeout(() => box.remove(), 520);
    P.busy = false; return true;
  };
})();
