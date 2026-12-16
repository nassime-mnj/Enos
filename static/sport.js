"use strict";
// SPORT : minuteur de séance (PC). On compose sa séance en cliquant les exercices dans l'ordre voulu, on choisit 3 ou 5 séries, puis :
//   COMMENCER -> on fait ses répétitions (chrono de la série) -> FINI -> la série est validée et le repos (1 min 30 par défaut) part tout seul
//   -> à la fin du repos : alerte (sons, écran qui flashe, notification Windows si E.N.O.S. n'est pas au premier plan) -> COMMENCER…
// Tout reste sur ce PC (localStorage « enos_sport » : séance en cours de composition, séances enregistrées, historique).
// Illustrations : static/apps/sp_<id>.webp (android/tools/sport_art.py) ; sans image, un pictogramme prend la place.
// Raccourcis pendant la séance : Espace / Entrée = action principale (COMMENCER, FINI, passer le repos), Échap = réduire (le minuteur continue).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const KEY = "enos_sport";

  // ---------------------------------------------------------------- bibliothèque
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

  // ---------------------------------------------------------------- état mémorisé
  const def = { plan: [], sets: 3, rest: 90, presets: [], hist: [] };
  let S = def;
  try { S = Object.assign({}, def, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* valeurs par défaut */ }
  S.plan = (S.plan || []).filter((p) => p && BY[p.id]);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* plein ou bloqué */ } };
  let uid = Date.now();
  const nid = () => (++uid).toString(36);
  S.plan.forEach((p) => { p.k = p.k || nid(); p.reps = p.reps || 15; });

  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const img = (id) => `<span class="sp-img" data-x="${id}"><img src="/static/apps/sp_${id}.webp" alt="" loading="lazy" onerror="this.parentNode.classList.add('none');this.remove()">${GLYPH}</span>`;

  // ---------------------------------------------------------------- sons (WebAudio : aucun fichier)
  let AC = null;
  const ac = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) { AC = null; } return AC; };
  function tone(f, t0, d, v = 0.22, type = "triangle") {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  const SND = {
    ok: () => { tone(660, 0, 0.12); tone(880, 0.09, 0.14); tone(1320, 0.18, 0.28, 0.18); },
    tick: () => tone(880, 0, 0.09, 0.16, "sine"),
    warn: () => { tone(520, 0, 0.18, 0.14, "sine"); tone(520, 0.22, 0.18, 0.14, "sine"); },
    go: () => { [0, 0.5, 1].forEach((d) => { tone(784, d, 0.14, 0.3, "square"); tone(1175, d + 0.15, 0.22, 0.3, "square"); }); tone(1568, 1.5, 0.6, 0.28, "triangle"); },
    done: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 0.22)); tone(1319, 0.55, 0.8, 0.2); },
  };

  // ---------------------------------------------------------------- notification Windows (E.N.O.S. en arrière-plan)
  function winAlert(title, msg) {
    if (document.hasFocus() && !$("sp").hidden) return;
    try { fetch("/api/sport/alert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, message: msg }) }).catch(() => {}); } catch (e) { /* hors ligne */ }
  }
  let blink = null; const baseTitle = document.title;
  function titleBlink(on) {
    clearInterval(blink); blink = null; document.title = baseTitle;
    if (!on) return;
    let f = false;
    blink = setInterval(() => { f = !f; document.title = f ? "⚡ C'EST REPARTI !" : baseTitle; }, 700);
  }

  // ================================================================= COMPOSITION
  let view = "build";            // build | run
  function draw() {
    $("sp-main").classList.toggle("running", view === "run");
    if (view === "run") return drawRun(true);
    const box = $("sp-main");
    const pos = {};
    S.plan.forEach((p, i) => (pos[p.id] = (pos[p.id] || []).concat(i + 1)));
    box.innerHTML = `<div class="sp-build">
      <div class="sp-lib">
        ${CATS.map(([c, t, sub]) => `<div class="sp-cat"><h3>${t}<small>${sub}</small></h3><div class="sp-grid">${EXOS.filter((e) => e.cat === c).map((e, n) => `
          <button type="button" class="sp-card${pos[e.id] ? " in" : ""}" data-add="${e.id}" style="--n:${n}">
            ${img(e.id)}<span class="sp-ct"><b>${esc(e.name)}</b><small>${esc(e.muscle)}</small></span>
            <span class="sp-pos">${(pos[e.id] || []).map((x) => `<i>${x}</i>`).join("")}</span><span class="sp-plus">+</span></button>`).join("")}</div></div>`).join("")}
        <div class="sp-cat"><h3>Salle<small>Mise de côté pour l'instant</small></h3><div class="sp-grid"><div class="sp-card locked"><span class="sp-img none">${GLYPH}</span><span class="sp-ct"><b>Séances en salle</b><small>Bientôt</small></span><span class="sp-lock">🔒</span></div></div></div>
      </div>
      <aside class="sp-side">
        <div class="sp-panel">
          <div class="sp-ph"><h3>Ma séance</h3><span id="sp-est"></span></div>
          <div class="sp-seg" role="radiogroup" aria-label="Format">${[3, 5].map((n) => `<button type="button" data-sets="${n}" class="${S.sets === n ? "on" : ""}" role="radio" aria-checked="${S.sets === n}"><b>${n}</b> séries</button>`).join("")}<i></i></div>
          <div class="sp-rest"><span>Repos</span><button type="button" data-rest="-15" aria-label="Moins 15 secondes">−</button><b id="sp-restv">${mmss(S.rest)}</b><button type="button" data-rest="15" aria-label="Plus 15 secondes">+</button></div>
          <ol class="sp-plan" id="sp-plan"></ol>
          <div class="sp-empty" id="sp-empty"><b>Clique les exercices dans l'ordre</b><span>Ils s'ajoutent ici. Glisse-les pour changer l'ordre.</span></div>
          <button type="button" class="sp-go" id="sp-start"><span>COMMENCER LA SÉANCE</span><i></i></button>
          <div class="sp-pre"><div class="sp-preh"><span>Mes séances</span><button type="button" id="sp-savep">Enregistrer</button><button type="button" id="sp-clear">Vider</button></div><div id="sp-presets"></div></div>
          <div class="sp-hist" id="sp-hist"></div>
        </div>
      </aside></div>`;
    box.querySelectorAll("[data-add]").forEach((b) => (b.onclick = (ev) => add(b.dataset.add, b)));
    box.querySelectorAll("[data-sets]").forEach((b) => (b.onclick = () => { S.sets = +b.dataset.sets; save(); box.querySelectorAll("[data-sets]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); seg(); est(); }));
    box.querySelectorAll("[data-rest]").forEach((b) => (b.onclick = () => { S.rest = Math.min(300, Math.max(30, S.rest + +b.dataset.rest)); save(); $("sp-restv").textContent = mmss(S.rest); est(); }));
    $("sp-start").onclick = start;
    $("sp-clear").onclick = () => { if (!S.plan.length) return; S.plan = []; save(); draw(); };
    $("sp-savep").onclick = savePreset;
    seg(); plan(); presets(); hist();
  }
  function seg() { const s = document.querySelector(".sp-seg"); if (s) s.style.setProperty("--x", S.sets === 5 ? "100%" : "0%"); }
  function est() {
    const e = $("sp-est"); if (!e) return;
    const n = S.plan.length;
    const sec = n * S.sets * 45 + Math.max(0, n * S.sets - 1) * S.rest;           // ~45 s par série + repos
    e.textContent = n ? `${n} exo${n > 1 ? "s" : ""} · ≈ ${Math.round(sec / 60)} min` : "";
    const st = $("sp-start"); if (st) st.disabled = !n;
    const em = $("sp-empty"); if (em) em.hidden = !!n;
  }

  function plan() {
    const ol = $("sp-plan"); if (!ol) return;
    ol.innerHTML = S.plan.map((p, i) => { const e = BY[p.id]; return `<li draggable="true" data-k="${p.k}" style="--n:${i}">
      <span class="sp-num">${i + 1}</span>${img(e.id)}<span class="sp-pt"><b>${esc(e.name)}</b><small>${S.sets} × <span class="sp-reps"><button type="button" data-r="-1" aria-label="Moins une répétition">−</button><em>${p.reps}</em><button type="button" data-r="1" aria-label="Plus une répétition">+</button></span> reps${e.unit ? " " + e.unit : ""}</small></span>
      <span class="sp-mv"><button type="button" data-mv="-1" aria-label="Monter">▲</button><button type="button" data-mv="1" aria-label="Descendre">▼</button></span><button type="button" class="sp-x" data-rm aria-label="Retirer">✕</button></li>`; }).join("");
    ol.querySelectorAll("li").forEach((li) => {
      const k = li.dataset.k, idx = () => S.plan.findIndex((p) => p.k === k);
      li.querySelector("[data-rm]").onclick = () => { li.classList.add("out"); setTimeout(() => { S.plan.splice(idx(), 1); save(); refreshCards(); plan(); }, 220); };
      li.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => { const i = idx(), j = i + +b.dataset.mv; if (j < 0 || j >= S.plan.length) return; [S.plan[i], S.plan[j]] = [S.plan[j], S.plan[i]]; save(); refreshCards(); plan(); }));
      li.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { const p = S.plan[idx()]; p.reps = Math.min(100, Math.max(1, p.reps + +b.dataset.r)); save(); li.querySelector("em").textContent = p.reps; }));
      li.addEventListener("dragstart", (e) => { li.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", k); });
      li.addEventListener("dragend", () => { li.classList.remove("drag"); ol.querySelectorAll(".over").forEach((x) => x.classList.remove("over")); });
      li.addEventListener("dragover", (e) => { e.preventDefault(); li.classList.add("over"); });
      li.addEventListener("dragleave", () => li.classList.remove("over"));
      li.addEventListener("drop", (e) => {
        e.preventDefault(); const from = S.plan.findIndex((p) => p.k === e.dataTransfer.getData("text/plain")), to = idx();
        if (from < 0 || from === to) return;
        const [m] = S.plan.splice(from, 1); S.plan.splice(to, 0, m); save(); refreshCards(); plan();
      });
    });
    est();
  }
  function refreshCards() {
    const pos = {};
    S.plan.forEach((p, i) => (pos[p.id] = (pos[p.id] || []).concat(i + 1)));
    document.querySelectorAll("#sp .sp-card[data-add]").forEach((c) => { const id = c.dataset.add; c.classList.toggle("in", !!pos[id]); c.querySelector(".sp-pos").innerHTML = (pos[id] || []).map((x) => `<i>${x}</i>`).join(""); });
  }

  function add(id, card) {
    S.plan.push({ id, reps: 15, k: nid() }); save();
    // l'illustration s'envole vers la liste
    const from = card.querySelector(".sp-img").getBoundingClientRect();
    plan(); refreshCards();
    const li = $("sp-plan").lastElementChild;
    if (li) {
      li.classList.add("new"); li.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const to = li.querySelector(".sp-img").getBoundingClientRect();
      const g = document.createElement("div");
      g.className = "sp-fly"; g.innerHTML = card.querySelector(".sp-img").innerHTML;
      Object.assign(g.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
      document.body.appendChild(g);
      g.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${(to.left - from.left) * 0.5}px,${(to.top - from.top) * 0.5 - 80}px) scale(.7)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${to.width / from.width})`, opacity: 0.2 }], { duration: 560, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => g.remove();
    }
    card.classList.remove("pop"); void card.offsetWidth; card.classList.add("pop");
  }

  function presets() {
    const box = $("sp-presets"); if (!box) return;
    box.innerHTML = S.presets.length ? S.presets.map((p, i) => `<span class="sp-chip"><button type="button" data-ld="${i}" title="${esc(p.plan.map((x) => BY[x.id] ? BY[x.id].name : "").join(" · "))}">${esc(p.name)}<small>${p.plan.length} exos · ${p.sets} séries</small></button><button type="button" data-del="${i}" aria-label="Supprimer">✕</button></span>`).join("") : `<span class="sp-dim">Compose une séance puis « Enregistrer » pour la retrouver en un clic.</span>`;
    box.querySelectorAll("[data-ld]").forEach((b) => (b.onclick = () => { const p = S.presets[+b.dataset.ld]; S.plan = p.plan.filter((x) => BY[x.id]).map((x) => ({ id: x.id, reps: x.reps || 15, k: nid() })); S.sets = p.sets; save(); draw(); }));
    box.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { S.presets.splice(+b.dataset.del, 1); save(); presets(); }));
  }
  function savePreset() {
    if (!S.plan.length) return;
    const box = $("sp-presets");
    if (box.querySelector(".sp-name")) return;
    const f = document.createElement("form"); f.className = "sp-name";
    f.innerHTML = `<input maxlength="24" placeholder="Nom (ex. Haut du corps)" aria-label="Nom de la séance"><button type="submit">OK</button>`;
    box.prepend(f); const inp = f.querySelector("input"); inp.focus();
    f.onsubmit = (e) => { e.preventDefault(); const name = inp.value.trim() || `Séance ${S.presets.length + 1}`; S.presets.unshift({ name, sets: S.sets, plan: S.plan.map((p) => ({ id: p.id, reps: p.reps })) }); S.presets = S.presets.slice(0, 12); save(); presets(); };
    inp.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); presets(); } };
  }
  function hist() {
    const box = $("sp-hist"); if (!box) return;
    const h = S.hist || [];
    if (!h.length) { box.innerHTML = ""; return; }
    const now = new Date(), day = (t) => new Date(t).toDateString();
    let streak = 0; for (let d = 0; d < 60; d++) { const x = new Date(now); x.setDate(now.getDate() - d); if (h.some((s) => day(s.t) === x.toDateString())) streak++; else if (d > 0) break; }
    const week = h.filter((s) => now - s.t < 7 * 864e5).length;
    box.innerHTML = `<div><b>${week}</b><small>séance${week > 1 ? "s" : ""} cette semaine</small></div><div><b>${streak}</b><small>jour${streak > 1 ? "s" : ""} d'affilée</small></div><div><b>${mmss(h[0].dur).replace(/:\d+$/, "")}<u>min</u></b><small>dernière séance</small></div>`;
  }

  // ================================================================= SÉANCE
  let R = null;              // { plan, sets, rest, i, s, phase, t0, end, start, work, done:[[bool]] }
  let lastTick = -1, tmr = null, raf = 0;
  function start() {
    if (!S.plan.length) return;
    ac();
    R = { plan: S.plan.map((p) => ({ id: p.id, reps: p.reps })), sets: S.sets, rest: S.rest, i: 0, s: 0, phase: "ready", t0: Date.now(), end: 0, start: Date.now(), work: 0, reps: 0, sets_done: 0 };
    view = "run";
    $("sp").classList.add("sp-run");
    draw(); loop();
  }
  const cur = () => BY[R.plan[R.i].id];
  const last = () => R.i === R.plan.length - 1 && R.s === R.sets - 1;
  const nextLabel = () => { let i = R.i, s = R.s + 1; if (s >= R.sets) { i++; s = 0; } return i < R.plan.length ? { e: BY[R.plan[i].id], s, i, change: i !== R.i } : null; };

  function action() {
    if (!R || Date.now() < (R.lock || 0)) return;            // pas de double appui pendant les transitions (FINI -> repos)
    if (R.phase === "ready") return go();
    if (R.phase === "work") return finish();
    if (R.phase === "rest") return endRest(true);
  }
  function go() {
    ac(); titleBlink(false); R.lock = Date.now() + 400;
    R.phase = "work"; R.t0 = Date.now();
    const st = document.querySelector(".sp-stage"); if (st) { st.classList.remove("flash", "goanim"); void st.offsetWidth; st.classList.add("goanim"); }
    tone(600, 0, 0.08, 0.15); tone(900, 0.07, 0.12, 0.15);
    drawRun();
  }
  function finish() {
    const dt = (Date.now() - R.t0) / 1000;
    R.work += dt; R.reps += R.plan[R.i].reps; R.sets_done++;
    SND.ok(); burst();
    const pip = document.querySelector(`.sp-pips i[data-s="${R.s}"]`); if (pip) pip.classList.add("fill");
    if (last()) { R.phase = "done"; setTimeout(done, 650); return drawRun(); }
    R.phase = "rest"; R.t0 = Date.now(); R.end = Date.now() + R.rest * 1000; lastTick = -1; R.lock = Date.now() + 700;
    const st = document.querySelector(".sp-stage");
    if (st) { st.classList.remove("valid"); void st.offsetWidth; st.classList.add("valid"); }
    setTimeout(drawRun, 520);                                  // laisse le tampon « SÉRIE VALIDÉE » se poser avant de basculer en repos
  }
  function advance() { R.s++; if (R.s >= R.sets) { R.s = 0; R.i++; } }
  function endRest(skip) {
    advance(); R.phase = "ready"; R.t0 = Date.now();
    if (!skip) {
      SND.go(); titleBlink(true);
      const n = cur();
      winAlert("C'est reparti !", `Série ${R.s + 1}/${R.sets} · ${n.name} · ${R.plan[R.i].reps} reps`);
      const st = document.querySelector(".sp-stage"); if (st) { st.classList.remove("flash"); void st.offsetWidth; st.classList.add("flash"); }
      document.body.classList.add("sp-alarm"); setTimeout(() => document.body.classList.remove("sp-alarm"), 2600);
    }
    drawRun(true);
  }
  function done() {
    const dur = (Date.now() - R.start) / 1000;
    S.hist = [{ t: Date.now(), dur, exos: R.plan.length, sets: R.sets_done, reps: R.reps, work: R.work }].concat(S.hist || []).slice(0, 120); save();
    SND.done(); titleBlink(false);
    const box = $("sp-main");
    box.innerHTML = `<div class="sp-done"><div class="sp-conf">${Array.from({ length: 46 }, (_, i) => `<i style="--a:${(i * 47) % 360}deg;--d:${(i % 7) * 0.05}s;--r:${110 + (i * 37) % 190}px;--h:${(i * 53) % 60}"></i>`).join("")}</div>
      <div class="sp-medal"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><path d="M38 62l15 15 30-34"/></svg></div>
      <h2>Séance terminée</h2><p>${esc(R.plan.map((p) => BY[p.id].name).join(" · "))}</p>
      <div class="sp-stats"><div><b>${mmss(dur)}</b><small>durée totale</small></div><div><b>${R.sets_done}</b><small>séries</small></div><div><b>${R.reps}</b><small>répétitions</small></div><div><b>${mmss(R.work)}</b><small>sous effort</small></div></div>
      <button type="button" class="sp-go" id="sp-back"><span>RETOUR À MA SÉANCE</span><i></i></button></div>`;
    $("sp-back").onclick = quit;
    R = null; stopLoop(); mini();
  }
  function quit() { R = null; view = "build"; stopLoop(); titleBlink(false); $("sp").classList.remove("sp-run"); mini(); draw(); }

  function burst() {
    const b = document.querySelector(".sp-act"); if (!b) return;
    const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let k = 0; k < 26; k++) {
      const p = document.createElement("i"); p.className = "sp-spark";
      const a = (k / 26) * Math.PI * 2 + Math.random() * 0.3, d = 90 + Math.random() * 140;
      p.style.left = cx + "px"; p.style.top = cy + "px";
      document.body.appendChild(p);
      p.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d}px)) scale(0)`, opacity: 0 }], { duration: 700 + Math.random() * 300, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => p.remove();
    }
  }

  // ---------------------------------------------------------------- écran de séance
  const C = 2 * Math.PI * 140;
  function drawRun(full) {
    if (!R) return;
    const box = $("sp-main");
    if (full || !box.querySelector(".sp-stage")) {
      box.innerHTML = `<div class="sp-runw">
        <div class="sp-strip" id="sp-strip"></div>
        <div class="sp-stage" id="sp-stage">
          <div class="sp-hero" id="sp-hero"></div>
          <div class="sp-clock">
            <div class="sp-ring"><svg viewBox="0 0 320 320"><defs><linearGradient id="spg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--a1)"/><stop offset="1" style="stop-color:var(--a2)"/></linearGradient></defs>
              <circle class="bg" cx="160" cy="160" r="140"/><circle class="tk" cx="160" cy="160" r="140" pathLength="120"/><circle class="fg" id="sp-arc" cx="160" cy="160" r="140" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
              <div class="sp-rin"><small id="sp-lab"></small><b id="sp-time">0:00</b><span id="sp-sub"></span></div><i class="sp-stamp">SÉRIE VALIDÉE</i></div>
            <div class="sp-pips" id="sp-pips"></div>
            <div class="sp-btns"><button type="button" class="sp-act" id="sp-act"></button><div class="sp-aux" id="sp-aux"></div></div>
            <p class="sp-next" id="sp-next"></p>
          </div>
        </div>
        <div class="sp-runbar"><span id="sp-total"></span><button type="button" id="sp-stop">Arrêter la séance</button></div></div>`;
      $("sp-act").onclick = action;
      $("sp-stop").onclick = () => { const b = $("sp-stop"); if (b.classList.contains("sure")) quit(); else { b.classList.add("sure"); b.textContent = "Sûr ? Clique encore"; setTimeout(() => { if (b.isConnected) { b.classList.remove("sure"); b.textContent = "Arrêter la séance"; } }, 3000); } };
    }
    const st = $("sp-stage"), e = cur(), p = R.plan[R.i];
    st.dataset.ph = R.phase;
    $("sp-strip").innerHTML = R.plan.map((q, i) => `<span class="${i < R.i ? "ok" : i === R.i ? "on" : ""}">${img(q.id)}<b>${esc(BY[q.id].name)}</b></span>`).join("");
    const hero = $("sp-hero");
    if (hero.dataset.x !== e.id + R.i) {
      hero.dataset.x = e.id + R.i;
      hero.innerHTML = `${img(e.id)}<div class="sp-ht"><small>Exercice ${R.i + 1} / ${R.plan.length} · ${esc(e.muscle)}</small><h2>${esc(e.name)}</h2><p>${esc(e.tip)}</p></div>`;
      hero.classList.remove("swap"); void hero.offsetWidth; hero.classList.add("swap");
    }
    $("sp-pips").innerHTML = Array.from({ length: R.sets }, (_, s) => `<i data-s="${s}" class="${s < R.s || (s === R.s && R.phase !== "ready" && R.phase !== "work") ? "fill" : ""}${s === R.s && R.phase !== "rest" ? " cur" : ""}"></i>`).join("");
    const act = $("sp-act"), aux = $("sp-aux"), nx = nextLabel();
    act.className = "sp-act " + R.phase;
    if (R.phase === "ready") {
      act.innerHTML = `<span>COMMENCER</span><small>Espace</small>`;
      $("sp-lab").textContent = R.sets_done ? "C'est reparti" : "Prêt ?";
      $("sp-sub").textContent = `Série ${R.s + 1} / ${R.sets} · ${p.reps} reps${e.unit ? " " + e.unit : ""}`;
      aux.innerHTML = "";
      $("sp-next").innerHTML = "";
    } else if (R.phase === "work") {
      act.innerHTML = `<span>FINI</span><small>Espace</small>`;
      $("sp-lab").textContent = `Série ${R.s + 1} / ${R.sets}`;
      $("sp-sub").textContent = `${p.reps} reps${e.unit ? " " + e.unit : ""}`;
      aux.innerHTML = "";
      $("sp-next").innerHTML = last() ? "Dernière série de la séance. Tout donner." : "";
    } else if (R.phase === "rest") {
      act.innerHTML = `<span>PASSER</span><small>Espace</small>`;
      $("sp-lab").textContent = "Repos";
      $("sp-sub").textContent = `${R.sets_done} série${R.sets_done > 1 ? "s" : ""} validée${R.sets_done > 1 ? "s" : ""}`;
      aux.innerHTML = `<button type="button" data-add="15">+15 s</button><button type="button" data-add="-15">−15 s</button>`;
      aux.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => { R.end = Math.max(Date.now() + 3000, R.end + +b.dataset.add * 1000); lastTick = -1; tick(); }));
      $("sp-next").innerHTML = nx ? `Ensuite : ${nx.change ? `<b>${esc(nx.e.name)}</b> · ` : ""}série ${nx.s + 1} / ${R.sets} · ${R.plan[nx.i].reps} reps` : "";
    }
    tick();
  }

  function tick() {
    if (!R) return;
    const now = Date.now(), t = $("sp-time"), arc = $("sp-arc");
    if (R.phase === "rest") {
      const left = (R.end - now) / 1000, total = R.rest;
      const sec = Math.ceil(left);
      if (left <= 0) return endRest(false);
      if (sec !== lastTick) {
        if (sec <= 3) SND.tick(); else if (sec === 10) SND.warn();
        lastTick = sec;
      }
      if (t) { t.textContent = mmss(left); t.classList.toggle("hot", sec <= 5); }
      if (arc) arc.style.strokeDashoffset = String(C * (1 - Math.max(0, left) / Math.max(total, left)));
    } else if (R.phase === "work") {
      const el = (now - R.t0) / 1000;
      if (t) { t.textContent = mmss(Math.floor(el)); t.classList.remove("hot"); }
      if (arc) arc.style.strokeDashoffset = String(C * (1 - ((el % 60) / 60)));
    } else if (R.phase === "ready") {
      if (t) { t.textContent = mmss(R.rest); t.classList.remove("hot"); }
      if (arc) arc.style.strokeDashoffset = "0";
    }
    const tot = $("sp-total"); if (tot) tot.textContent = `Séance : ${mmss((now - R.start) / 1000)} · ${R.sets_done} / ${R.plan.length * R.sets} séries`;
    mini();
  }
  function loop() {
    stopLoop();
    tmr = setInterval(tick, 250);                              // continue même fenêtre réduite (ralenti par le navigateur, mais l'heure de fin est absolue)
    const f = () => { if (!R) return; if (R.phase === "rest") tick(); raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }
  function stopLoop() { clearInterval(tmr); cancelAnimationFrame(raf); tmr = null; }

  // pastille flottante quand la fenêtre Sport est fermée pendant une séance
  function mini() {
    let m = $("sp-mini");
    if (!R || !$("sp").hidden) { if (m) m.hidden = true; return; }
    if (!m) { m = document.createElement("button"); m.id = "sp-mini"; m.type = "button"; m.onclick = open; document.body.appendChild(m); }
    m.hidden = false; m.dataset.ph = R.phase;
    const lab = R.phase === "rest" ? `REPOS <b>${mmss((R.end - Date.now()) / 1000)}</b>` : R.phase === "work" ? `SÉRIE ${R.s + 1}/${R.sets} <b>${mmss((Date.now() - R.t0) / 1000)}</b>` : `<b>C'EST REPARTI</b>`;
    m.innerHTML = `<i></i>${lab}`;
  }

  // ---------------------------------------------------------------- fenêtre
  function open() {
    $("sp").hidden = false; document.body.classList.remove("menu-open");
    titleBlink(false);
    if (R) { view = "run"; drawRun(true); } else if (view !== "run") draw();
    mini();
  }
  function hide() { $("sp").hidden = true; mini(); }
  function init() {
    if (!$("sp")) return;
    const b = $("b-sp"); if (b) b.onclick = open;
    $("sp-close").onclick = hide;
    document.addEventListener("keydown", (e) => {
      if ($("sp").hidden) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === "Escape") { e.preventDefault(); hide(); }
      else if (R && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (!e.repeat) action(); }
    });
    window.addEventListener("focus", () => titleBlink(false));
  }
  window.enosSport = { open, EXOS, state: () => R };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
