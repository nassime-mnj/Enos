"use strict";
// COURS VIDÉO de la Code Academy : lecteur plein écran des scènes de cours_data.js (code qui s'écrit, lignes mises en avant, points clés, sous-titres),
// racontées par ETO, avec des schémas animés synchronisés sur la voix (cours_fig.js). Voix : d'abord la voix d'ETO PRÉENREGISTRÉE
// (voice/<clé>.js, android/tools/gen_cours_voice.py) ; à défaut, sur téléphone, ElevenLabs « ETO » généré scène par scène par le module hôte (m_academy.js : HOST.tts, gardé sur l'appareil,
// une scène n'est jamais générée deux fois) ; sans clé ou sur PC : synthèse du système si elle existe, sinon lecture minutée des sous-titres.
// Vitesse ×1 → ×2, pause, scène précédente / suivante (boutons ou toucher le bord gauche / droit), enchaînement automatique des cours.
(() => {
  const AC = window.ACADEMY, C = window.ACAD_COURS, FIG = window.COURS_FIG, PRE = window.ACAD_VOICE_IDX || {};
  if (!AC || !C) return;
  // schémas de chaque scène (cours_figs.js) : ajoutés aux scènes, la voix (say) ne change pas
  Object.entries(window.ACAD_FIGS || {}).forEach(([k, v]) => { const [id, n] = k.split("#"), l = C.find((x) => x.id === id), sc = l && l.scenes[n - 1]; if (sc) Object.assign(sc, v); });
  const { $, $$, esc, ls, toast } = AC;
  const HOST = (() => { try { const p = window.parent; return p && p !== window && p.ENOS && p.ENOS.academy && p.ENOS.academy.tts ? p.ENOS.academy : null; } catch (e) { return null; } })();
  const SYS = !HOST && typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
  const ST = Object.assign({ done: {}, rate: 1, voice: true, chain: true, at: {} }, ls.get("acad.cours", {}));
  const save = () => ls.set("acad.cours", ST);
  const RATES = [1, 1.25, 1.5, 2];
  const chars = (l) => l.scenes.reduce((n, s) => n + s.say.length, 0);
  const mins = (l) => Math.max(1, Math.round(chars(l) / 900));                 // ≈ 15 caractères par seconde à vitesse normale
  let W = null, L = null, I = 0, tok = 0, paused = false, audio = null, utter = null, timer = null, raf = 0, urls = [];

  // ------------------------------------------------------------------ coloration (C, shell, Makefile : un seul passage)
  const KW = /^(?:int|char|void|unsigned|long|short|const|struct|size_t|ssize_t|static|return|if|else|while|for|do|done|then|fi|in|continue|break|sizeof|NULL|EOF|FILE|exit|echo)$/;
  const RX = /(\/\*[\s\S]*?\*\/|#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b([A-Za-z_]\w*)\b|\b(\d+u?)\b/g;
  function paint(code) {
    let out = "", k = 0, m;
    RX.lastIndex = 0;
    while ((m = RX.exec(code))) {
      out += esc(code.slice(k, m.index)); k = m.index + m[0].length;
      out += m[1] ? `<i class="cm">${esc(m[1])}</i>` : m[2] ? `<i class="st">${esc(m[2])}</i>` : m[3] ? (KW.test(m[3]) ? `<i class="kw">${m[3]}</i>` : code[k] === "(" ? `<i class="fn">${m[3]}</i>` : m[3]) : `<i class="nb">${m[4]}</i>`;
    }
    return out + esc(code.slice(k));
  }
  const codeHtml = (s) => { const hl = new Set(s.hl || []); return s.code.split("\n").map((ln, i) => `<div class="cv-ln${hl.has(i + 1) ? " hl" : ""}" style="animation-delay:${Math.min(i * 70, 900)}ms">${paint(ln) || " "}${FIG ? FIG.ann(s, i + 1, ln) : ""}</div>`).join(""); };
  // points clés : un symbole selon le sens (⚠ piège, ✗ interdit, 1. 2. 3. étapes, ➜ sinon), et ils arrivent au fil de la voix
  const ptIc = (p) => { const m = /^(\d)\.\s*/.exec(p); if (m) return ["n", m[1] + ".", p.slice(m[0].length)];
    if (/^(Pas d|Aucun|Ne jamais|Jamais|Sans )|plantage|interdit|= zéro|non autoris|fuite|oubli/i.test(p)) return ["x", "✗", p];
    if (/piège|attention|toujours|ÉNORME|EXACT|jamais|AVANT|D'ABORD|PUIS|Seulement|ne peut pas/i.test(p)) return ["w", "⚠", p];
    if (/^[^:]{1,26} : /.test(p)) return ["k", "➜", p];
    return ["", "➜", p]; };
  const ptsHtml = (s) => `<ul class="cv-pts">${s.pts.map((p, i) => { const [c, ic, t] = ptIc(p); return `<li class="${c}"${FIG ? FIG.ptAt(s, i, s.pts.length) : ` style="animation-delay:${400 + i * 350}ms"`}><span class="pi">${ic}</span>${esc(t)}</li>`; }).join("")}</ul>`;

  // ------------------------------------------------------------------ voix
  // voix : ETO (ElevenLabs, téléphone avec clé) > voix du système Android (pont natif) > synthèse du navigateur (PC) > sous-titres seuls
  const natOk = () => !!(HOST && HOST.sysOk && HOST.sysOk());
  const voiceMode = (s) => (!ST.voice ? "off" : (s ? preOk(s.say) : allPre()) || (HOST && HOST.ttsReady()) ? "eto" : natOk() ? "nat" : SYS ? "sys" : "off");
  let natOn = false, natScene = false;
  const preOk = (t) => !!PRE[t];
  const allPre = () => C.every((l) => l.scenes.every((s) => preOk(s.say)));
  const PCACHE = new Map();
  function preBytes(text) {                                                     // mp3 en base64 dans voice/<clé>.js : chargé à la demande (fetch interdit)
    const k = PRE[text]; if (!k) return Promise.resolve(null);
    if (PCACHE.has(k)) return PCACHE.get(k);
    const pr = new Promise((res) => {
      const sc = document.createElement("script"); sc.src = "voice/" + k + ".js";
      const take = () => { sc.remove(); const V = window.ACAD_VOICE || {}, b = V[k]; delete V[k]; if (!b) return res(null);
        try { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); res(u); } catch (e) { res(null); } };
      sc.onload = take; sc.onerror = () => { sc.remove(); PCACHE.delete(k); res(null); };
      document.head.append(sc);
    });
    PCACHE.set(k, pr); if (PCACHE.size > 4) PCACHE.delete(PCACHE.keys().next().value);
    return pr;
  }
  async function bytesOf(text) {
    if (ST.voice && preOk(text)) { const b = await preBytes(text); if (b) return b; }
    try { return HOST && ST.voice && HOST.ttsReady() ? await HOST.tts(text) : null; } catch (e) { return null; } }
  function stopSound() {
    if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio = null; }
    if (utter) { utter.onend = utter.onerror = null; utter = null; try { speechSynthesis.cancel(); } catch (e) { /* pas de synthèse */ } }
    if (timer) { timer = null; }
    if (natOn) { natOn = false; try { HOST.sysStop(); } catch (e) { /* rien */ } }
    cancelAnimationFrame(raf);
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  }
  let userScroll = 0;
  const fill = (p) => {
    const b = W && $(`.cv-seg[data-i="${I}"] i`, W); if (b) b.style.width = Math.max(0, Math.min(1, p)) * 100 + "%";
    const st = W && $("#cv-stage", W); if (!st || !FIG) return;
    const el = FIG.tick(st, p);                                                   // le schéma suit la voix ; ce qui apparaît reste à l'écran
    if (el && performance.now() - userScroll > 4000) {
      const r = el.getBoundingClientRect(), z = st.getBoundingClientRect();
      if (r.bottom > z.bottom - 6) st.scrollBy({ top: Math.min(r.bottom - z.bottom + 14, r.top - z.top - 8), behavior: "smooth" });
    }
  };
  function watch(get) { const t = tok; const loop = () => { if (t !== tok) return; fill(get()); raf = requestAnimationFrame(loop); }; loop(); }

  // ------------------------------------------------------------------ écran : liste des cours
  function home() {
    stopSound(); tok++; L = null;
    const nd = C.filter((l) => ST.done[l.id]).length, vm = voiceMode(), total = C.reduce((n, l) => n + chars(l), 0);
    const next = C.find((l) => !ST.done[l.id]) || C[0];
    W.innerHTML = `<div class="cv-top"><button class="cv-x" id="cv-x" title="Fermer">✕</button><div class="cv-tt"><b>Cours vidéo · Exam de C</b><small>${nd}/${C.length} vus · ${C.reduce((n, l) => n + mins(l), 0)} min en tout</small></div></div>
      <div class="cv-list">
        <div class="cv-hero"><div class="cv-av">🎓</div><div><b>ETO, ton professeur</b><p>Les notions qui tombent à l'exam, une par vidéo, en 2 à 3 minutes : le modèle à savoir réécrire, pourquoi il marche, et le piège qui fait perdre des points.</p></div></div>
        <button class="cv-go" id="cv-next">▶ ${nd ? "Reprendre" : "Commencer"} : ${esc(next.t)}</button>
        <div class="cv-voice ${vm}">${vm === "eto" && allPre() ? "🔊 Voix d'ETO enregistrée avec ElevenLabs, comprise dans l'application : ni clé ni réseau, et des schémas animés qui suivent ses explications."
          : vm === "eto" ? `🔊 Voix d'ETO (ElevenLabs). Chaque scène est générée une seule fois puis gardée sur le téléphone : environ ${total.toLocaleString("fr-FR")} caractères pour tous les cours, comptés seulement pour les scènes que tu écoutes.`
          : vm === "nat" ? "🔉 Voix du téléphone (pas de clé ElevenLabs trouvée). Pour entendre la vraie voix d'ETO : Réglages → ElevenLabs · voix ETO."
          : vm === "sys" ? "🔉 Voix du système (la voix d'ETO est disponible sur le téléphone, avec la clé ElevenLabs)."
          : ST.voice ? "🔇 Pas de clé ElevenLabs trouvée : les cours défilent avec les sous-titres. Ajoute la clé dans Réglages → ElevenLabs · voix ETO pour entendre ETO."
          : "🔇 Voix coupée : les cours défilent avec les sous-titres."}</div>
        ${C.map((l, i) => `<button class="cv-card${ST.done[l.id] ? " done" : ""}" data-l="${i}"><span class="cv-ic">${l.ic}</span><span class="cv-ct"><b>${i + 1}. ${esc(l.t)}</b><small>${esc(l.sub)}</small></span><span class="cv-meta">${ST.done[l.id] ? "✓" : mins(l) + " min"}</span></button>`).join("")}
        <div class="cv-foot">Astuce : touche le bord droit de la vidéo pour passer à la scène suivante, le bord gauche pour revenir. Vitesse ×1 à ×2 en bas.</div>
      </div>`;
    $("#cv-x", W).onclick = close;
    $("#cv-next", W).onclick = () => open(C.indexOf(next));
    $$(".cv-card", W).forEach((b) => (b.onclick = () => open(+b.dataset.l)));
  }

  // ------------------------------------------------------------------ écran : lecteur
  function open(li, at) {
    L = C[li]; I = at != null ? at : ST.done[L.id] ? 0 : Math.min(ST.at[L.id] || 0, L.scenes.length - 1); paused = false;
    W.innerHTML = `<div class="cv-top"><button class="cv-x" id="cv-back" title="Liste des cours">←</button><div class="cv-tt"><b>${L.ic} ${esc(L.t)}</b><small id="cv-n"></small></div><button class="cv-x" id="cv-prep" title="Préparer la voix de tout ce cours (pour l'écouter sans réseau)" ${HOST && !L.scenes.every((s) => preOk(s.say)) ? "" : "hidden"}>⬇</button></div>
      <div class="cv-segs">${L.scenes.map((s, i) => `<div class="cv-seg" data-i="${i}"><i></i></div>`).join("")}</div>
      <div class="cv-stage" id="cv-stage"></div>
      <div class="cv-sub" id="cv-sub"></div>
      <div class="cv-ctl"><button id="cv-prev" title="Scène précédente">⏮</button><button id="cv-play" class="pri"></button><button id="cv-nx" title="Scène suivante">⏭</button><span class="grow"></span><button id="cv-rate" title="Vitesse"></button><button id="cv-vol" title="Voix"></button></div>`;
    $("#cv-back", W).onclick = home;
    $("#cv-prev", W).onclick = () => go(I - 1);
    $("#cv-nx", W).onclick = () => go(I + 1);
    $("#cv-play", W).onclick = toggle;
    $("#cv-rate", W).onclick = () => { ST.rate = RATES[(RATES.indexOf(ST.rate) + 1) % RATES.length] || 1; save(); if (audio) audio.playbackRate = ST.rate; else if (!paused) play(); ctl(); };
    $("#cv-vol", W).onclick = () => { ST.voice = !ST.voice; save(); ctl(); play(); };
    $("#cv-prep", W).onclick = prepare;
    $("#cv-stage", W).addEventListener("touchmove", () => (userScroll = performance.now()), { passive: true });
    $("#cv-stage", W).addEventListener("wheel", () => (userScroll = performance.now()), { passive: true });
    $("#cv-stage", W).onclick = (e) => { if (e.target.closest("pre")) return; const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; if (x < 0.28) go(I - 1); else if (x > 0.72) go(I + 1); else toggle(); };
    play();
  }
  function ctl() {
    if (!L || !W) return;
    $("#cv-play", W).textContent = paused ? "▶" : "⏸";
    $("#cv-rate", W).textContent = "×" + String(ST.rate).replace(".", ",");
    $("#cv-vol", W).textContent = voiceMode(L.scenes[I]) === "off" ? "🔇" : "🔊";
    $("#cv-n", W).textContent = `Scène ${I + 1}/${L.scenes.length}`;
    $$(".cv-seg", W).forEach((s, i) => { s.classList.toggle("on", i === I); if (i !== I) s.firstChild.style.width = i < I ? "100%" : "0"; });
  }
  function go(i) {
    if (!L) return;
    if (i < 0) i = 0;
    if (i >= L.scenes.length) return finish();
    I = i; paused = false; play();
  }
  function toggle() {
    if (!L) return;
    paused = !paused;
    if (natScene) { ctl(); return play(); }    // voix du téléphone : pas de pause au milieu d'une phrase, on reprend la scène
    if (audio) { if (paused) audio.pause(); else audio.play().catch(() => 0); }
    else if (utter) { try { if (paused) speechSynthesis.pause(); else speechSynthesis.resume(); } catch (e) { /* pas de synthèse */ } }
    else if (timer) { if (paused) timer.left -= performance.now() - timer.t0; else { timer.t0 = performance.now(); tick(tok); } }
    ctl();
  }
  function tick(t) { const loop = () => { if (t !== tok || paused || !timer) return; const el = performance.now() - timer.t0; fill(1 - (timer.left - el) / timer.all); if (el >= timer.left) return go(I + 1); raf = requestAnimationFrame(loop); }; loop(); }
  async function play() {
    stopSound(); natScene = false; const t = ++tok, s = L.scenes[I];
    ST.at[L.id] = I; save();
    $("#cv-stage", W).innerHTML = `<h2 class="cv-h">${esc(s.h)}</h2>${s.code ? `<pre class="cv-code">${codeHtml(s)}</pre>` : ""}${FIG && s.fig ? FIG.build(s) : ""}${s.pts ? ptsHtml(s) : ""}`;
    $("#cv-stage", W).scrollTop = 0;
    $("#cv-sub", W).textContent = s.say;
    ctl(); fill(0); userScroll = 0;
    const mode = voiceMode(s);
    if (mode === "eto") {
      $("#cv-sub", W).classList.add("wait");
      const b = await bytesOf(s.say);
      if (t !== tok) return;
      $("#cv-sub", W).classList.remove("wait");
      if (b) {
        const url = URL.createObjectURL(new Blob([b], { type: "audio/mpeg" })); urls.push(url);
        const a = (audio = new Audio(url)); a.playbackRate = ST.rate;
        a.onended = () => { if (t === tok) go(I + 1); };
        const drop = () => { if (t !== tok || audio !== a) return; a.onended = a.onerror = null; audio = null; cancelAnimationFrame(raf); silent(t, s); };   // son illisible : sous-titres minutés
        a.onerror = drop;
        watch(() => (a.duration ? a.currentTime / a.duration : 0));
        // lecture refusée faute de geste de l'utilisateur : on attend son appui sur ▶ ; toute autre erreur : on continue sans le son
        if (!paused) a.play().catch((e) => { if (t !== tok || audio !== a) return; if (e && e.name === "NotAllowedError") { paused = true; ctl(); } else drop(); });
        const nx = L.scenes[I + 1]; if (nx) bytesOf(nx.say);                       // la scène suivante se prépare pendant celle-ci : pas de blanc entre deux scènes
        return;
      }
    }
    if (mode === "nat" || (mode === "eto" && natOk())) {                          // voix du téléphone (aussi quand une scène d'ETO n'a pas pu être générée)
      const t0 = performance.now(), all = (s.say.length * 62) / ST.rate;
      natOn = natScene = true; watch(() => (performance.now() - t0) / all);
      if (!paused) {
        const done = await HOST.sysSpeak(s.say, Math.min(2, ST.rate));
        if (t !== tok) return;
        natOn = false;
        if (done) return go(I + 1);
        cancelAnimationFrame(raf);
      } else { natOn = false; cancelAnimationFrame(raf); }
    }
    if (mode === "sys") {
      try {
        const u = (utter = new SpeechSynthesisUtterance(s.say)); u.lang = "fr-FR"; u.rate = Math.min(2, ST.rate * 1.05);
        const t0 = performance.now(), all = (s.say.length * 62) / ST.rate;
        u.onend = () => { if (t === tok) go(I + 1); };
        u.onerror = () => { if (t === tok) { utter = null; silent(t, s); } };
        watch(() => (performance.now() - t0) / all);
        speechSynthesis.speak(u); if (paused) speechSynthesis.pause();
        return;
      } catch (e) { utter = null; }
    }
    silent(t, s);
  }
  function silent(t, s) { const all = Math.max(3500, s.say.length * 62) / ST.rate; timer = { all, left: all, t0: performance.now() }; if (!paused) tick(t); }
  function finish() {
    stopSound(); tok++;
    const first = !ST.done[L.id]; ST.done[L.id] = 1; ST.at[L.id] = 0; save();
    if (first) AC.addXP(15, "cours vidéo terminé");
    const li = C.indexOf(L), nx = C[li + 1];
    if (!nx) { toast("🎓 Tous les cours sont vus. Bonne chance pour l'exam !"); AC.confetti(); return home(); }
    $("#cv-stage", W).innerHTML = `<div class="cv-end"><div class="cv-big">✓</div><h2>${esc(L.t)}</h2><p>Cours terminé. Suivant :</p><button class="cv-go" id="cv-nl">▶ ${nx.ic} ${esc(nx.t)}</button><button class="cv-alt" id="cv-re">↺ Revoir ce cours</button><button class="cv-alt" id="cv-li">Liste des cours</button></div>`;
    $("#cv-sub", W).textContent = "";
    $$(".cv-seg i", W).forEach((b) => (b.style.width = "100%"));
    $("#cv-nl", W).onclick = () => open(li + 1, 0);
    $("#cv-re", W).onclick = () => open(li, 0);
    $("#cv-li", W).onclick = home;
  }
  async function prepare() {
    if (!HOST || !L) return;
    if (!HOST.ttsReady()) return toast("Pas de clé ElevenLabs : Réglages → ElevenLabs · voix ETO.");
    const l = L, b = $("#cv-prep", W); b.disabled = true;
    let ok = 0;
    for (let i = 0; i < l.scenes.length; i++) { if (L !== l) break; b.textContent = `${i + 1}/${l.scenes.length}`; if (await HOST.tts(l.scenes[i].say).catch(() => null)) ok++; }
    if (b.isConnected) { b.disabled = false; b.textContent = "⬇"; }
    toast(ok === l.scenes.length ? "🔊 Voix prête : ce cours s'écoute maintenant sans réseau." : `Voix prête pour ${ok} scène(s) sur ${l.scenes.length}.`);
  }

  // ------------------------------------------------------------------ branchement
  function close() { stopSound(); tok++; L = null; if (W) { W.remove(); W = null; } }
  function show(li) { if (!W) { W = document.createElement("div"); W.id = "cv"; document.body.append(W); } if (li != null && C[li]) open(li); else home(); }
  document.addEventListener("visibilitychange", () => { if (document.hidden && L && !paused) toggle(); });       // l'application passe en arrière-plan : pause
  window.COURS_VIDEO = { open: show, close, lessons: C, state: ST };
  const nav = $("#nav-cours");
  if (nav) { nav.hidden = false; nav.onclick = () => show(); }
  if (location.hash === "#cours") show();
})();
