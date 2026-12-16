"use strict";
// SPORT (1.180, portage de la fenêtre Sport du PC : static/sport.js / sport.css) — minuteur de séance pensé pour le téléphone.
//   Composer : on touche les exercices dans l'ordre voulu (élastique, poids du corps, jambes ; la salle est mise de côté), 3 ou 5 séries,
//   répétitions par exercice (15 par défaut), repos 1 min 30 réglable. Le dock du bas résume la séance ; « Ma séance » ouvre la feuille complète.
//   Séance (plein écran) : COMMENCER -> on fait ses répétitions (chrono de la série) -> FINI -> série validée, le repos part tout seul
//   -> fin du repos : alerte (sons WebAudio, vibration, flash ; notification Android si l'écran est éteint ou l'application cachée).
// Téléphone : écran gardé allumé pendant la séance (ENOS.native.keepScreen), service de premier plan pendant la séance (ENOS.native.keepAlive)
//   pour que le repos se termine même écran verrouillé ; « ⌄ » ou le bouton Retour réduisent la séance en pastille (le minuteur continue).
// Reprise : la séance en cours est enregistrée (« sport.live », heures absolues) à chaque changement de phase ; si Android ferme l'application,
//   elle reprend au retour (3 h au plus). Données : réglage « sport » (séances enregistrées, historique), rien ne quitte le téléphone.
// Rendu : animations en transform / opacity seulement, aucune boucle d'image (un minuteur de 250 ms pendant la séance, rien en dehors).
// Illustrations : img/sport/<id>.webp (mêmes dessins que le PC, android/tools/sport_art.py), bannière img/sport/banner.webp.
(() => {
  const E = window.ENOS, esc = E.esc;
  const KEY = "sport", LIVE = "sport.live", FRESH = 3 * 3600e3;
  const ART = (id) => (E.assetBase || "") + "img/sport/" + id + ".webp";

  // ---------------------------------------------------------------- bibliothèque (identique au PC)
  const EXOS = [
    { id: "pompes_poignets", cat: "body", name: "Pompes sur poignets", muscle: "Pectoraux · triceps · poignets", tip: "Appui sur les poignets pour descendre plus bas : amplitude maximale, gainage serré." },
    { id: "biceps_curl", cat: "band", name: "Curl biceps", muscle: "Biceps", tip: "Élastique bloqué sous les deux pieds, coudes collés au corps, on remonte sans balancer." },
    { id: "curl_marteau", cat: "band", name: "Curl marteau", muscle: "Biceps · brachial · avant-bras", tip: "Mains face à face, pouces vers le haut, montée contrôlée, descente lente." },
    { id: "tirage_vertical", cat: "band", name: "Tirage vertical", muscle: "Dos · grand dorsal", tip: "Élastique accroché en hauteur, on tire vers le haut de la poitrine, omoplates basses." },
    { id: "tirage_horizontal", cat: "band", name: "Tirage horizontal", muscle: "Dos · rhomboïdes", tip: "Buste droit, on tire vers le nombril et on serre les omoplates une seconde." },
    { id: "trapeze_moyen", cat: "band", name: "Tirage trapèze moyen", muscle: "Trapèzes · haut du dos", tip: "Coudes hauts et ouverts, on écarte en ramenant les omoplates l'une vers l'autre." },
    { id: "elev_laterales", cat: "band", name: "Élévations latérales", muscle: "Épaules · deltoïde moyen", tip: "Bras légèrement fléchis, on monte jusqu'à l'horizontale, pas plus haut." },
    { id: "elev_frontales", cat: "band", name: "Élévations frontales", muscle: "Épaules · deltoïde antérieur", tip: "Montée devant soi jusqu'aux yeux, sans cambrer le dos." },
    { id: "ext_triceps", cat: "band", name: "Extension triceps", muscle: "Triceps", tip: "Debout, élastique derrière la tête : coudes fixes vers le plafond, on tend les bras." },
    { id: "epaules_arriere", cat: "band", name: "Épaules arrière", muscle: "Deltoïde postérieur", tip: "Bande devant soi, bras tendus : on l'écarte des deux côtés jusqu'à la poitrine." },
    { id: "avant_bras", cat: "band", name: "Avant-bras", muscle: "Fléchisseurs · extenseurs", tip: "Avant-bras posés, seuls les poignets travaillent : montée, pause, descente lente." },
    { id: "squats", cat: "legs", name: "Squats", muscle: "Quadriceps · fessiers", tip: "Pieds largeur d'épaules, on descend hanches en arrière, talons au sol." },
    { id: "fentes_bulgares", cat: "legs", name: "Fentes bulgares", muscle: "Quadriceps · fessiers", tip: "Pied arrière posé sur le lit ou une chaise, on descend droit. Les reps se font sur chaque jambe.", unit: "par jambe" },
  ];
  const BY = Object.fromEntries(EXOS.map((e) => [e.id, e]));
  const CATS = [["band", "Élastique", "Haut du corps à l'élastique"], ["body", "Poids du corps", "Sans matériel"], ["legs", "Jambes", "La séance jambes"]];
  const GLYPH = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 26h6v12H8zM50 26h6v12h-6zM14 22h6v20h-6zM44 22h6v20h-6zM20 30h24v4H20z"/></svg>';
  const ICON = '<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>';

  // ---------------------------------------------------------------- état mémorisé
  const def = { plan: [], sets: 3, rest: 90, presets: [], hist: [] };
  let S = Object.assign({}, def, E.settings.get(KEY, {}) || {});
  let uid = Date.now();
  const nid = () => (++uid).toString(36);
  S.plan = (S.plan || []).filter((p) => p && BY[p.id]); S.presets = S.presets || []; S.hist = S.hist || [];
  S.plan.forEach((p) => { p.k = p.k || nid(); p.reps = p.reps || 15; });
  const save = () => E.settings.set(KEY, { plan: S.plan.map((p) => ({ id: p.id, reps: p.reps, k: p.k })), sets: S.sets, rest: S.rest, presets: S.presets, hist: S.hist });

  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const img = (id, cls) => `<span class="fit-img${cls ? " " + cls : ""}"><img src="${ART(id)}" alt="" decoding="async" draggable="false" onerror="this.parentNode.classList.add('none');this.remove()">${GLYPH}</span>`;
  const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* pas de vibreur */ } };
  const N = () => E.native || {};
  const reduce = () => document.documentElement.classList.contains("no-anim") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const restart = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  // ---------------------------------------------------------------- sons (WebAudio, aucun fichier) : le contexte est fermé hors séance
  let AC = null;
  const ac = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) { AC = null; } return AC; };
  const acOff = () => { try { if (AC) AC.close(); } catch (e) { /* déjà fermé */ } AC = null; };
  function tone(f, t0, d, v = 0.22, type = "triangle") {
    if (E.settings.get("sport.sound", true) === false) return;
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  const SND = {
    tap: () => { tone(600, 0, 0.08, 0.15); tone(900, 0.07, 0.12, 0.15); },
    ok: () => { tone(660, 0, 0.12); tone(880, 0.09, 0.14); tone(1320, 0.18, 0.28, 0.18); vib([18, 40, 30]); },
    tick: () => { tone(880, 0, 0.09, 0.16, "sine"); vib(25); },
    warn: () => { tone(520, 0, 0.18, 0.14, "sine"); tone(520, 0.22, 0.18, 0.14, "sine"); },
    go: () => { [0, 0.5, 1].forEach((d) => { tone(784, d, 0.14, 0.3, "square"); tone(1175, d + 0.15, 0.22, 0.3, "square"); }); tone(1568, 1.5, 0.6, 0.28, "triangle"); vib([220, 120, 220, 120, 420]); },
    done: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 0.22)); tone(1319, 0.55, 0.8, 0.2); vib([40, 60, 40, 60, 160]); },
  };

  // ================================================================= COMPOSITION (dans le module)
  let root = null;                 // .fit (page de composition)
  function paint() {
    if (!root) return;
    const pos = posMap();
    root.innerHTML = `
      <header class="fit-hero">
        <img class="fit-ban" src="${ART("banner")}" alt="" decoding="async">
        <div class="fit-hx"><small>IA &amp; LOISIRS</small><h2>SPORT</h2><p>Compose ta séance, valide chaque série : le repos se chronomètre tout seul et E.N.O.S. te rappelle quand repartir.</p></div>
        <div class="fit-kpi" id="fit-kpi"></div>
      </header>
      ${CATS.map(([c, t, sub]) => `<section class="fit-cat"><h3>${t}<small>${sub}</small></h3><div class="fit-grid">${EXOS.filter((e) => e.cat === c).map((e, n) => `
        <button type="button" class="fit-card${pos[e.id] ? " in" : ""}" data-add="${e.id}" style="--n:${n}">
          ${img(e.id)}<span class="fit-ct"><b>${esc(e.name)}</b><small>${esc(e.muscle)}</small></span>
          <span class="fit-pos">${(pos[e.id] || []).map((x) => `<i>${x}</i>`).join("")}</span><span class="fit-plus" aria-hidden="true">+</span></button>`).join("")}</div></section>`).join("")}
      <section class="fit-cat"><h3>Salle<small>Mise de côté pour l'instant</small></h3><div class="fit-grid"><div class="fit-card locked"><span class="fit-img none">${GLYPH}</span><span class="fit-ct"><b>Séances en salle</b><small>Bientôt</small></span><span class="fit-lock" aria-hidden="true">🔒</span></div></div></section>
      <div class="fit-dock" id="fit-dock">
        <button type="button" class="fit-dk" id="fit-dk" aria-label="Ma séance"><span class="fit-th" id="fit-th"></span><span class="fit-dkt"><b>Ma séance</b><small id="fit-est"></small></span><svg class="fit-up" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>
        <button type="button" class="fit-go" id="fit-go"><span>COMMENCER</span><i></i></button>
      </div>`;
    root.querySelector("#fit-dk").onclick = () => sheet(true);
    root.querySelector("#fit-go").onclick = () => (R ? show(true) : start());
    kpi(); dock();
  }
  const posMap = () => { const pos = {}; S.plan.forEach((p, i) => (pos[p.id] = (pos[p.id] || []).concat(i + 1))); return pos; };
  const estSec = () => { const n = S.plan.length; return n * S.sets * 45 + Math.max(0, n * S.sets - 1) * S.rest; };      // ~45 s par série + repos
  const estTxt = () => (S.plan.length ? `${S.plan.length} exo${S.plan.length > 1 ? "s" : ""} · ${S.sets} séries · ≈ ${Math.round(estSec() / 60)} min` : "Touche les exercices dans l'ordre");
  function refreshCards() {
    if (!root) return;
    const pos = posMap();
    root.querySelectorAll(".fit-card[data-add]").forEach((c) => { const id = c.dataset.add; c.classList.toggle("in", !!pos[id]); c.querySelector(".fit-pos").innerHTML = (pos[id] || []).map((x) => `<i>${x}</i>`).join(""); });
  }
  function dock() {
    const th = document.getElementById("fit-th"); if (!th) return;
    const n = S.plan.length, show = S.plan.slice(0, 3);
    th.innerHTML = show.map((p) => img(p.id)).join("") + (n > 3 ? `<em>+${n - 3}</em>` : "") + (n ? "" : `<span class="fit-img none">${GLYPH}</span>`);
    document.getElementById("fit-est").textContent = R ? "Séance en cours" : n ? `${n} exo${n > 1 ? "s" : ""} · ≈ ${Math.round(estSec() / 60)} min` : "Touche les exercices";
    const go = document.getElementById("fit-go");
    go.disabled = !n && !R; go.classList.toggle("live", !!R); go.querySelector("span").textContent = R ? "REPRENDRE" : "COMMENCER";
    document.getElementById("fit-dock").classList.toggle("has", !!n);
    if (sh) sheetBody();
  }
  function kpi() {
    const box = document.getElementById("fit-kpi"); if (!box) return;
    const h = S.hist || [];
    if (!h.length) { box.innerHTML = ""; return; }
    const now = new Date(), day = (t) => new Date(t).toDateString();
    let streak = 0; for (let d = 0; d < 60; d++) { const x = new Date(now); x.setDate(now.getDate() - d); if (h.some((s) => day(s.t) === x.toDateString())) streak++; else if (d > 0) break; }
    const week = h.filter((s) => now - s.t < 7 * 864e5).length;
    box.innerHTML = `<div><b>${week}</b><small>séance${week > 1 ? "s" : ""} cette semaine</small></div><div><b>${streak}</b><small>jour${streak > 1 ? "s" : ""} d'affilée</small></div><div><b>${h[0].dur < 60 ? Math.round(h[0].dur) + "<u>s</u>" : Math.round(h[0].dur / 60) + "<u>min</u>"}</b><small>dernière séance</small></div>`;
  }

  function add(id, card) {
    S.plan.push({ id, reps: 15, k: nid() }); save();
    vib(10);
    const from = card.querySelector(".fit-img").getBoundingClientRect();
    refreshCards(); dock();
    restart(card, "pop");
    const pos = card.querySelector(".fit-pos i:last-child"); if (pos) restart(pos, "pop");
    // l'illustration s'envole vers le dock (transform / opacity seulement)
    const dk = document.getElementById("fit-th");
    if (!dk || reduce()) return;
    const to = dk.getBoundingClientRect(), g = document.createElement("div");
    g.className = "fit-fly"; g.innerHTML = card.querySelector(".fit-img").innerHTML;
    Object.assign(g.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
    document.body.appendChild(g);
    const dx = to.left + 18 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2), sc = 40 / from.width;
    const a = g.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 90}px) scale(.6)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(${sc})`, opacity: 0.15 }], { duration: 560, easing: "cubic-bezier(.5,0,.3,1)" });
    a.onfinish = () => { g.remove(); const d = document.getElementById("fit-dock"); restart(d, "bump"); };
  }

  // ---------------------------------------------------------------- feuille « Ma séance » (posée sur <body> : le pager est translaté)
  let sh = null;
  function sheet(on) {
    if (on) {
      if (!sh) {
        sh = document.createElement("div"); sh.id = "fit-sheet"; sh.className = "fit-ov";
        sh.innerHTML = `<div class="fit-scrim" data-x></div><div class="fit-sh" role="dialog" aria-label="Ma séance"><div class="fit-grab" data-x><i></i></div><div class="fit-shb" id="fit-shb"></div></div>`;
        document.body.appendChild(sh);
        sh.addEventListener("click", onSheet);
        drag(sh.querySelector(".fit-sh"), sh.querySelector(".fit-grab"));
      }
      sheetBody();
      sh.hidden = false; requestAnimationFrame(() => sh.classList.add("on"));
    } else if (sh && sh.classList.contains("on")) {
      sh.classList.remove("on"); const s = sh; setTimeout(() => { if (!s.classList.contains("on")) s.hidden = true; }, 340);
    }
  }
  const sheetOpen = () => !!(sh && sh.classList.contains("on"));
  function sheetBody(flip) {
    const b = document.getElementById("fit-shb"); if (!b) return;
    const before = flip ? rects(b) : null;
    b.innerHTML = `
      <div class="fit-ph"><h3>Ma séance</h3><span>${esc(estTxt())}</span></div>
      <div class="fit-seg" role="radiogroup" aria-label="Format" style="--x:${S.sets === 5 ? "100%" : "0%"}">${[3, 5].map((n) => `<button type="button" data-sets="${n}" class="${S.sets === n ? "on" : ""}" role="radio" aria-checked="${S.sets === n}"><b>${n}</b> séries</button>`).join("")}<i></i></div>
      <div class="fit-rest"><span>Repos</span><button type="button" data-rest="-15" aria-label="Moins 15 secondes">−</button><b>${mmss(S.rest)}</b><button type="button" data-rest="15" aria-label="Plus 15 secondes">+</button></div>
      ${S.plan.length ? `<ol class="fit-plan">${S.plan.map((p, i) => { const e = BY[p.id]; return `<li data-k="${p.k}">
        <span class="fit-num">${i + 1}</span>${img(e.id)}<span class="fit-pt"><b>${esc(e.name)}</b><small>${S.sets} × <span class="fit-reps"><button type="button" data-r="-1" aria-label="Moins une répétition">−</button><em>${p.reps}</em><button type="button" data-r="1" aria-label="Plus une répétition">+</button></span> reps${e.unit ? " " + e.unit : ""}</small></span>
        <span class="fit-mv"><button type="button" data-mv="-1" aria-label="Monter"${i ? "" : " disabled"}>▲</button><button type="button" data-mv="1" aria-label="Descendre"${i < S.plan.length - 1 ? "" : " disabled"}>▼</button></span><button type="button" class="fit-xx" data-rm aria-label="Retirer">✕</button></li>`; }).join("")}</ol>`
        : `<div class="fit-empty"><b>Touche les exercices dans l'ordre</b><span>Ils s'ajoutent ici. Les flèches changent l'ordre.</span></div>`}
      <div class="fit-pre"><div class="fit-preh"><span>Mes séances</span><button type="button" data-save${S.plan.length ? "" : " disabled"}>Enregistrer</button><button type="button" data-clear${S.plan.length ? "" : " disabled"}>Vider</button></div>
        <div class="fit-chips">${S.presets.length ? S.presets.map((p, i) => `<span class="fit-chip"><button type="button" data-ld="${i}">${esc(p.name)}<small>${p.plan.length} exos · ${p.sets} séries</small></button><button type="button" data-del="${i}" aria-label="Supprimer ${esc(p.name)}">✕</button></span>`).join("") : `<span class="fit-dim">Compose une séance puis « Enregistrer » pour la retrouver en un geste.</span>`}</div></div>
      <div class="fit-hist2" id="fit-hist2"></div>
      <button type="button" class="fit-go wide" data-start${S.plan.length ? "" : " disabled"}><span>COMMENCER LA SÉANCE</span><i></i></button>`;
    if (before) flipFrom(b, before);
  }
  // FLIP : les lignes glissent jusqu'à leur nouvelle place quand l'ordre change
  const rects = (b) => { const m = {}; b.querySelectorAll(".fit-plan li").forEach((li) => (m[li.dataset.k] = li.getBoundingClientRect().top)); return m; };
  function flipFrom(b, before) {
    if (reduce()) return;
    b.querySelectorAll(".fit-plan li").forEach((li) => { const y = before[li.dataset.k]; if (y == null) return; const d = y - li.getBoundingClientRect().top; if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" }); });
  }
  function onSheet(e) {
    const q = (s) => e.target.closest(s); let b;
    if (q("[data-x]")) return sheet(false);
    if ((b = q("[data-sets]"))) { S.sets = +b.dataset.sets; save(); vib(8); return dock(); }
    if ((b = q("[data-rest]"))) { S.rest = Math.min(300, Math.max(30, S.rest + +b.dataset.rest)); save(); return dock(); }
    if (q("[data-start]")) { sheet(false); return start(); }
    if (q("[data-clear]")) { if (!S.plan.length) return; S.plan = []; save(); refreshCards(); return dock(); }
    if (q("[data-save]")) return savePreset();
    if ((b = q("[data-ld]"))) { const p = S.presets[+b.dataset.ld]; S.plan = p.plan.filter((x) => BY[x.id]).map((x) => ({ id: x.id, reps: x.reps || 15, k: nid() })); S.sets = p.sets; save(); vib(10); refreshCards(); return dock(); }
    if ((b = q("[data-del]"))) { S.presets.splice(+b.dataset.del, 1); save(); return sheetBody(); }
    const li = e.target.closest(".fit-plan li"); if (!li) return;
    const i = S.plan.findIndex((p) => p.k === li.dataset.k); if (i < 0) return;
    if (q("[data-rm]")) { li.classList.add("out"); setTimeout(() => { const j = S.plan.findIndex((p) => p.k === li.dataset.k); if (j >= 0) S.plan.splice(j, 1); save(); refreshCards(); const bb = document.getElementById("fit-shb"), r = bb && rects(bb); dock(); if (bb) flipFrom(bb, r); }, 200); return; }
    if ((b = q("[data-mv]"))) { const j = i + +b.dataset.mv; if (j < 0 || j >= S.plan.length) return; const bb = document.getElementById("fit-shb"), r = rects(bb); [S.plan[i], S.plan[j]] = [S.plan[j], S.plan[i]]; save(); refreshCards(); dock(); flipFrom(bb, r); return; }
    if ((b = q("[data-r]"))) { const p = S.plan[i]; p.reps = Math.min(100, Math.max(1, p.reps + +b.dataset.r)); save(); li.querySelector("em").textContent = p.reps; return; }
  }
  function savePreset() {
    if (!S.plan.length) return;
    const box = sh.querySelector(".fit-chips"); if (box.querySelector(".fit-name")) return;
    const f = document.createElement("form"); f.className = "fit-name";
    f.innerHTML = `<input maxlength="24" placeholder="Nom (ex. Haut du corps)" aria-label="Nom de la séance" enterkeyhint="done"><button type="submit">OK</button>`;
    box.prepend(f); const inp = f.querySelector("input"); inp.focus();
    f.onsubmit = (e) => { e.preventDefault(); const name = inp.value.trim() || `Séance ${S.presets.length + 1}`; S.presets.unshift({ name, sets: S.sets, plan: S.plan.map((p) => ({ id: p.id, reps: p.reps })) }); S.presets = S.presets.slice(0, 12); save(); inp.blur(); sheetBody(); };
  }
  // glisser la feuille vers le bas pour la fermer (le doigt suit : transform seulement)
  function drag(panel, handle) {
    let y0 = 0, dy = 0, on = false;
    handle.addEventListener("pointerdown", (e) => { on = true; y0 = e.clientY; dy = 0; panel.style.transition = "none"; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener("pointermove", (e) => { if (!on) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (!on) return; on = false; panel.style.transition = ""; panel.style.transform = ""; if (dy > 90) sheet(false); };
    handle.addEventListener("pointerup", end); handle.addEventListener("pointercancel", end);
  }

  // ================================================================= SÉANCE (plein écran, posée sur <body>)
  let R = null;              // { plan, sets, rest, i, s, phase, t0, end, start, work, reps, sets_done }
  let lastTick = -1, tmr = 0, ov = null, bg = false;
  const cur = () => BY[R.plan[R.i].id];
  const last = () => R.i === R.plan.length - 1 && R.s === R.sets - 1;
  const nextLabel = () => { let i = R.i, s = R.s + 1; if (s >= R.sets) { i++; s = 0; } return i < R.plan.length ? { e: BY[R.plan[i].id], s, i, change: i !== R.i } : null; };
  const persist = () => { try { E.settings.set(LIVE, R ? Object.assign({}, R, { at: Date.now() }) : null); } catch (e) { /* stockage plein */ } };

  // service de premier plan : le repos se termine même écran verrouillé ; on ne touche pas à celui d'un autre travail (Super Enos, MultiEdit…)
  const busyElse = () => !!((E.trainUi && E.trainUi.running && E.trainUi.running()));
  function keep(on) {
    const n = N();
    if (n.keepScreen) n.keepScreen(on);
    if (!n.keepAlive || busyElse()) return;
    if (on && R) {
      const e = cur(), txt = R.phase === "rest" ? `Repos · reprise à ${new Date(R.end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : R.phase === "work" ? `Série ${R.s + 1}/${R.sets} · ${e.name}` : `C'est reparti · ${e.name}, série ${R.s + 1}/${R.sets}`;
      n.keepAlive(true, "Séance de sport\n" + txt + "\nsport"); bg = true;
      E.onKeepAliveStop = () => { bg = false; };                        // « Arrêter » dans la notification : la séance continue, seulement au premier plan
    } else if (!on && bg) { n.keepAlive(false, ""); bg = false; if (E.onKeepAliveStop) E.onKeepAliveStop = null; }
  }

  function start() {
    if (!S.plan.length || R) return;
    ac(); SND.tap();
    R = { plan: S.plan.map((p) => ({ id: p.id, reps: p.reps })), sets: S.sets, rest: S.rest, i: 0, s: 0, phase: "ready", t0: Date.now(), end: 0, start: Date.now(), work: 0, reps: 0, sets_done: 0 };
    persist(); keep(true); show(true, true); loop();
  }
  function action() {
    if (!R || Date.now() < (R.lock || 0)) return;            // pas de double appui pendant les transitions (FINI -> repos)
    if (R.phase === "ready") return go();
    if (R.phase === "work") return finish();
    if (R.phase === "rest") return endRest(true);
  }
  function go() {
    ac(); R.lock = Date.now() + 400;
    R.phase = "work"; R.t0 = Date.now(); persist(); keep(true);
    SND.tap(); vib(15);
    restart(ov && ov.querySelector(".fit-clock"), "goanim");
    drawRun();
  }
  function finish() {
    const dt = (Date.now() - R.t0) / 1000;
    R.work += dt; R.reps += R.plan[R.i].reps; R.sets_done++;
    SND.ok(); burst();
    const pip = ov && ov.querySelector(`.fit-pips i[data-s="${R.s}"]`); if (pip) pip.classList.add("fill");
    if (last()) { R.phase = "done"; persist(); setTimeout(done, 650); return drawRun(); }
    R.phase = "rest"; R.t0 = Date.now(); R.end = Date.now() + R.rest * 1000; lastTick = -1; R.lock = Date.now() + 700;
    persist(); keep(true);
    restart(ov && ov.querySelector(".fit-clock"), "valid");
    setTimeout(drawRun, 520);                                  // le tampon « SÉRIE VALIDÉE » se pose avant de basculer en repos
  }
  function advance() { R.s++; if (R.s >= R.sets) { R.s = 0; R.i++; } }
  function endRest(skip) {
    advance(); R.phase = "ready"; R.t0 = Date.now(); persist(); keep(true);
    if (!skip) {
      SND.go();
      const n = cur(), msg = `Série ${R.s + 1}/${R.sets} · ${n.name} · ${R.plan[R.i].reps} reps`;
      if (document.hidden || !ov || ov.hidden) { if (N().notify) N().notify("C'est reparti !", msg, "sport"); }
      if (ov) { restart(ov, "flash"); }
      mini();
    }
    drawRun(true);
  }
  function done() {
    if (!R) return;
    const dur = (Date.now() - R.start) / 1000;
    S.hist = [{ t: Date.now(), dur, exos: R.plan.length, sets: R.sets_done, reps: R.reps, work: R.work }].concat(S.hist || []).slice(0, 120); save();
    SND.done();
    const D = R; R = null; persist(); stopLoop(); keep(false);
    show(true);
    const box = ov.querySelector(".fit-runw");
    ov.dataset.ph = "done";
    box.innerHTML = `<div class="fit-done"><div class="fit-conf">${Array.from({ length: 36 }, (_, i) => `<i style="--a:${(i * 47) % 360}deg;--d:${(i % 7) * 0.05}s;--r:${100 + (i * 37) % 150}px;--h:${(i * 53) % 60}"></i>`).join("")}</div>
      <div class="fit-medal"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><path d="M38 62l15 15 30-34"/></svg></div>
      <h2>Séance terminée</h2><p>${esc(D.plan.map((p) => BY[p.id].name).join(" · "))}</p>
      <div class="fit-stats"><div><b>${mmss(dur)}</b><small>durée totale</small></div><div><b>${D.sets_done}</b><small>séries</small></div><div><b>${D.reps}</b><small>répétitions</small></div><div><b>${mmss(D.work)}</b><small>sous effort</small></div></div>
      <button type="button" class="fit-go wide" data-quit><span>RETOUR À MA SÉANCE</span><i></i></button></div>`;
    kpi(); mini();
  }
  function quit() { R = null; persist(); stopLoop(); keep(false); acOff(); show(false); mini(); kpi(); }

  function burst() {
    if (reduce()) return;
    const b = ov && ov.querySelector(".fit-act"); if (!b) return;
    const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let k = 0; k < 18; k++) {
      const p = document.createElement("i"); p.className = "fit-spark";
      const a = (k / 18) * Math.PI * 2 + Math.random() * 0.3, d = 70 + Math.random() * 110;
      p.style.left = cx + "px"; p.style.top = cy + "px";
      document.body.appendChild(p);
      p.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d}px)) scale(0)`, opacity: 0 }], { duration: 650 + Math.random() * 300, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => p.remove();
    }
  }

  // ---------------------------------------------------------------- écran de séance
  const C = 2 * Math.PI * 140;
  function build() {
    ov = document.createElement("div"); ov.id = "fit-run"; ov.hidden = true;
    ov.innerHTML = `<div class="fit-aura" aria-hidden="true"><i class="g"></i><i class="f"></i><i class="c"></i><i class="v"></i></div><div class="fit-runw"></div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", (e) => {
      const q = (s) => e.target.closest(s); let b;
      if (q(".fit-act")) return action();
      if (q("[data-min]")) return show(false);
      if (q("[data-quit]")) return quit();
      if ((b = q("[data-stop]"))) { if (b.classList.contains("sure")) return quit(); b.classList.add("sure"); b.textContent = "Sûr ? Touche encore"; setTimeout(() => { if (b.isConnected) { b.classList.remove("sure"); b.textContent = "Arrêter"; } }, 3000); return; }
      if ((b = q("[data-add]")) && R && R.phase === "rest") { R.end = Math.max(Date.now() + 3000, R.end + +b.dataset.add * 1000); lastTick = -1; persist(); keep(true); tick(); }
    });
  }
  function show(on, fresh) {
    if (!ov) build();
    if (on) {
      ov.hidden = false; document.documentElement.classList.add("fitrun");
      if (R) drawRun(true);
      if (fresh && !reduce()) restart(ov, "enter");
    } else { ov.hidden = true; document.documentElement.classList.remove("fitrun"); }
    mini(); dock();
  }
  function drawRun(full) {
    if (!R || !ov) return;
    const box = ov.querySelector(".fit-runw");
    if (full || !box.querySelector(".fit-clock")) {
      box.innerHTML = `
        <header class="fit-rh"><button type="button" class="fit-rb" data-min aria-label="Réduire (le minuteur continue)"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><span id="fit-total"></span><button type="button" class="fit-rb txt" data-stop>Arrêter</button></header>
        <div class="fit-strip" id="fit-strip"></div>
        <div class="fit-hero2" id="fit-hero2"></div>
        <div class="fit-clock">
          <div class="fit-ring"><svg viewBox="0 0 320 320" aria-hidden="true"><defs><linearGradient id="fitg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient></defs>
            <circle class="bg" cx="160" cy="160" r="140"/><circle class="tk" cx="160" cy="160" r="140" pathLength="120"/><circle class="fg" id="fit-arc" cx="160" cy="160" r="140" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
            <div class="fit-rin"><small id="fit-lab"></small><b id="fit-time">0:00</b><span id="fit-sub"></span></div><i class="fit-stamp">SÉRIE VALIDÉE</i></div>
          <div class="fit-pips" id="fit-pips"></div>
        </div>
        <div class="fit-foot"><div class="fit-aux" id="fit-aux"></div><button type="button" class="fit-act" id="fit-act"></button><p class="fit-next" id="fit-next"></p></div>`;
    }
    const e = cur(), p = R.plan[R.i], $ = (id) => box.querySelector("#" + id);
    ov.dataset.ph = R.phase;
    const strip = $("fit-strip");
    strip.innerHTML = R.plan.map((q, i) => `<span class="${i < R.i ? "ok" : i === R.i ? "on" : ""}">${img(q.id)}<b>${esc(BY[q.id].name)}</b></span>`).join("");
    const on = strip.querySelector(".on"); if (on) strip.scrollTo({ left: on.offsetLeft - 16, behavior: full ? "auto" : "smooth" });
    const hero = $("fit-hero2");
    if (hero.dataset.x !== e.id + R.i) {
      hero.dataset.x = e.id + R.i;
      hero.innerHTML = `${img(e.id)}<div class="fit-ht"><small>Exercice ${R.i + 1} / ${R.plan.length} · ${esc(e.muscle)}</small><h2>${esc(e.name)}</h2><p>${esc(e.tip)}</p></div>`;
      restart(hero, "swap");
    }
    $("fit-pips").innerHTML = Array.from({ length: R.sets }, (_, s) => `<i data-s="${s}" class="${s < R.s || (s === R.s && R.phase !== "ready" && R.phase !== "work") ? "fill" : ""}${s === R.s && R.phase !== "rest" ? " cur" : ""}"></i>`).join("");
    const act = $("fit-act"), aux = $("fit-aux"), nx = nextLabel(), u = e.unit ? " " + e.unit : "";
    act.className = "fit-act " + R.phase;
    if (R.phase === "ready") {
      act.innerHTML = `<span>COMMENCER</span>`;
      $("fit-lab").textContent = R.sets_done ? "C'est reparti" : "Prêt ?";
      $("fit-sub").textContent = `Série ${R.s + 1} / ${R.sets} · ${p.reps} reps${u}`;
      aux.innerHTML = ""; $("fit-next").innerHTML = "";
    } else if (R.phase === "work") {
      act.innerHTML = `<span>FINI</span>`;
      $("fit-lab").textContent = `Série ${R.s + 1} / ${R.sets}`;
      $("fit-sub").textContent = `${p.reps} reps${u}`;
      aux.innerHTML = ""; $("fit-next").innerHTML = last() ? "Dernière série de la séance. Tout donner." : "";
    } else if (R.phase === "rest") {
      act.innerHTML = `<span>PASSER LE REPOS</span>`;
      $("fit-lab").textContent = "Repos";
      $("fit-sub").textContent = `${R.sets_done} série${R.sets_done > 1 ? "s" : ""} validée${R.sets_done > 1 ? "s" : ""}`;
      aux.innerHTML = `<button type="button" data-add="-15">−15 s</button><button type="button" data-add="15">+15 s</button>`;
      $("fit-next").innerHTML = nx ? `Ensuite : ${nx.change ? `<b>${esc(nx.e.name)}</b> · ` : ""}série ${nx.s + 1} / ${R.sets} · ${R.plan[nx.i].reps} reps` : "";
    } else {
      act.innerHTML = `<span>BRAVO</span>`; aux.innerHTML = "";
    }
    tick();
  }

  function tick() {
    if (!R) return;
    const now = Date.now();
    if (R.phase === "rest") {
      const left = (R.end - now) / 1000, sec = Math.ceil(left);
      if (left <= 0) return endRest(false);
      if (sec !== lastTick) { if (sec <= 3) SND.tick(); else if (sec === 10) SND.warn(); lastTick = sec; }
    }
    if (document.hidden) return;                               // écran éteint : seulement l'heure de fin et les sons, aucun dessin
    if (ov && !ov.hidden) {
      const t = ov.querySelector("#fit-time"), arc = ov.querySelector("#fit-arc");
      if (R.phase === "rest") {
        const left = (R.end - now) / 1000;
        if (t) { const s = mmss(left); if (t.textContent !== s) t.textContent = s; t.classList.toggle("hot", Math.ceil(left) <= 5); }
        if (arc) arc.style.strokeDashoffset = String(C * (1 - Math.max(0, left) / Math.max(R.rest, left)));
      } else if (R.phase === "work") {
        const el = (now - R.t0) / 1000;
        if (t) { const s = mmss(Math.floor(el)); if (t.textContent !== s) t.textContent = s; t.classList.remove("hot"); }
        if (arc) arc.style.strokeDashoffset = String(C * (1 - ((el % 60) / 60)));
      } else if (R.phase === "ready") {
        if (t) { t.textContent = mmss(R.rest); t.classList.remove("hot"); }
        if (arc) arc.style.strokeDashoffset = "0";
      }
      const tot = ov.querySelector("#fit-total"); if (tot) tot.textContent = `${mmss((now - R.start) / 1000)} · ${R.sets_done} / ${R.plan.length * R.sets} séries`;
    }
    mini();
  }
  function loop() { stopLoop(); tmr = setInterval(tick, 250); }               // l'heure de fin est absolue : un minuteur ralenti ne décale rien
  function stopLoop() { clearInterval(tmr); tmr = 0; }

  // pastille flottante quand la séance est réduite
  let pill = null;
  function mini() {
    const page = document.getElementById("tool-sport"), here = !!(page && !page.hidden && (!E.ui || !E.ui.tab || E.ui.tab() === "tools"));
    const want = !!R && (!ov || ov.hidden) && !here;
    if (!want) { if (pill) pill.hidden = true; return; }
    if (!pill) { pill = document.createElement("button"); pill.id = "fit-mini"; pill.type = "button"; pill.onclick = () => show(true); document.body.appendChild(pill); }
    pill.hidden = false; pill.dataset.ph = R.phase;
    const lab = R.phase === "rest" ? `REPOS <b>${mmss((R.end - Date.now()) / 1000)}</b>` : R.phase === "work" ? `SÉRIE ${R.s + 1}/${R.sets} <b>${mmss((Date.now() - R.t0) / 1000)}</b>` : `<b>C'EST REPARTI</b>`;
    if (pill._l !== lab) { pill._l = lab; pill.innerHTML = `<i></i>${lab}`; }
  }

  // ---------------------------------------------------------------- reprise après une fermeture d'Android
  function resume() {
    if (R) return true;
    const L = E.settings.get(LIVE, null);
    if (!L || !L.plan || !L.at || Date.now() - L.at > FRESH || L.phase === "done" || !L.plan.every((p) => BY[p.id])) { if (L) E.settings.set(LIVE, null); return false; }
    R = Object.assign({}, L); delete R.at; R.lock = 0;
    if (R.phase === "rest" && Date.now() >= R.end) { advance(); R.phase = "ready"; R.t0 = Date.now(); }
    if (R.i >= R.plan.length) { R = null; E.settings.set(LIVE, null); return false; }
    persist(); keep(true); loop(); return true;
  }

  // Retour Android : feuille ouverte -> fermée ; séance à l'écran -> réduite en pastille
  (E.backHandlers = E.backHandlers || []).push(() => {
    if (sheetOpen()) { sheet(false); return true; }
    if (ov && !ov.hidden) { if (R) { show(false); return true; } quit(); return true; }
    return false;
  });
  E.on("tab", () => mini());
  document.addEventListener("visibilitychange", () => { if (!document.hidden && R) { if (R.phase === "rest") tick(); drawRun(); } });
  // une séance en cours retrouvée au lancement : la pastille réapparaît même sans ouvrir le module
  setTimeout(() => { if (resume()) mini(); }, 600);

  E.sport = { open: () => E.suite.open("sport"), EXOS, state: () => R, action, sheet, show, quit, _endRest: () => R && R.phase === "rest" && ((R.end = Date.now() - 1), tick()) };

  E.suite.register({
    id: "sport", group: "pro", title: "Sport", sub: "Séances · séries · repos chronométré",
    icon: ICON,
    onShow() {
      if (E._navResume === "sport") E._navResume = "";
      if (resume()) show(true); else if (root) { refreshCards(); dock(); kpi(); }
    },
    build(el) {
      el.classList.add("fit-body");
      root = document.createElement("div"); root.className = "fit";
      el.appendChild(root);
      root.addEventListener("click", (e) => { const c = e.target.closest(".fit-card[data-add]"); if (c) add(c.dataset.add, c); });
      paint();
    },
  });
})();
